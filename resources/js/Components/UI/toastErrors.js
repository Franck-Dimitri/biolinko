import { toast } from 'sonner';

const MAX = 90;

/**
 * Une seule notification courte pour les erreurs d'un formulaire. Le détail reste sous chaque champ.
 * Même identifiant à chaque fois : un nouvel essai remplace la notification, elles ne s'empilent pas.
 */
export function toastErrors(errors, fallback = 'Vérifiez les champs signalés.') {
    const list = Object.values(errors || {}).flat().filter(Boolean);
    if (!list.length) return;
    const first = String(list[0]);
    const short = errors.limite || (list.length === 1 && first.length <= MAX ? first : fallback);
    toast.error(short, { id: 'form-errors' });
}
