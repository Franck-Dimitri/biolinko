import { track } from '@/Components/Storefront/pixels';
import { usePage } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import { money } from '@/money';

// Frais de service ajoutés au prix vendeur, calculés sur le total (même règle que Order::clientFee).
export function serviceFee(subtotal, percent) {
    return Math.ceil(subtotal * (percent ?? 3.5) / 100);
}

export function useServiceFeePercent() {
    return usePage().props.payments?.client_fee_percent ?? 3.5;
}

// Montant payé par le client, dans la devise de la boutique (nom historique)
export function formatFcfa(amount) {
    return money(amount, undefined, { ceil: true });
}

const cartKey = (storeId) => `biolinko_cart_${storeId}`;
const CART_EVENT = 'biolinko:cart';

function readCart(storeId) {
    try {
        return JSON.parse(localStorage.getItem(cartKey(storeId)) || '[]') || [];
    } catch (e) {
        return [];
    }
}

// Prix unitaire réellement facturé : variante > promo > prix normal.
export function unitPrice(product, variant = null) {
    if (variant?.price && Number(variant.price) > 0) return Number(variant.price);
    const isPromo = Boolean(product.promo_active);
    return Number(isPromo ? product.promo_price : product.price_vendor);
}

/** Supplément d'un choix de liste (« 12 parts » → 6000), d'après les prix du champ. */
export function optionPrice(field, value) {
    const i = (field?.options || []).indexOf(value);
    return i > -1 ? Number(field.prices?.[i]) || 0 : 0;
}

/** « 1 h 30 », « 45 min » : durée d'une prestation. */
export function durationLabel(minutes) {
    const m = Number(minutes) || 0;
    if (!m) return '';
    if (m < 60) return `${m} min`;
    return `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`;
}

/** Date et moment choisis sur la vitrine (accueil « Créneaux »), repris au paiement. */
export const scheduleKey = (storeId) => `biolinko_schedule_${storeId}`;

/** « 48 heures », « 3 jours », « 1 semaine » : délai de préparation d'un produit sur commande. */
export function leadTimeLabel(hours) {
    const h = Number(hours) || 0;
    if (h <= 0) return 'tout de suite';
    if (h < 24) return `${h} h`;
    if (h % 168 === 0) return `${h / 168} semaine${h / 168 > 1 ? 's' : ''}`;
    if (h % 24 === 0) return h === 24 ? '24 h' : h === 48 ? '48 h' : `${h / 24} jours`;
    return `${h} h`;
}

/** Date la plus proche possible (AAAA-MM-JJ) pour une commande, selon le plus long délai de préparation. */
export function earliestDate(hours) {
    const d = new Date(Date.now() + (Number(hours) || 0) * 3600 * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function variantLabel(v) {
    if (!v) return '';
    return v.name || [v.size, v.color].filter(Boolean).join(' · ');
}

/**
 * Panier d'une boutique, partagé entre toutes les pages (vitrine, fiche produit, en-tête)
 * via localStorage + un évènement pour synchroniser les composants montés.
 */
export default function useCart(storeId) {
    const [items, setItems] = useState([]);
    const feePercent = useServiceFeePercent();

    useEffect(() => {
        if (!storeId) return;
        setItems(readCart(storeId));
        const sync = (e) => {
            if (!e.detail || e.detail === storeId) setItems(readCart(storeId));
        };
        window.addEventListener(CART_EVENT, sync);
        window.addEventListener('storage', sync);
        return () => {
            window.removeEventListener(CART_EVENT, sync);
            window.removeEventListener('storage', sync);
        };
    }, [storeId]);

    const save = useCallback((next) => {
        setItems(next);
        try {
            localStorage.setItem(cartKey(storeId), JSON.stringify(next));
        } catch (e) { /* stockage indisponible */ }
        window.dispatchEvent(new CustomEvent(CART_EVENT, { detail: storeId }));
    }, [storeId]);

    const add = useCallback((product, quantity = null, variant = null, customizations = []) => {
        const minQ = product.min_order_quantity || 1;
        const qty = Math.max(quantity || minQ, minQ);
        const v = variant || product.variants?.[0] || null;
        // Suppléments des choix du configurateur (recalculés par le serveur au paiement)
        const price = unitPrice(product, v) + (customizations || []).reduce((a, c) => a + (Number(c.price) || 0), 0);
        track('AddToCart', { value: price * qty, id: product.id, name: product.title });
        // Mesures de lancement : ajouts au panier par template (compteur anonyme)
        try { navigator.sendBeacon?.(`/t/panier/${storeId}`); } catch (e) { /* mesure facultative */ }
        const current = readCart(storeId);
        // Même produit avec des précisions différentes (message sur le gâteau…) = deux lignes du panier
        const custom = (customizations || []).filter((c) => c.value);
        const sameCustom = (it) => JSON.stringify(it.customizations || []) === JSON.stringify(custom);
        const idx = current.findIndex((it) => it.product_id === product.id && it.variant_id === (v?.id ?? null) && sameCustom(it));

        if (idx > -1) {
            current[idx] = { ...current[idx], quantity: current[idx].quantity + qty };
        } else {
            current.push({
                product_id: product.id,
                title: product.title,
                image_url: product.image_url || product.images?.[0] || null,
                variant_id: v?.id ?? null,
                variant_label: variantLabel(v),
                min_order_quantity: minQ,
                price_vendor: price,
                price_display: Math.ceil(price),
                quantity: qty,
                customizations: custom,
                made_to_order: product.fulfillment === 'made_to_order',
                to_confirm: product.fulfillment === 'to_confirm',
                lead_time_hours: product.lead_time_hours || 0,
            });
        }
        save(current);
    }, [storeId, save]);

    const setQuantity = useCallback((index, qty) => {
        const current = [...items];
        if (!current[index]) return;
        if (qty < (current[index].min_order_quantity || 1)) return;
        current[index] = { ...current[index], quantity: qty };
        save(current);
    }, [items, save]);

    const remove = useCallback((index) => save(items.filter((_, i) => i !== index)), [items, save]);
    const clear = useCallback(() => save([]), [save]);

    const count = items.reduce((acc, it) => acc + (it.quantity || 1), 0);
    const subtotal = items.reduce((acc, it) => acc + (it.price_display || it.price_vendor || 0) * (it.quantity || 1), 0);
    const fee = serviceFee(subtotal, feePercent);

    return { items, add, setQuantity, remove, clear, count, subtotal, fee, total: subtotal + fee };
}
