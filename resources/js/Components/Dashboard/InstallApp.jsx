import { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { toast } from 'sonner';
import InstallSteps from '@/Components/Dashboard/InstallSteps';
import { installMode, onInstallChange, promptInstall } from '@/pwa';

const SNOOZE_KEY = 'biolinko:install-later';
const SNOOZE_DAYS = 30;

function useInstallMode() {
    const [mode, setMode] = useState(null);
    useEffect(() => {
        const refresh = () => setMode(installMode());
        refresh();
        return onInstallChange(refresh);
    }, []);
    return mode;
}

function Guide({ mode }) {
    const copy = async () => { try { await navigator.clipboard.writeText(window.location.origin); toast.success('Lien copié'); } catch (e) { toast.error('Copie impossible'); } };
    return (
        <>
            <InstallSteps mode={mode} />
            {mode === 'inapp' && <button type="button" onClick={copy} className="mt-3 h-11 w-full rounded-full bg-[#FFCC00] text-[14px] font-medium text-[#141412] active:scale-[0.98]">Copier le lien</button>}
        </>
    );
}

/** Carte du tableau de bord (téléphone) : installer Biolinko sur l'écran d'accueil. « Plus tard » la masque 30 jours. */
export function InstallCard() {
    const mode = useInstallMode();
    const [hidden, setHidden] = useState(true);
    const [steps, setSteps] = useState(false);
    useEffect(() => {
        try { setHidden(Number(localStorage.getItem(SNOOZE_KEY)) > Date.now()); } catch (e) { setHidden(false); }
    }, []);
    if (!mode || hidden) return null;

    const later = () => {
        setHidden(true);
        try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 86400000)); } catch (e) { /* stockage indisponible */ }
    };

    return (
        <section aria-label="Installer l’application" className="mb-5 rounded-2xl border border-black/[0.08] bg-white p-4 md:hidden">
            <div className="flex items-start gap-3">
                <img src="/images/pwa/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-medium text-[#141412]">Biolinko sur votre téléphone</p>
                    <p className="mt-0.5 text-[13.5px] leading-snug text-[#5F5E58]">Une icône, et votre boutique s’ouvre.</p>
                </div>
                <button type="button" onClick={later} aria-label="Plus tard" className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#8B8A83] hover:bg-black/5"><X className="h-4 w-4" /></button>
            </div>
            {steps && mode !== 'prompt' ? <Guide mode={mode} /> : (
                <button type="button" onClick={() => (mode === 'prompt' ? promptInstall() : setSteps(true))}
                    className="mt-3 h-11 w-full rounded-full bg-[#FFCC00] text-[14px] font-medium text-[#141412] hover:bg-[#F5C400] active:scale-[0.98]">
                    {mode === 'prompt' ? 'Installer l’application' : 'Voir comment l’installer'}
                </button>
            )}
        </section>
    );
}

/** Entrée du menu, toujours disponible tant que l'application n'est pas installée. */
export function InstallMenuItem() {
    const mode = useInstallMode();
    const [steps, setSteps] = useState(false);
    if (!mode) return null;

    return (
        <div className="px-3 pb-2">
            <button type="button" onClick={() => (mode === 'prompt' ? promptInstall() : setSteps((v) => !v))} aria-expanded={mode === 'prompt' ? undefined : steps}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[14px] text-[#141412] hover:bg-[#F6F5F1]">
                <Smartphone className="h-4 w-4 text-[#8B8A83]" /> Installer l’application
            </button>
            {steps && mode !== 'prompt' && <div className="px-3 pb-2"><Guide mode={mode} /></div>}
        </div>
    );
}
