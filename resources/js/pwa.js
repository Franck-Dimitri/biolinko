/** Application installable (espace vendeur) : service worker et proposition d'installation du navigateur. */
let installEvent = null;
const CHANGE = 'biolinko:install';

/** Ouverte depuis l'icône du téléphone, sans barre d'adresse. */
export const isStandalone = () => typeof window !== 'undefined'
    && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);

function registerWorker() {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
        const register = () => navigator.serviceWorker.register('/sw.js').catch(() => {});
        // L'application démarre souvent après l'évènement « load » : il ne se reproduirait plus
        if (document.readyState === 'complete') register();
        else window.addEventListener('load', register, { once: true });
    }
}

export function startPwa() {
    const manifest = document.querySelector('link[rel="manifest"]');
    if (!manifest) return;
    registerWorker();
    // Boutique : le navigateur propose lui-même l'installation au client, sans carte de notre part
    if (manifest.hasAttribute('data-store')) return;

    // Proposition arrivée avant le démarrage de l'application : gardée par app.blade.php
    installEvent = window.__biolinkoInstall || null;
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault(); // proposé dans le tableau de bord plutôt que par la barre du navigateur
        installEvent = e;
        window.dispatchEvent(new Event(CHANGE));
    });
    window.addEventListener('appinstalled', () => {
        installEvent = null;
        window.dispatchEvent(new Event(CHANGE));
    });
}

export function onInstallChange(callback) {
    window.addEventListener(CHANGE, callback);
    return () => window.removeEventListener(CHANGE, callback);
}

/**
 * Comment installer sur cet appareil : 'prompt' (bouton direct), 'ios' ou 'android' (marche à suivre),
 * 'inapp' (navigateur de WhatsApp, TikTok… : installation impossible) ou null (déjà fait, non concerné).
 */
export function installMode(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints) {
    if (isStandalone()) return null;
    if (installEvent) return 'prompt';
    if (/FBAN|FBAV|Instagram|WhatsApp|musical_ly|BytedanceWebview|TikTok|; wv\)/i.test(ua)) return 'inapp';
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'ios';
    return /Android/.test(ua) ? 'android' : null;
}

/** Lien qui ouvre la page dans Chrome depuis WhatsApp, Facebook ou TikTok (Android). */
export function chromeIntent(path = '/dashboard') {
    const { host } = window.location;
    return `intent://${host}${path}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`https://${host}${path}`)};end`;
}

export async function promptInstall() {
    const event = installEvent;
    if (!event) return false;
    installEvent = null; // une proposition ne sert qu'une fois
    await event.prompt();
    const { outcome } = await event.userChoice;
    window.dispatchEvent(new Event(CHANGE));
    return outcome === 'accepted';
}
