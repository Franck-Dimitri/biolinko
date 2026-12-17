import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router, useForm } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { AlertTriangle, ChevronDown, Copy, Eye, ImagePlus, MoreHorizontal, Package, Pencil, Percent, Plus, Trash2, X } from 'lucide-react';
import { compressImages } from '@/Utils/imageCompressor';
import { productProfile } from '@/Components/Products/productProfiles';
import { absoluteStoreUrl } from '@/Components/Storefront/storeUrl';
import { Badge, Button, Empty, Field, PageHeader, SubPage, PlanLock, SearchInput, Stat, Tabs, fcfa, fieldClass, reveal } from '@/Components/Dashboard/UI';
import { currencySymbol, money } from '@/money';

const LOW_STOCK = 3;
const isPromo = (p) => p.is_promo && Number(p.promo_price) > 0 && Number(p.promo_price) < Number(p.price_vendor);
const blank = { title: '', description: '', category: '', seo_title: '', seo_description: '', price_vendor: '', stock: 10, min_order_quantity: 1, is_promo: false, promo_price: '', promo_start_at: '', promo_end_at: '', is_active: true, images_files: [], kept_images: [], variants: [] };

/** Aperçu et champs du résultat Google ; vides, Biolinko les remplit avec le nom, la description et le prix. */
function SeoFields({ data, setData, errors, store }) {
    const price = Number(data.is_promo && data.promo_price ? data.promo_price : data.price_vendor) || 0;
    const autoTitle = `${data.title || 'Nom du produit'} | ${store?.name || 'Ma boutique'}`;
    const plain = String(data.description || '').replace(/\s+/g, ' ').trim();
    const autoDesc = `${data.title || 'Ce produit'} à ${money(price)} chez ${store?.name || 'ma boutique'}. ${plain}`.slice(0, 160);
    const title = data.seo_title || autoTitle;
    const desc = data.seo_description || autoDesc;
    const counter = (v, max) => <span className={`text-[12px] tabular-nums ${v.length > max ? 'text-[#B91C1C]' : 'text-[#8B8A83]'}`}>{v.length}/{max}</span>;
    return (
        <div className="space-y-4">
            <div className="rounded-xl bg-[#F6F5F1] p-3" aria-label="Aperçu Google">
                <p className="truncate text-[12px] text-[#5F5E58]">biolinko.app › {store?.slug || 'boutique'} › p</p>
                <p className="truncate text-[17px] leading-snug text-[#1a0dab]">{title.slice(0, 65)}{title.length > 65 ? '…' : ''}</p>
                <p className="line-clamp-2 text-[13px] text-[#4d5156]">{desc.slice(0, 160)}</p>
            </div>
            <Field label="Titre sur Google" error={errors.seo_title} hint="Laissez vide pour « Nom du produit | Boutique ». Mettez les mots que vos clients tapent.">
                <div><input maxLength={70} value={data.seo_title} onChange={(e) => setData('seo_title', e.target.value)} placeholder={autoTitle} className={fieldClass} /><div className="mt-1 text-right">{counter(data.seo_title, 60)}</div></div>
            </Field>
            <Field label="Description sur Google" error={errors.seo_description}>
                <div><textarea rows={3} maxLength={170} value={data.seo_description} onChange={(e) => setData('seo_description', e.target.value)} placeholder={autoDesc} className={`${fieldClass} h-auto py-3`} /><div className="mt-1 text-right">{counter(data.seo_description, 160)}</div></div>
            </Field>
        </div>
    );
}

// Choix d'une liste avec leur supplément : « 6 parts, 8 parts +3000, 12 parts +6000 »
const toFieldRows = (fields = []) => fields.map((f) => ({
    label: f.label || '', type: f.type || 'text', required: !!f.required,
    options_text: (f.options || []).map((o, i) => (Number(f.prices?.[i]) > 0 ? `${o} +${f.prices[i]}` : o)).join(', '),
}));
const parseOptions = (text) => text.split(',').map((o) => o.trim()).filter(Boolean).map((o) => {
    const m = o.match(/^(.*?)\s*\+\s*([\d\s  .]+)\s*(?:f|fcfa)?$/i);
    return m && m[1] ? [m[1].trim(), parseInt(m[2].replace(/\D/g, ''), 10) || 0] : [o, 0];
});

