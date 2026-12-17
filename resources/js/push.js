import axios from 'axios';

/** Notifications de l'application sur cet appareil. */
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
    const { pushManager } = await ready();
    const options = { userVisibleOnly: true, applicationServerKey: toBytes(key) };
    let sub;
    try {
        sub = await pushManager.subscribe(options);
    } catch (e) {
        // Inscription faite avec une ancienne clé : on la remplace
        const old = await pushManager.getSubscription();
        if (!old) throw e;
        await old.unsubscribe();
        sub = await pushManager.subscribe(options);
    }
    await save(sub);
    return 'on';
}

export async function disablePush() {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
        await axios.delete(route('seller.push.destroy'), { data: { endpoint: sub.endpoint } });
        await sub.unsubscribe();
    }
    return 'off';
}

let synced = null;
/** À l'ouverture : cet appareil, déjà autorisé, suit le compte connecté (après une déconnexion par exemple). */
export async function syncPush(userId) {
    if (synced === userId) return;
    synced = userId;
    try {
        if ((await pushState()) !== 'on') return;
        await save(await (await ready()).pushManager.getSubscription());
    } catch { /* nouvel essai à la prochaine ouverture */ }
}
