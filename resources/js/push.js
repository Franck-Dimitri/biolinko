import axios from 'axios';

/** Notifications de l'application sur cet appareil. */
const OFF_KEY = 'biolinko:push-off'; // coupées par le vendeur : ne pas les remettre
const toBytes = (key) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// Sans service worker actif (développement), on n'attend pas indéfiniment
const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('service worker absent')), 8000))]);
// Session expirée : le serveur renvoie la page de connexion, pas une réussite (204)
const done = (res) => { if (res.status !== 204) throw new Error('non enregistré'); };
const save = (sub) => axios.post(route('seller.push.store'), sub.toJSON()).then(done);

/** 'on', 'off', 'denied' (bloquées dans le téléphone) ou 'unsupported' (iPhone : application non installée). */
export async function pushState() {
    if (!supported()) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    const reg = await navigator.serviceWorker.getRegistration();
    return Notification.permission === 'granted' && (await reg?.pushManager.getSubscription()) ? 'on' : 'off';
}

/** À appeler depuis un toucher : le téléphone demande l'autorisation. */
export async function enablePush(key) {
    if ((await Notification.requestPermission()) !== 'granted') return pushState();
    await subscribe(key);
    try { localStorage.removeItem(OFF_KEY); } catch { /* stockage indisponible */ }
    return 'on';
}

async function subscribe(key) {
    const { pushManager } = await ready();
    const options = { userVisibleOnly: true, applicationServerKey: toBytes(key) };
    const renew = async () => {
        await (await pushManager.getSubscription())?.unsubscribe();
        return pushManager.subscribe(options);
    };
    let sub;
    // Inscription faite avec une ancienne clé : on la remplace
    try { sub = await pushManager.subscribe(options); } catch { sub = await renew(); }
    try {
        await save(sub);
    } catch (e) {
        // 410 : inscription morte chez Google ou Apple, il en faut une neuve
        if (e.response?.status !== 410) throw e;
        await save(await renew());
    }
}

export async function disablePush() {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
        await axios.delete(route('seller.push.destroy'), { data: { endpoint: sub.endpoint } });
        await sub.unsubscribe();
    }
    try { localStorage.setItem(OFF_KEY, '1'); } catch { /* stockage indisponible */ }
    return 'off';
}

let synced = null;
/** À l'ouverture : cet appareil, déjà autorisé, suit le compte connecté ; une inscription perdue est refaite. */
export async function syncPush(userId, key) {
    if (synced === userId) return;
    synced = userId;
    try {
        if (!supported() || Notification.permission !== 'granted' || localStorage.getItem(OFF_KEY)) return;
        await subscribe(key);
    } catch { /* nouvel essai à la prochaine ouverture */ }
}
