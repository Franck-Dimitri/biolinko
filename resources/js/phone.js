// Numéros de téléphone selon le pays (config/payments.php, partagé en props.countries).
// Mêmes règles que Countries::formatPhone côté serveur.

const CAMEROUN = { code: 'CM', name: 'Cameroun', dial: '237', digits: [9], operators: ['MTN', 'ORANGE'], prefixes: {} };

// Liste des pays ouverts, réglée au démarrage (app.jsx, ssr.jsx) pour les fonctions hors composant
let known = [];
let defaultCode = 'CM';
export function setCountries(list, code) {
    if (Array.isArray(list) && list.length) known = list;
    if (code) defaultCode = String(code).toUpperCase();
}

export function countryInfo(countries, code) {
    const key = String(code || 'CM').toUpperCase();
    return (countries?.length ? countries : known).find((c) => c.code === key) || CAMEROUN;
}

const OP_LABELS = { MTN: 'MTN MoMo', ORANGE: 'Orange Money', MOOV: 'Moov Money', AIRTEL: 'Airtel Money', FREE: 'Free Money', MPESA: 'M-Pesa', VODACOM: 'M-Pesa', TELECEL: 'Telecel Cash', AIRTELTIGO: 'AirtelTigo Money' };

/** « MTN MoMo et Orange Money » : les opérateurs Mobile Money du pays de la boutique. */
export function operatorsText(code = defaultCode) {
    const labels = [...new Set((countryInfo(null, code).operators || []).map((op) => OP_LABELS[op] || op))];
    if (labels.length < 2) return labels[0] || 'Mobile Money';
    return `${labels.slice(0, -1).join(', ')} et ${labels[labels.length - 1]}`;
}

/** Numéro pour un lien wa.me : déjà international, ou complété avec l'indicatif du pays de la boutique. */
export function waNumber(raw, code = defaultCode) {
    const d = String(raw || '').replace(/\D/g, '');
    const country = countryInfo(null, code);
    return internationalPhone(d, country) || d;
}

/** Chiffres du numéro local, sans indicatif (un 0 de tête en trop est toléré). */
export function localDigits(raw, country) {
    let d = String(raw || '').replace(/\D/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    const lengths = country.digits || [9];
    if (d.startsWith(country.dial) && lengths.includes(d.length - country.dial.length)) d = d.slice(country.dial.length);
    const max = Math.max(...lengths);
    return d.slice(0, max + (d.startsWith('0') && !lengths.includes(d.length) ? 1 : 0));
}

/** Numéro local normalisé (0 de tête retiré s'il est en trop), ou null s'il n'a pas la bonne longueur. */
function normalized(raw, country) {
    const lengths = country.digits || [9];
    let d = localDigits(raw, country);
    if (!lengths.includes(d.length) && d.startsWith('0') && lengths.includes(d.length - 1)) d = d.slice(1);
    if (!lengths.includes(d.length)) return null;
    if (country.code === 'CM' && !d.startsWith('6')) return null;
    return d;
}

export const isValidPhone = (raw, country) => normalized(raw, country) !== null;

/** Format international sans « + » (ex. 237690112233), ou chaîne vide si invalide. */
export function internationalPhone(raw, country) {
    const d = normalized(raw, country);
    return d ? `${country.dial}${d}` : '';
}

/** Saisie lisible : 690 11 22 33, 07 12 34 56 78. */
export function formatLocal(raw, country) {
    const d = localDigits(raw, country);
    const head = d.length % 2 === 1 ? 3 : 2;
    const parts = [d.slice(0, head)];
    for (let i = head; i < d.length; i += 2) parts.push(d.slice(i, i + 2));
    return parts.filter(Boolean).join(' ');
}

/** Exemple affiché dans le champ : 6XX XX XX XX au Cameroun, sinon des X à la bonne longueur. */
export function phonePlaceholder(country) {
    if (country.code === 'CM') return '6XX XX XX XX';
    return formatLocal('1'.repeat(Math.max(...(country.digits || [9]))), country).replace(/1/g, 'X');
}

/** Opérateur probable (mêmes préfixes que le serveur), sinon null. */
export function detectOperator(raw, country) {
    const d = normalized(raw, country) ?? localDigits(raw, country);
    if (d.length < 2) return null;
    // Saisie en cours avec un 0 national (Ghana : 024…) : on essaie aussi sans ce 0
    const candidates = d.startsWith('0') ? [d, d.slice(1)] : [d];
    for (const [operator, prefixes] of Object.entries(country.prefixes || {})) {
        if (candidates.some((c) => prefixes.some((p) => c.startsWith(p)))) return operator;
    }
    return null;
}

/** +237690112233 → « +237 6 90 11 22 33 » quel que soit le pays (indicatif reconnu dans la liste). */
export function displayPhone(phone, countries) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    const country = ((countries?.length ? countries : known)).find((c) => digits.startsWith(c.dial)) || (digits.startsWith('237') ? CAMEROUN : null);
    if (!country) return `+${digits}`;
    return `+${country.dial} ${formatLocal(digits.slice(country.dial.length), country)}`;
}
