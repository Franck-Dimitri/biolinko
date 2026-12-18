import { usePage } from '@inertiajs/react';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { toast } from 'sonner';
import InstallSteps from '@/Components/Dashboard/InstallSteps';
import { enablePush, pushState } from '@/push';
import { chromeIntent, installMode, isStandalone, onInstallChange, promptInstall } from '@/pwa';

const SNOOZE_KEY = 'biolinko:app-sheet-later';
const SNOOZE_DAYS = 3;

// Une fois par visite au plus (pas à chaque page), puis pas avant 3 jours si on la ferme
const SEEN_KEY = 'biolinko:app-sheet-seen';
const snoozed = () => { try { return sessionStorage.getItem(SEEN_KEY) || Number(localStorage.getItem(SNOOZE_KEY)) > Date.now(); } catch (e) { return false; } };
const snooze = () => { try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 86400000)); } catch (e) { /* stockage indisponible */ } };

/**
 * Fenêtre du bas, sur téléphone : installer l'application et activer les notifications en un toucher.
 * Android (Chrome) : « Installer » ouvre l'installation, puis l'autorisation des notifications.
 * Dans WhatsApp ou Facebook : « Ouvrir dans Chrome » (Android) ou copier le lien (iPhone).
 * Application ouverte depuis son icône : un toucher pour les notifications (seule façon sur iPhone).
 */
export default function AppSheet() {
    const key = usePage().props.pushKey;
    const [mode, setMode] = useState(null);
    const [push, setPush] = useState(null);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const refresh = () => setMode(installMode());
        refresh();
        // Android : déjà installée (Chrome ne propose plus rien) → rien à montrer
        navigator.getInstalledRelatedApps?.().then((apps) => { if (apps.length) setMode(null); }).catch(() => {});
        if (key) pushState().then(setPush).catch(() => setPush('unsupported'));
        return onInstallChange(refresh);
    }, [key]);

    const step = isStandalone() ? (push === 'off' ? 'push' : null) : mode;
    const mobile = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767px)').matches;
    useEffect(() => {
        if (!step || !mobile || snoozed()) return undefined;
        const t = setTimeout(() => { setOpen(true); try { sessionStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* stockage indisponible */ } }, 1200);
        return () => clearTimeout(t);
    }, [step, mobile]);

    const close = () => { setOpen(false); snooze(); };
    const turnOn = async () => {
        if (!key) return;
        try {
            const next = await enablePush(key);
            setPush(next);
            if (next === 'on') toast.success('Notifications activées');
            else if (next === 'denied') toast.error('Notifications bloquées dans les réglages du téléphone');
        } catch (e) { toast.error('Notifications : réessayez dans Mon compte'); }
    };
    const install = async () => {
        setBusy(true);
        const ok = await promptInstall().catch(() => false);
        if (ok) { setOpen(false); toast.success('Application installée'); await turnOn(); }
        setBusy(false);
    };
    const enable = async () => { setBusy(true); await turnOn(); setBusy(false); setOpen(false); };
    const copy = async () => { try { await navigator.clipboard.writeText(window.location.origin + '/dashboard'); toast.success('Lien copié : collez-le dans Safari'); } catch (e) { toast.error('Copie impossible'); } };

    const android = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
    const title = step === 'push' ? 'Soyez prévenu à chaque vente' : 'Installez Biolinko';
    const text = step === 'push' ? 'Une notification sur ce téléphone, même application fermée.'
        : step === 'inapp' ? (android ? 'Ouvrez Biolinko dans Chrome pour l’installer.' : 'Ouvrez ce lien dans Safari pour installer.')
            : 'Une icône sur votre téléphone, et les alertes de vente.';

    const btn = 'mt-4 h-12 w-full rounded-full bg-[#FFCC00] text-[15px] font-semibold text-[#141412] active:scale-[0.98] disabled:opacity-60';
    return (
        <AnimatePresence>
            {open && step && (
                <motion.div key="sheet" className="fixed inset-0 z-[60] flex items-end bg-black/40 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
                    <motion.section role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}
                        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 28, stiffness: 260 }}
                        className="w-full rounded-t-3xl bg-white px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-5">
                        <div className="flex items-start gap-3">
                            {step === 'push'
                                ? <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFF6CC]"><BellRing className="h-6 w-6" /></span>
                                : <img src="/images/pwa/icon-192.png" alt="" className="h-12 w-12 shrink-0 rounded-2xl" />}
                            <div className="min-w-0 flex-1">
                                <p className="text-[17px] font-semibold text-[#141412]">{title}</p>
                                <p className="mt-0.5 text-[14px] leading-snug text-[#5F5E58]">{text}</p>
                            </div>
                            <button type="button" onClick={close} aria-label="Plus tard" className="-mr-2 -mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#8B8A83]"><X className="h-5 w-5" /></button>
                        </div>
                        {step === 'push' && <button type="button" onClick={enable} disabled={busy} className={btn}>Activer les notifications</button>}
                        {step === 'prompt' && <button type="button" onClick={install} disabled={busy} className={btn}>Installer</button>}
                        {step === 'inapp' && (android
                            ? <a href={chromeIntent('/dashboard')} className={`${btn} flex items-center justify-center`}>Ouvrir dans Chrome</a>
                            : <button type="button" onClick={copy} className={btn}>Copier le lien</button>)}
                        {(step === 'ios' || step === 'android') && <div className="mt-2"><InstallSteps mode={step} /></div>}
                    </motion.section>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
