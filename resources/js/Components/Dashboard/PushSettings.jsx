import { usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import axios from 'axios';
import { toast } from 'sonner';
import { Button, Card, CardHeader } from '@/Components/Dashboard/UI';
import { disablePush, enablePush, pushState } from '@/push';
import { installMode, isStandalone } from '@/pwa';

const SNOOZE_KEY = 'biolinko:push-later';

function usePush() {
    const key = usePage().props.pushKey;
    const [state, setState] = useState(null);
    const [busy, setBusy] = useState(false);
    useEffect(() => { if (key) pushState().then(setState).catch(() => setState('unsupported')); }, [key]);

    const run = async (action, done) => {
        setBusy(true);
        try {
            const next = await action();
            setState(next);
            if (next === 'on' || next === 'off') toast.success(done);
        } catch (e) {
            toast.error('Impossible pour le moment. Vérifiez votre connexion et réessayez.');
        }
        setBusy(false);
    };
    return { key, state, busy, enable: () => run(() => enablePush(key), 'Notifications activées'), disable: () => run(disablePush, 'Notifications coupées sur cet appareil') };
}

/** Tableau de bord de l'application installée : proposer les notifications une fois, sans insister. */
export function PushCard() {
    const { key, state, busy, enable } = usePush();
    const [hidden, setHidden] = useState(true);
    useEffect(() => {
        try { setHidden(!isStandalone() || Number(localStorage.getItem(SNOOZE_KEY)) > Date.now()); } catch (e) { setHidden(!isStandalone()); }
    }, []);
    if (!key || hidden || state !== 'off') return null;
    const later = () => {
        setHidden(true);
        try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + 30 * 86400000)); } catch (e) { /* stockage indisponible */ }
    };

    return (
        <section aria-label="Activer les notifications" className="mb-5 rounded-2xl border border-black/[0.08] bg-white p-4">
            <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF6CC]"><BellRing className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-medium text-[#141412]">Soyez prévenu à chaque vente</p>
                    <p className="mt-0.5 text-[13.5px] leading-snug text-[#5F5E58]">Une notification sur ce téléphone, même quand l’application est fermée.</p>
                </div>
                <button type="button" onClick={later} aria-label="Plus tard" className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#8B8A83] hover:bg-black/5"><X className="h-4 w-4" /></button>
            </div>
            <button type="button" onClick={enable} disabled={busy} className="mt-3 h-11 w-full rounded-full bg-[#FFCC00] text-[14px] font-medium text-[#141412] hover:bg-[#F5C400] active:scale-[0.98] disabled:opacity-60">Activer les notifications</button>
        </section>
    );
}

/** Mon compte : réglage de cet appareil. */
export default function PushSettings() {
    const { key, state, busy, enable, disable } = usePush();
    const [ios, setIos] = useState(false);
    useEffect(() => setIos(installMode() === 'ios'), []);
    if (!key || !state) return null;

    return (
        <Card>
            <CardHeader title="Notifications sur cet appareil" sub="Nouvelle commande, argent disponible, retrait, stock faible, problème signalé." />
            <div className="mt-5">
                {state === 'on' && (
                    <div className="flex flex-wrap gap-2">
                        <Button onClick={() => axios.post(route('seller.push.test')).then(() => toast.success('Essai envoyé : il arrive dans quelques secondes')).catch(() => toast.error('Essai impossible. Patientez une minute.'))}>Envoyer un essai</Button>
                        <Button onClick={disable} disabled={busy}>Couper</Button>
                    </div>
                )}
                {state === 'off' && <Button variant="primary" onClick={enable} disabled={busy}>Activer les notifications</Button>}
                {state === 'denied' && <p className="text-[14px] text-[#5F5E58]">Elles sont bloquées. Autorisez Biolinko dans les réglages de notifications de votre téléphone ou de votre navigateur, puis revenez ici.</p>}
                {state === 'unsupported' && <p className="text-[14px] text-[#5F5E58]">{ios ? 'Sur iPhone, installez d’abord l’application (Partager, puis « Sur l’écran d’accueil ») et ouvrez-la depuis son icône.' : 'Ce navigateur ne gère pas les notifications. Essayez avec Chrome.'}</p>}
            </div>
        </Card>
    );
}
