// Montants dans la devise de la page : celle de la boutique affichée (vitrine), sinon celle du vendeur connecté.
// La devise courante est réglée à chaque page (app.jsx, ssr.jsx) : les composants n'ont pas à la transmettre.

const SYMBOLS = { XAF: 'FCFA', XOF: 'FCFA', CDF: 'FC', RWF: 'FRw', SLE: 'Le', UGX: 'USh', ZMW: 'K', GHS: 'GH₵' };
// Devises avec centimes (ISO 4217) ; les autres se comptent en unités entières
const DECIMALS = { CDF: 2, SLE: 2, ZMW: 2, GHS: 2 };

let current = 'XAF';

export function currencyFromPage(props) {
    return String(props?.store?.currency || props?.currency || 'XAF').toUpperCase();
}

export function setCurrency(code) {
    if (code) current = String(code).toUpperCase();
}

export const currentCurrency = () => current;

export const currencySymbol = (code = current) => SYMBOLS[String(code || 'XAF').toUpperCase()] ?? String(code);

const decimalsOf = (code) => DECIMALS[String(code || 'XAF').toUpperCase()] ?? 0;

/** « 7 000 FCFA », « 62,50 GH₵ ». ceil : arrondi au supérieur (montants payés par le client). */
export function money(amount, code = current, { ceil = false } = {}) {
    const factor = 10 ** decimalsOf(code);
    const raw = Number(amount) || 0;
    const value = (ceil ? Math.ceil(raw * factor - 1e-9) : Math.round(raw * factor)) / factor;
    const shown = Math.abs(value - Math.round(value)) >= 0.005 ? 2 : 0;

    return `${value.toLocaleString('fr-FR', { minimumFractionDigits: shown, maximumFractionDigits: shown })} ${currencySymbol(code)}`;
}
