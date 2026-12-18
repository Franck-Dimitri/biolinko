import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import InstallSteps from '@/Components/Dashboard/InstallSteps';
import { installMode, onInstallChange, promptInstall } from '@/pwa';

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