const DURATIONS = [[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1 h 30'], [120, '2 h'], [180, '3 h'], [240, '4 h'], [360, '6 h'], [480, 'Journée (8 h)']];
const removeBtn = 'flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-[#8B8A83] hover:text-[#B91C1C]';

/** Détail facultatif : une ligne avec son résumé, qui s'ouvre au toucher. Replier ne perd rien. */
function DetailRow({ title, hint, summary, open, onToggle, onRemove, error, children }) {
    return (
        <div>
            <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left hover:bg-[#FAFAF8] sm:px-5">
                <span className="shrink-0 text-[15px] text-[#141412]">{title}</span>
                <span className={`min-w-0 flex-1 truncate text-right text-[14px] ${error ? 'text-[#B91C1C]' : summary ? 'text-[#5F5E58]' : 'text-[#8B8A83]'}`}>{error ? 'À corriger' : !open && (summary || 'Ajouter')}</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-[#8B8A83] transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence initial={false}>
                {open && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: 'easeOut' }} className="overflow-hidden">
                        <div className="px-4 pb-5 pt-1 sm:px-5">
                            {hint && <p className="mb-3 text-[13px] text-[#8B8A83]">{hint}</p>}
                            {children}
                            {onRemove && summary && <button type="button" onClick={onRemove} className="mt-3 text-[13px] text-[#5F5E58] underline underline-offset-4 hover:text-[#B91C1C]">Retirer</button>}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

/** Choix court en pastilles (en stock / sur commande). */
function Segmented({ label, options, value, onChange }) {
    return (
        <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-[#F2F1EC] p-1">
            {options.map(([key, text]) => (
                <button key={key} type="button" role="radio" aria-checked={value === key} onClick={() => onChange(key)}
                    className={`min-h-10 rounded-lg px-1 text-[13.5px] leading-tight transition-colors sm:text-[14px] ${value === key ? 'bg-white font-medium text-[#141412] shadow-sm' : 'text-[#5F5E58] hover:text-[#141412]'}`}>{text}</button>
            ))}
        </div>
    );
}

/** Lignes « libellé : valeur » (caractéristiques, composition…). */
function SpecsRows({ rows, setData, ex, error }) {
    const setRow = (i, k, v) => setData('specs', rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
    return (
        <div className="space-y-2">
            {rows.map((r, i) => (
                <div key={i} className="flex gap-2">
                    <input aria-label="Libellé" value={r.label} maxLength={40} onChange={(e) => setRow(i, 'label', e.target.value)} placeholder={ex[0]} className={`${fieldClass} w-[38%]`} />
                    <input aria-label="Valeur" value={r.value} maxLength={120} onChange={(e) => setRow(i, 'value', e.target.value)} placeholder={ex[1]} className={`${fieldClass} min-w-0 flex-1`} />
                    <button type="button" aria-label="Supprimer la ligne" onClick={() => setData('specs', rows.filter((_, j) => j !== i))} className={removeBtn}><Trash2 className="h-4 w-4" /></button>
                </div>
            ))}
            {rows.length < 12 && <button type="button" onClick={() => setData('specs', [...rows, { label: '', value: '' }])} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#141412] underline-offset-4 hover:underline"><Plus className="h-3.5 w-3.5" /> Ajouter une ligne</button>}
            {error && <p className="text-[13px] text-[#B91C1C]">{error}</p>}
        </div>
    );
}

/** Questions posées au client à la commande (message sur le gâteau, mensurations…). */
function ClientFields({ data, setData, errors }) {
    const setField = (i, k, v) => setData('custom_fields', data.custom_fields.map((row, j) => (j === i ? { ...row, [k]: v } : row)));
    const fieldError = Object.entries(errors).find(([k]) => k.startsWith('custom_fields'))?.[1];
    return (
        <div className="space-y-2">
            {data.custom_fields.map((f, i) => (
                <div key={i} className="space-y-2 rounded-2xl bg-[#F6F5F1] p-3">
                    <div className="flex gap-2">
                        <input aria-label="Question" value={f.label} maxLength={60} onChange={(e) => setField(i, 'label', e.target.value)} placeholder="Ex. Message sur le gâteau" className={`${fieldClass} min-w-0 flex-1`} />
                        <button type="button" aria-label="Supprimer la question" onClick={() => setData('custom_fields', data.custom_fields.filter((_, j) => j !== i))} className={removeBtn}><Trash2 className="h-4 w-4" /></button>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[#5F5E58]">
                        <label className="flex items-center gap-2"><input type="checkbox" checked={f.type === 'select'} onChange={(e) => setField(i, 'type', e.target.checked ? 'select' : 'text')} className="h-4 w-4 rounded border-black/20 text-[#141412] focus:ring-0" /> Le client choisit dans une liste</label>
                        <label className="flex items-center gap-2"><input type="checkbox" checked={f.required} onChange={(e) => setField(i, 'required', e.target.checked)} className="h-4 w-4 rounded border-black/20 text-[#141412] focus:ring-0" /> Obligatoire</label>
                    </div>
                    {f.type === 'select' && (
                        <>
                            <input aria-label="Choix proposés" value={f.options_text} onChange={(e) => setField(i, 'options_text', e.target.value)} placeholder="6 parts, 8 parts +3000, 12 parts +6000" className={fieldClass} />
                            <p className="text-[12px] text-[#8B8A83]">Séparez les choix par des virgules. « +montant » ajoute un supplément au prix.</p>
                        </>
                    )}
                </div>
            ))}
            {data.custom_fields.length < 5 && <button type="button" onClick={() => setData('custom_fields', [...data.custom_fields, { label: '', type: 'text', required: false, options_text: '' }])} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#141412] underline-offset-4 hover:underline"><Plus className="h-3.5 w-3.5" /> Ajouter une question</button>}
            {fieldError && <p className="text-[13px] text-[#B91C1C]">{fieldError}</p>}
        </div>
    );
}

function ProductEditor({ product, onClose, onAnother, limits, categories = [], store, template, leadTimes }) {
    const editing = !!product?.id;
    const profile = productProfile(store?.business_type);
    const madeDefault = template?.fulfillment === 'made_to_order' || !!profile.made;
    const starter = limits.plan === 'starter';
    const defaultLead = template?.lead_time_hours ?? 24;

    const initial = editing ? {
        ...blank,
        title: product.title || '', description: product.description || '', category: product.category || '', seo_title: product.seo_title || '', seo_description: product.seo_description || '', price_vendor: product.price_vendor != null ? Number(product.price_vendor) : '', stock: product.stock ?? 0,
        min_order_quantity: product.min_order_quantity || 1, is_promo: !!product.is_promo, promo_price: product.promo_price ? Number(product.promo_price) : '',
        promo_start_at: product.promo_start_at?.substring(0, 10) || '', promo_end_at: product.promo_end_at?.substring(0, 10) || '', is_active: !!product.is_active,
        kept_images: product.images?.length ? product.images : (product.image_url ? [product.image_url] : []),
        variants: (product.variants || []).map((v) => ({ id: v.id, name: v.name || '', size: v.size || '', color: v.color || '', price: v.price ? Number(v.price) : '', stock_quantity: v.stock_quantity ?? 10 })),
        fulfillment: product.fulfillment || 'stock', lead_time_hours: product.lead_time_hours ?? defaultLead, daily_capacity: product.daily_capacity ?? '',
        custom_fields: toFieldRows(product.custom_fields || []),
        duration_minutes: product.duration_minutes ?? '', specs: product.specs || [],
    } : {
        ...blank,
        category: product?.category || '', // gardée d'un produit à l'autre quand on en ajoute plusieurs
        // Nouveau produit : réglages du modèle de l'activité (pâtisserie → sur commande, 48 h, questions suggérées)
        fulfillment: madeDefault ? 'made_to_order' : 'stock', lead_time_hours: defaultLead, daily_capacity: '',
        custom_fields: madeDefault ? toFieldRows(template?.fields || []) : [], stock: madeDefault ? 0 : blank.stock,
        duration_minutes: '',
        specs: [], variants: [],
    };
    const form = useForm(initial);
    const { data, setData, errors, processing } = form;
    const made = data.fulfillment === 'made_to_order';
    const toConfirm = data.fulfillment === 'to_confirm';
    const tracksStock = data.fulfillment === 'stock';

    const [open, setOpen] = useState(null); // détail ouvert, un seul à la fois
    const [more, setMore] = useState(editing && (Number(initial.min_order_quantity) > 1 || !!initial.seo_title || !!initial.seo_description || !initial.is_active));

    // Choix « en stock / sur commande » : seulement pour les activités où les deux existent
    const canSwitch = !profile.service && (profile.extras.includes(madeDefault ? 'in_stock' : 'made_to_order') || made !== madeDefault);
    const choices = [['stock', 'En stock'], ...(!madeDefault || toConfirm ? [['to_confirm', 'À confirmer']] : []), ...(canSwitch ? [['made_to_order', 'Sur commande']] : [])]
        .filter(([k]) => !madeDefault || canSwitch || k === data.fulfillment);
    const switchTo = (fulfillment) => setData((d) => ({ ...d, fulfillment, ...(fulfillment === 'made_to_order' ? { lead_time_hours: d.lead_time_hours || defaultLead } : fulfillment === 'stock' ? { stock: Number(d.stock) > 0 ? d.stock : 10 } : {}) }));

    const toggleRow = (k) => {
        if (open === k) return setOpen(null);
        // Une ligne vierge prête à remplir ; vide, elle n'est pas enregistrée
        if (k === 'specs' && !data.specs.length) setData('specs', [{ label: '', value: '' }]);
        if (k === 'client_fields' && !data.custom_fields.length) setData('custom_fields', template?.fields?.length ? toFieldRows(template.fields) : [{ label: '', type: 'text', required: false, options_text: '' }]);
        return setOpen(k);
    };
    const clearRow = (k) => {
        setData((d) => ({ ...d, ...{
            variants: { variants: [] }, specs: { specs: [] }, client_fields: { custom_fields: [] }, capacity: { daily_capacity: '' }, description: { description: '' },
            promo: { promo_price: '', promo_start_at: '', promo_end_at: '' }, category: { category: '' }, seo: { seo_title: '', seo_description: '' }, min_qty: { min_order_quantity: 1 },
        }[k] }));
        setOpen(null);
    };

    const [previews, setPreviews] = useState([]);
    const [preparing, setPreparing] = useState(false);
    const slots = limits.max_images - data.kept_images.length - previews.length;
    const addFiles = async (e) => {
        const files = Array.from(e.target.files || []).slice(0, Math.max(0, slots));
        e.target.value = '';
        if (!files.length) return;
        setPreviews((p) => [...p, ...files.map((f) => URL.createObjectURL(f))]);
        setPreparing(true);
        const compressed = await compressImages(files);
        setData((d) => ({ ...d, images_files: [...d.images_files, ...compressed] }));
        setPreparing(false);
    };
    const removeNew = (i) => { setPreviews((p) => p.filter((_, j) => j !== i)); setData('images_files', data.images_files.filter((_, j) => j !== i)); };
    const removeKept = (url) => setData('kept_images', data.kept_images.filter((u) => u !== url));

    const setVariant = (i, k, v) => setData('variants', data.variants.map((row, j) => (j === i ? { ...row, [k]: v } : row)));
    const addVariant = () => {
        if (starter && data.variants.length >= 1) return toast.error('Le plan Starter permet 1 variante par produit.');
        setData('variants', [...data.variants, { name: '', size: '', color: '', price: '', stock_quantity: 10 }]);
    };
    // « S, M, L, XL » : une variante par valeur, sans doublon
    const [quick, setQuick] = useState('');
    const addQuick = () => {
        const known = new Set(data.variants.map((v) => v.size.trim().toLowerCase()));
        const sizes = [...new Set(quick.split(/[,;]+/).map((x) => x.trim()).filter(Boolean))].filter((x) => !known.has(x.toLowerCase()));
        if (!sizes.length) return;
        if (starter && data.variants.length + sizes.length > 1) { toast.error('Le plan Starter permet 1 variante par produit.'); return; }
        setData('variants', [...data.variants.filter((v) => v.size.trim() || v.color.trim()), ...sizes.map((size) => ({ name: '', size, color: '', price: '', stock_quantity: 10 }))]);
        setQuick('');
    };

    const submit = (e) => {
        e.preventDefault();
        const another = e.nativeEvent?.submitter?.value === 'another';
        const opts = {
            forceFormData: true, preserveScroll: true,
            onSuccess: () => { toast.success(editing ? 'Produit mis à jour' : 'Produit ajouté'); (another ? onAnother : onClose)(data.category); },
            // L'erreur peut être dans un détail replié : on l'ouvre
            onError: (errs) => { const row = rowOf(Object.keys(errs)); if (row) setOpen(row); },
        };
        // Un tableau vide n'est pas transmis en multipart : valeurs neutres pour « tout retirer »
        form.transform((d) => ({
            ...d,
            kept_images: d.kept_images.length ? d.kept_images : [''],
            variants: d.variants.filter((v) => v.size?.trim() || v.color?.trim()).length ? d.variants.filter((v) => v.size?.trim() || v.color?.trim()) : [{ name: '' }],
            stock: d.fulfillment === 'stock' ? d.stock : 0,
            is_promo: Number(d.promo_price) > 0,
            daily_capacity: d.daily_capacity === '' ? null : d.daily_capacity,
            custom_fields: d.custom_fields.filter((f) => f.label.trim()).map((f) => {
                const o = f.type === 'select' ? parseOptions(f.options_text) : [];
                return { label: f.label.trim(), type: f.type, required: f.required ? 1 : 0, options: o.map((x) => x[0]), prices: o.map((x) => x[1]) };
            }),
            // Liste vide : une ligne vide pour que « tout retirer » soit bien transmis
            specs: d.specs.filter((r) => r.label.trim() && r.value.trim()).length ? d.specs.filter((r) => r.label.trim() && r.value.trim()) : [{ label: '', value: '' }],
            duration_minutes: d.fulfillment === 'made_to_order' ? d.duration_minutes : '',
        }));
        if (editing) form.post(route('products.update.post', product.id), opts);
        else form.post(route('products.store'), opts);
    };

    const v2 = !!profile.variants?.b;
    const filledVariants = data.variants.filter((v) => v.size.trim() || v.color.trim());
    const filledSpecs = data.specs.filter((r) => r.label.trim() && r.value.trim());
    const filledFields = data.custom_fields.filter((f) => f.label.trim());
    const rows = {
        description: { title: 'Description', summary: data.description.trim(), errors: ['description'], content: () => (<>
            <textarea rows={4} aria-label="Description" value={data.description} onChange={(e) => setData('description', e.target.value)} placeholder={profile.desc} className={`${fieldClass} h-auto py-3`} />
        </>) },
        variants: profile.variants && { title: profile.variants.title, hint: !tracksStock ? 'Avec un prix différent si besoin.' : 'Avec un prix et un stock différents si besoin.', errors: ['variants'],
            summary: filledVariants.map((v) => [v.size, v.color].filter(Boolean).join(' ')).join(', '), content: () => (<>
                        <div className="space-y-2">
                    <div className="flex gap-2">
                        <input aria-label="Ajouter plusieurs à la fois" value={quick} onChange={(e) => setQuick(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addQuick(); } }} placeholder={`Plusieurs à la fois : ${profile.variants?.quick || 'S, M, L, XL'}`} className={`${fieldClass} min-w-0 flex-1`} />
                        <Button onClick={addQuick} disabled={!quick.trim()}>Ajouter</Button>
                    </div>
                {data.variants.map((v, i) => (
                    <div key={v.id || i} className={`grid gap-2 rounded-2xl bg-[#F6F5F1] p-2.5 grid-cols-[1fr_1fr_36px] ${!tracksStock ? (v2 ? 'sm:grid-cols-[1fr_1fr_120px_36px]' : 'sm:grid-cols-[1fr_120px_36px]') : (v2 ? 'sm:grid-cols-[1fr_1fr_110px_80px_36px]' : 'sm:grid-cols-[1fr_120px_90px_36px]')}`}>
                        <input aria-label={profile.variants.a} value={v.size} onChange={(e) => setVariant(i, 'size', e.target.value)} placeholder={profile.variants.a} className={fieldClass} />
                        {v2 && <input aria-label={profile.variants.b} value={v.color} onChange={(e) => setVariant(i, 'color', e.target.value)} placeholder={profile.variants.b} className={fieldClass} />}
                        <input aria-label="Prix de la variante" type="number" min="0" value={v.price} onChange={(e) => setVariant(i, 'price', e.target.value)} placeholder="Même prix" className={`${fieldClass} ${v2 ? 'order-2 sm:order-none' : ''}`} />
                        {tracksStock && <input aria-label="Stock de la variante" type="number" min="0" value={v.stock_quantity} onChange={(e) => setVariant(i, 'stock_quantity', e.target.value)} placeholder="Stock" className={`${fieldClass} order-2 sm:order-none`} />}
                        <button type="button" aria-label="Supprimer la variante" onClick={() => setData('variants', data.variants.filter((_, j) => j !== i))} className={`${removeBtn} order-1 sm:order-none`}><Trash2 className="h-4 w-4" /></button>
                    </div>
                ))}
                <button type="button" onClick={addVariant} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#141412] underline-offset-4 hover:underline"><Plus className="h-3.5 w-3.5" /> Ajouter une ligne</button>
            </div>
        </>) },
        category: { title: 'Catégorie', hint: 'Vos clients filtrent la boutique par catégorie.', summary: data.category, errors: ['category'], content: () => (<>
                        <input list="product-categories" maxLength={60} aria-label="Catégorie" value={data.category} onChange={(e) => setData('category', e.target.value)} placeholder="Ex. Robes" className={fieldClass} />
            <datalist id="product-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            {categories.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                    {categories.map((c) => (
                        <button key={c} type="button" onClick={() => setData('category', data.category === c ? '' : c)} className={`rounded-full border px-2.5 py-1 text-[12px] ${data.category === c ? 'border-[#141412] bg-[#141412] text-white' : 'border-black/10 text-[#5F5E58] hover:border-black/25'}`}>{c}</button>
                    ))}
                </div>
            )}
            {errors.category && <p className="mt-2 text-[13px] text-[#B91C1C]">{errors.category}</p>}
        </>) },
        promo: { title: 'Promotion', hint: 'Prix barré sur la boutique. Sans dates, elle dure jusqu’à ce que vous la retiriez.', summary: Number(data.promo_price) > 0 ? fcfa(data.promo_price) : '', errors: ['promo_price', 'promo_start_at', 'promo_end_at'], content: () => (<>
                        {starter ? <PlanLock plan="Pro" text="Les promotions sont disponibles à partir du plan Pro." /> : (
                <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Prix promo" error={errors.promo_price}><input type="number" min="0" value={data.promo_price} onChange={(e) => setData('promo_price', e.target.value)} className={fieldClass} /></Field>
                    <Field label="Début (facultatif)"><input type="date" value={data.promo_start_at} onChange={(e) => setData('promo_start_at', e.target.value)} className={fieldClass} /></Field>
                    <Field label="Fin (facultatif)"><input type="date" value={data.promo_end_at} onChange={(e) => setData('promo_end_at', e.target.value)} className={fieldClass} /></Field>
                </div>
            )}
        </>) },
        client_fields: made && { title: 'Questions au client', hint: 'Posées au moment de la commande. 5 au maximum.', summary: filledFields.map((f) => f.label).join(', '), errors: ['custom_fields'], content: () => (<>
                        <ClientFields data={data} setData={setData} errors={errors} />
        </>) },
        specs: profile.specs && { title: profile.specs.title, hint: 'Une information par ligne, 12 au maximum.', summary: filledSpecs.map((r) => `${r.label} : ${r.value}`).join(', '), errors: ['specs'], content: () => (<>
                        <SpecsRows rows={data.specs} setData={setData} ex={profile.specs.ex} error={errors.specs} />
        </>) },
        capacity: made && { title: 'Commandes par jour', hint: 'Au-delà, la date n’est plus proposée au client.', summary: data.daily_capacity ? `${data.daily_capacity} au plus` : '', errors: ['daily_capacity'], more: true, content: () => (<>
                        <input type="number" min="1" aria-label="Commandes max. par jour" value={data.daily_capacity} onChange={(e) => setData('daily_capacity', e.target.value)} placeholder="Ex. 5" className={`${fieldClass} sm:max-w-[200px]`} />
            {errors.daily_capacity && <p className="mt-2 text-[13px] text-[#B91C1C]">{errors.daily_capacity}</p>}
        </>) },
        min_qty: profile.extras.includes('min_qty') && { title: 'Quantité minimum', hint: 'Pour la vente en gros ou par lot.', summary: Number(data.min_order_quantity) > 1 ? String(data.min_order_quantity) : '', errors: ['min_order_quantity'], more: true, content: () => (<>
                        <input type="number" min="1" aria-label="Quantité minimum" value={data.min_order_quantity} onChange={(e) => setData('min_order_quantity', e.target.value)} className={`${fieldClass} sm:max-w-[200px]`} />
            {errors.min_order_quantity && <p className="mt-2 text-[13px] text-[#B91C1C]">{errors.min_order_quantity}</p>}
        </>) },
        seo: { title: 'Référencement Google', hint: 'Rempli automatiquement si vous ne touchez à rien.', summary: data.seo_title || data.seo_description, errors: ['seo_title', 'seo_description'], more: true, content: () => (<>
                        <SeoFields data={data} setData={setData} errors={errors} store={store} />
        </>) },
    };
    const hasError = (row, keys = Object.keys(errors)) => row.errors.some((e) => keys.some((k) => k === e || k.startsWith(`${e}.`)));
    const rowOf = (keys) => Object.keys(rows).find((k) => rows[k] && hasError(rows[k], keys));
    const renderRow = ([k, row]) => (
        <DetailRow key={k} title={row.title} hint={row.hint} summary={row.summary} open={open === k} error={hasError(row)} onToggle={() => toggleRow(k)} onRemove={() => clearRow(k)}>
            {row.content()}
            {k === 'variants' && errors.variants && <p className="mt-2 text-[13px] text-[#B91C1C]">{errors.variants}</p>}
        </DetailRow>
    );
    const list = Object.entries(rows).filter(([, row]) => row);
    const cover = data.kept_images[0] || previews[0];
    const promo = Number(data.promo_price) > 0 && Number(data.promo_price) < Number(data.price_vendor);

    return (
        <SubPage onClose={onClose} backLabel="Retour au catalogue" title={editing ? 'Modifier le produit' : 'Nouveau produit'} bare width="max-w-2xl"
            sub={editing ? null : 'Une photo, un nom et un prix suffisent.'}
            aside={(
                <div className="sticky top-24 hidden xl:block" aria-label="Aperçu">
                    <p className="mb-2 text-[13px] text-[#8B8A83]">Aperçu dans la boutique</p>
                    <div className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white p-3">
                        <div className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-2xl bg-[#F6F5F1]">
                            {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : <Package className="h-8 w-8 text-[#8B8A83]/60" />}
                        </div>
                        <p className="mt-3 line-clamp-2 px-1 text-[15px] text-[#141412]">{data.title || profile.name.replace(/^Ex\. /, '')}</p>
                        <p className="flex items-baseline gap-2 px-1 pb-1 text-[16px] font-medium tabular-nums text-[#141412]">
                            {fcfa(promo ? data.promo_price : data.price_vendor)}
                            {promo && <span className="text-[13px] font-normal text-[#8B8A83] line-through">{fcfa(data.price_vendor)}</span>}
                        </p>
                    </div>
                </div>
            )}>
            <form id="product-form" onSubmit={submit} className="space-y-4">
                {errors.title && errors.title.length > 60 && <div className="rounded-2xl bg-red-50 p-4 text-[14px] text-[#B91C1C]">{errors.title}</div>}

                {/* L'essentiel */}
                <div className="space-y-5 rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-6">
                    <section aria-label="Photos">
                        {slots > 0 && data.kept_images.length + previews.length === 0 ? (
                            <label className="flex h-40 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-black/20 bg-[#FAFAF8] text-center hover:border-black/40">
                                <ImagePlus className="h-6 w-6 text-[#141412]" />
                                <span className="mt-1 text-[15px] font-medium text-[#141412]">Ajouter des photos</span>
                                <span className="text-[13px] text-[#8B8A83]">Jusqu’à {limits.max_images}, la première est la principale</span>
                                <input type="file" accept="image/*" multiple onChange={addFiles} className="sr-only" />
                            </label>
                        ) : (
                            <div className="grid grid-cols-4 gap-2">
                                {data.kept_images.map((url, i) => (
                                <div key={url} className="group relative aspect-square overflow-hidden rounded-xl bg-[#F6F5F1]">
                                    <img src={url} alt="" className="h-full w-full object-cover" />
                                    {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-full bg-white/90 px-1.5 text-[10px] text-[#141412]">Principale</span>}
                                    <button type="button" onClick={() => removeKept(url)} aria-label="Retirer la photo" className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100"><X className="h-3.5 w-3.5" /></button>
                                </div>
                            ))}
                            {previews.map((url, i) => (
                                <div key={url} className="group relative aspect-square overflow-hidden rounded-xl bg-[#F6F5F1]">
                                    <img src={url} alt="" className="h-full w-full object-cover" />
                                    <button type="button" onClick={() => removeNew(i)} aria-label="Retirer la photo" className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/90"><X className="h-3.5 w-3.5" /></button>
                                </div>
                            ))}
                            {slots > 0 && (
                                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-black/15 text-[12px] text-[#5F5E58] hover:border-black/30 hover:bg-[#FAFAF8]">
                                    <ImagePlus className="h-5 w-5" /> Ajouter
                                    <input type="file" accept="image/*" multiple onChange={addFiles} className="sr-only" />
                                </label>
                            )}
                            </div>
                        )}
                        {slots <= 0 && starter && <p className="mt-2 text-[13px] text-[#8B8A83]">Plus de photos par produit avec le plan Pro.</p>}
                        {errors['images_files.0'] && <p className="mt-2 text-[13px] text-[#B91C1C]">{errors['images_files.0']}</p>}
                    </section>

                    <Field label="Nom" error={errors.title && errors.title.length <= 60 ? errors.title : null}>
                        <input required maxLength={255} value={data.title} onChange={(e) => setData('title', e.target.value)} placeholder={profile.name} className={fieldClass} />
                    </Field>

                    {choices.length > 1 && (
                        <div>
                            <Segmented label="Disponibilité" value={data.fulfillment} onChange={switchTo} options={choices} />
                            {toConfirm && <p className="mt-2 text-[13px] leading-snug text-[#5F5E58]">Le client demande, vous vérifiez chez votre fournisseur, puis il paie.</p>}
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                        <Field label={profile.price || 'Prix'} error={errors.price_vendor}>
                            <div className="relative"><input aria-label="Prix" required type="number" min="1" step="any" inputMode="decimal" value={data.price_vendor} onChange={(e) => setData('price_vendor', e.target.value)} className={`${fieldClass} pr-14`} /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-[#8B8A83]">{currencySymbol()}</span></div>
                        </Field>
                        {made ? (
                            <Field label={profile.service ? 'Réservable sous' : 'Préparation'} error={errors.lead_time_hours}>
                                <select value={data.lead_time_hours} onChange={(e) => setData('lead_time_hours', e.target.value)} className={fieldClass}>
                                    {Object.entries(leadTimes || {}).map(([h, label]) => <option key={h} value={h}>{label}</option>)}
                                </select>
                            </Field>
                        ) : tracksStock && (
                            <Field label="Stock" error={errors.stock}>
                                <input required type="number" min="0" inputMode="numeric" value={data.stock} onChange={(e) => setData('stock', e.target.value)} className={fieldClass} />
                            </Field>
                        )}
                        {made && profile.service && (
                            <Field label="Durée (facultatif)" error={errors.duration_minutes}>
                                <select value={data.duration_minutes} onChange={(e) => setData('duration_minutes', e.target.value)} className={fieldClass}>
                                    <option value="">Non précisée</option>
                                    {DURATIONS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
                                </select>
                            </Field>
                        )}
                    </div>
                </div>

                {/* Détails facultatifs, repliés */}
                <div>
                    <p className="mb-2 px-1 text-[13px] text-[#8B8A83]">Détails facultatifs</p>
                    <div className="divide-y divide-black/[0.06] overflow-hidden rounded-3xl border border-black/[0.06] bg-white">
                        {list.filter(([, row]) => !row.more).map(renderRow)}
                        {more ? (
                            <>
                                {list.filter(([, row]) => row.more).map(renderRow)}
                                <label className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3 sm:px-5">
                                    <span className="text-[15px] text-[#141412]">Visible sur la boutique</span>
                                    <input type="checkbox" checked={data.is_active} onChange={(e) => setData('is_active', e.target.checked)} className="h-5 w-5 rounded border-black/20 text-[#141412] focus:ring-0" />
                                </label>
                            </>
                        ) : (
                            <button type="button" onClick={() => setMore(true)} className="flex min-h-[52px] w-full items-center px-4 text-left text-[14px] text-[#5F5E58] hover:bg-[#FAFAF8] hover:text-[#141412] sm:px-5">Plus d’options</button>
                        )}
                    </div>
                </div>

                <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-2 border-t border-black/[0.06] bg-[#FAFAF8]/95 px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] backdrop-blur sm:mx-0 sm:flex-row-reverse sm:border-0 sm:px-0">
                    <Button variant="primary" type="submit" value="save" disabled={processing || preparing} className="h-12 w-full sm:w-auto">{preparing ? 'Préparation des photos…' : processing ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Ajouter le produit'}</Button>
                    {!editing && <Button type="submit" value="another" disabled={processing || preparing} className="h-11 w-full sm:h-12 sm:w-auto">Ajouter et passer au suivant</Button>}
                </div>
            </form>
        </SubPage>
    );
}

function ProductCard({ product, store, onEdit, index }) {
    const [menu, setMenu] = useState(false);
    // Menu « … » : se ferme au toucher ailleurs ou avec Échap (le survol n'existe pas sur téléphone)
    useEffect(() => {
        if (!menu) return undefined;
        const close = () => setMenu(false);
        const onKey = (e) => e.key === 'Escape' && close();
        const t = setTimeout(() => document.addEventListener('click', close), 0);
        document.addEventListener('keydown', onKey);
        return () => { clearTimeout(t); document.removeEventListener('click', close); document.removeEventListener('keydown', onKey); };
    }, [menu]);
    const promo = isPromo(product);
    const made = product.fulfillment === 'made_to_order';
    const low = !product.example_of && product.fulfillment === 'stock' && Number(product.stock) <= LOW_STOCK;
    const url = absoluteStoreUrl(store.slug, `/p/${product.slug}`);
    const image = product.image_url || product.images?.[0];

    const remove = () => {
        if (!confirm(product.example_of ? `Supprimer l’exemple « ${product.title} » ?` : `Supprimer « ${product.title} » ? Cette action est définitive.`)) return;
        router.delete(route('products.destroy', product.id), { preserveScroll: true, onSuccess: () => toast.success('Produit supprimé') });
    };
    const copy = async () => { try { await navigator.clipboard.writeText(url); toast.success('Lien du produit copié'); } catch (e) { /* indisponible */ } setMenu(false); };

    return (
        <motion.article {...reveal(Math.min(index, 10) * 0.03)} className={`group relative flex flex-row rounded-2xl sm:flex-col sm:rounded-3xl border border-black/[0.06] bg-white ${menu ? 'z-20' : ''} ${product.is_active || product.example_of ? '' : 'opacity-70'}`}>
            <button type="button" onClick={onEdit} className="relative aspect-square w-24 shrink-0 self-start overflow-hidden rounded-l-2xl bg-[#F6F5F1] sm:aspect-[4/3] sm:w-auto sm:self-auto sm:rounded-l-none sm:rounded-t-3xl">
                {image ? <img src={image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /> : <Package className="m-auto h-8 w-8 text-[#8B8A83]" />}
                <span className="absolute left-1.5 top-1.5 flex flex-wrap gap-1 sm:left-3 sm:top-3 sm:gap-1.5">
                    {product.example_of ? <Badge tone="warning">Exemple</Badge> : !product.is_active && <Badge>Masqué</Badge>}
                    {promo && <Badge tone="brand">−{Math.round((1 - product.promo_price / product.price_vendor) * 100)} %</Badge>}
                </span>
            </button>
            <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-4">
                <div className="flex items-start justify-between gap-2">
                    <h3 className="line-clamp-2 text-[14px] font-medium sm:text-[15px] text-[#141412]">{product.title}</h3>
                    <div className="relative shrink-0">
                        <button type="button" onClick={() => setMenu((v) => !v)} aria-label="Plus d’actions" className="flex h-8 w-8 items-center justify-center rounded-full text-[#5F5E58] hover:bg-black/5"><MoreHorizontal className="h-4 w-4" /></button>
                        <AnimatePresence>
                            {menu && (
                                <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} onMouseLeave={() => setMenu(false)}
                                    className="absolute right-0 top-9 z-10 w-48 rounded-2xl border border-black/[0.08] bg-white p-1.5 shadow-lg">
                                    <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl px-3 py-2 text-[14px] text-[#141412] hover:bg-[#F6F5F1]"><Eye className="h-4 w-4" /> Voir sur la boutique</a>
                                    <button type="button" onClick={copy} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[14px] text-[#141412] hover:bg-[#F6F5F1]"><Copy className="h-4 w-4" /> Copier le lien</button>
                                    <button type="button" onClick={() => { setMenu(false); remove(); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[14px] text-[#B91C1C] hover:bg-red-50"><Trash2 className="h-4 w-4" /> Supprimer</button>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                </div>
                <p className="mt-1 flex items-baseline gap-2">
                    <span className="text-[15px] font-medium tabular-nums sm:text-[16px] text-[#141412]">{fcfa(promo ? product.promo_price : product.price_vendor)}</span>
                    {promo && <span className="text-[13px] tabular-nums text-[#8B8A83] line-through">{Number(product.price_vendor).toLocaleString('fr-FR')}</span>}
                </p>
                <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-[12px] sm:pt-4 sm:text-[13px]">
                    <span className={low || product.example_of ? 'flex items-center gap-1 text-[#B45309]' : 'text-[#8B8A83]'}>
                        {product.example_of ? 'Exemple : modifiez-le puis rendez-le visible' : <>{low && <AlertTriangle className="h-3.5 w-3.5" />}{made ? 'Sur commande' : product.fulfillment === 'to_confirm' ? 'À confirmer' : Number(product.stock) === 0 ? 'Épuisé' : `${product.stock} en stock`}</>}
                        {product.variants?.length ? ` · ${product.variants.length} variante${product.variants.length > 1 ? 's' : ''}` : ''}
                    </span>
                    <Button size="sm" variant="ghost" onClick={onEdit} aria-label="Modifier"><Pencil className="h-4 w-4" /><span className="hidden sm:inline">Modifier</span></Button>
                </div>
                {product.example_of && (
                    <button type="button" onClick={remove} className="mt-2 flex h-9 items-center justify-center gap-2 rounded-full border border-black/10 text-[13px] sm:mt-3 sm:h-10 sm:text-[13.5px] text-[#B91C1C] hover:border-red-200 hover:bg-red-50">
                        <Trash2 className="h-4 w-4" /> Supprimer cet exemple
                    </button>
                )}
            </div>
        </motion.article>
    );
}

export default function Index({ store, products = [], metrics, planLimits, template, leadTimes }) {
    const [editing, setEditing] = useState(null); // null | {} (nouveau) | produit
    const [tab, setTab] = useState('all');
    const [search, setSearch] = useState('');
    const limits = { max_products: 10, max_stock: 25, max_images: 2, plan: 'starter', ...planLimits };
    // Les produits d'exemple ne comptent pas dans la limite du plan
    const examples = products.filter((p) => p.example_of);
    const ownCount = products.length - examples.length;
    const atLimit = ownCount >= limits.max_products;
    const removeExamples = () => {
        if (!confirm(`Supprimer les ${examples.length} produits d’exemple ? Vos propres produits ne sont pas touchés.`)) return;
        router.delete(route('products.examples.destroy'), { preserveScroll: true, onSuccess: () => toast.success('Produits d’exemple supprimés') });
    };

    const counts = useMemo(() => ({
        active: products.filter((p) => p.is_active).length,
        promo: products.filter(isPromo).length,
        low: products.filter((p) => !p.example_of && p.fulfillment === 'stock' && Number(p.stock) <= LOW_STOCK).length,
        hidden: products.filter((p) => !p.is_active).length,
    }), [products]);

    const shown = products.filter((p) => {
        if (search && !p.title.toLowerCase().includes(search.toLowerCase())) return false;
        if (tab === 'promo') return isPromo(p);
        if (tab === 'low') return !p.example_of && p.fulfillment === 'stock' && Number(p.stock) <= LOW_STOCK;
        if (tab === 'hidden') return !p.is_active;
        return true;
    });

    return (
        <AuthenticatedLayout>
            <Head title="Produits, Biolinko" />
            {editing && <ProductEditor key={editing.id || `new-${editing.n || 0}`} product={editing} limits={limits} store={store} template={template} leadTimes={leadTimes} categories={[...new Set(products.map((p) => p.category).filter(Boolean))].sort()} onClose={() => setEditing(null)} onAnother={(category) => setEditing({ category, n: Date.now() })} />}
            <div className="space-y-6 pb-12" hidden={!!editing}>
                <PageHeader title="Produits" sub="Votre catalogue, vos prix, vos stocks et vos promotions."
                    actions={<Button variant="primary" onClick={() => setEditing({})} disabled={atLimit}><Plus className="h-4 w-4" /> Nouveau produit</Button>} />

                {examples.length > 0 && (
                    <div className="flex flex-col gap-3 rounded-2xl border border-[#FFCC00]/60 bg-[#FFFBEA] p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-[14px] text-[#141412]">
                            <span className="font-medium">{examples.length > 1 ? `${examples.length} produits d’exemple` : '1 produit d’exemple'}</span> pour vous inspirer. Modifiez-les pour en faire vos produits, ou supprimez-les. Ils ne comptent pas dans votre limite et restent invisibles pour vos clients.
                        </p>
                        {examples.length > 1 && <Button onClick={removeExamples} className="shrink-0"><Trash2 className="h-4 w-4" /> Supprimer tous les exemples</Button>}
                    </div>
                )}

                {atLimit && <PlanLock plan={limits.plan === 'starter' ? 'Pro' : 'Growth'} text={`Vous avez atteint la limite de ${limits.max_products} produits de votre plan.`} />}

                <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
                    <Stat label="Produits" value={`${ownCount} / ${limits.max_products > 9999 ? '∞' : limits.max_products}`} hint={`${counts.active} visible${counts.active > 1 ? 's' : ''} sur la boutique`} Icon={Package} delay={0.03} />
                    <Stat label="Valeur du stock" value={fcfa(metrics?.totalStockValue)} hint="Prix × quantités" Icon={Package} delay={0.06} />
                    <Stat label="Stock faible" value={counts.low} hint={`${LOW_STOCK} unités ou moins`} Icon={AlertTriangle} accent={counts.low > 0} delay={0.09} />
                    <Stat label="En promotion" value={counts.promo} Icon={Percent} delay={0.12} />
                </div>

                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <Tabs id="products" value={tab} onChange={setTab} tabs={[['all', 'Tous', products.length], ['promo', 'En promotion', counts.promo], ['low', 'Stock faible', counts.low], ['hidden', 'Masqués', counts.hidden]]} />
                    <SearchInput value={search} onChange={setSearch} placeholder="Rechercher un produit" className="lg:w-72" />
                </div>

                {shown.length ? (
                    <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
                        {shown.map((p, i) => <ProductCard key={p.id} product={p} store={store} index={i} onEdit={() => setEditing(p)} />)}
                    </div>
                ) : (
                    <Empty Icon={Package} title={products.length ? 'Aucun produit ici' : 'Ajoutez votre premier produit'}
                        text={products.length ? 'Essayez un autre filtre ou une autre recherche.' : 'Une photo, un nom et un prix suffisent pour commencer à vendre.'}
                        action={!products.length && <Button variant="primary" onClick={() => setEditing({})}><Plus className="h-4 w-4" /> Nouveau produit</Button>} />
                )}
            </div>

        </AuthenticatedLayout>
    );
}
