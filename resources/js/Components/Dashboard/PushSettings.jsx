import { usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Button, Card, CardHeader } from '@/Components/Dashboard/UI';
import { disablePush, enablePush, pushState } from '@/push';
import { installMode } from '@/pwa';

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
