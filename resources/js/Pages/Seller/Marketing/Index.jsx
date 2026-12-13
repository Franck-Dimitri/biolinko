import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { operatorsText } from '@/phone';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowRight, Check, Copy, Link2, Megaphone, Percent, Repeat, ShoppingBag, Target, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { FacebookIcon, TiktokIcon, WhatsappIcon } from '@/Components/UI/BrandIcons';
import { Badge, Button, Card, CardHeader, Field, PageHeader, PlanLock, Stat, fcfa, fieldClass } from '@/Components/Dashboard/UI';
import { absoluteStoreUrl } from '@/Components/Storefront/storeUrl';

function Action({ done, title, text, href, cta, Icon, highlight }) {
    return (
        <li className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${highlight && !done ? 'border-[#FFCC00]/60 bg-[#FFFBEA]' : 'border-black/[0.06] bg-white'}`}>
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${done ? 'bg-[#DCFCE7] text-[#15803D]' : highlight ? 'bg-[#FFCC00] text-[#141412]' : 'bg-[#F6F5F1] text-[#141412]'}`}>
                {done ? <Check className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-[#141412]">{title}</span>
                <span className="block text-[14px] text-[#5F5E58]">{text}</span>
            </span>
            {href && <Button size="sm" variant={highlight && !done ? 'primary' : 'secondary'} href={href}>{cta} <ArrowRight className="h-4 w-4" /></Button>}
        </li>
    );
}

function SeoCard({ store, seo }) {
    const { data, setData, post, processing, errors } = useForm({ seo_title: seo.seo_title || '', seo_description: seo.seo_description || '' });
    const place = store.city_location ? ` à ${store.city_location}` : '';
    const autoTitle = `${store.name}${store.category ? ` : ${store.category}${place}` : place}`;
    const autoDesc = (store.description || `${store.name} : boutique en ligne${place}. Paiement sécurisé ${operatorsText(store.country)}, livraison.`).slice(0, 160);
    const checks = [
        [seo.published, 'Boutique publiée', 'Une boutique en brouillon n’apparaît pas sur Google.'],
        [seo.missing_photo === 0, 'Chaque produit a une photo', `${seo.missing_photo} produit(s) sans photo : Google Images et l’aperçu WhatsApp en ont besoin.`],
        [seo.short_description === 0, 'Descriptions détaillées', `${seo.short_description} produit(s) avec une description de moins de 80 caractères. Décrivez matière, tailles, usage.`],
        [seo.missing_category === 0, 'Produits classés en catégories', `${seo.missing_category} produit(s) sans catégorie.`],
        [seo.reviews > 0, 'Au moins un avis client', 'Les étoiles peuvent s’afficher sous votre produit dans Google.'],
        [seo.has_about, 'Boutique bien décrite', 'Décrivez votre activité en 2 ou 3 phrases (Ma boutique) : Google et les assistants IA s’en servent pour vous recommander.'],
        [seo.has_place, 'Ville et adresse renseignées', 'Indiquez votre ville et votre quartier (Ma boutique) pour apparaître dans les recherches « près de chez moi ».'],
        [seo.has_hours, 'Horaires d’ouverture', 'Ajoutez vos horaires (Ma boutique) : ils s’affichent dans Google et rassurent vos clients.'],
    ];
    const score = checks.filter(([ok]) => ok).length;
    return (
        <Card delay={0.16}>
            <CardHeader title="Référencement Google" sub={`${seo.indexed_products} produit(s) proposés à Google · ${score}/${checks.length} bonnes pratiques`} />
            <ul className="mt-4 space-y-2">
                {checks.map(([ok, label, fix]) => (
                    <li key={label} className="flex items-start gap-2.5 text-[14px]">
                        <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${ok ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FFF3C4] text-[#7A5B00]'}`}>{ok ? <Check className="h-3 w-3" /> : '!'}</span>
                        <span><span className="text-[#141412]">{label}</span>{!ok && <span className="block text-[13px] text-[#8B8A83]">{fix}</span>}</span>
                    </li>
                ))}
            </ul>
            <form onSubmit={(e) => { e.preventDefault(); post(route('seller.seo.update'), { preserveScroll: true, onSuccess: () => toast.success('Référencement enregistré') }); }} className="mt-6 space-y-4 border-t border-black/[0.06] pt-5">
                <div className="rounded-xl bg-[#F6F5F1] p-3" aria-label="Aperçu Google">
                    <p className="truncate text-[12px] text-[#5F5E58]">biolinko.app › {store.slug}</p>
                    <p className="truncate text-[17px] leading-snug text-[#1a0dab]">{(data.seo_title || autoTitle).slice(0, 65)}</p>
                    <p className="line-clamp-2 text-[13px] text-[#4d5156]">{(data.seo_description || autoDesc).slice(0, 160)}</p>
                </div>
                <Field label="Titre de la boutique sur Google" error={errors.seo_title} hint={`Facultatif. Mettez ce que vos clients cherchent, ex. « Pagnes et robes wax à Douala ». ${data.seo_title.length}/60`}>
                    <input maxLength={70} value={data.seo_title} onChange={(e) => setData('seo_title', e.target.value)} placeholder={autoTitle} className={fieldClass} />
                </Field>
                <Field label="Description sur Google" error={errors.seo_description} hint={`Facultatif. ${data.seo_description.length}/160`}>
                    <textarea rows={3} maxLength={170} value={data.seo_description} onChange={(e) => setData('seo_description', e.target.value)} placeholder={autoDesc} className={`${fieldClass} h-auto py-3`} />
                </Field>
                <div className="flex justify-end"><Button variant="primary" type="submit" disabled={processing}>Enregistrer</Button></div>
            </form>
        </Card>
    );
}

export default function Index({ store, user, stats = {}, topProducts = [], marketing, seo }) {
    const { errors } = usePage().props;
    const [pixels, setPixels] = useState(marketing);
    const [saving, setSaving] = useState(false);
    const shopLink = absoluteStoreUrl(store.slug);
    const trend = stats.revenue_trend;

    const copy = async () => {
        try { await navigator.clipboard.writeText(shopLink); toast.success('Lien de la boutique copié'); } catch (e) { /* indisponible */ }
    };
    const save = (e) => {
        e.preventDefault();
        setSaving(true);
        router.post(route('seller.marketing.update'), pixels, { preserveScroll: true, onFinish: () => setSaving(false) });
    };

    const actions = [
        {
            done: stats.abandoned_count === 0, highlight: true, Icon: Repeat,
            title: stats.abandoned_count ? `Relancer ${stats.abandoned_count} commande${stats.abandoned_count > 1 ? 's' : ''} non payée${stats.abandoned_count > 1 ? 's' : ''}` : 'Aucune commande à relancer',
            text: stats.abandoned_count ? `${fcfa(stats.abandoned_value)} de ventes à récupérer par un simple message WhatsApp.` : 'Toutes vos commandes récentes ont été payées.',
            href: stats.abandoned_count ? route('customers.index', { tab: 'abandoned' }) : null, cta: 'Relancer',
        },
        {
            done: stats.active_promos > 0, Icon: Percent,
            title: stats.active_promos ? `${stats.active_promos} produit${stats.active_promos > 1 ? 's' : ''} en promotion` : 'Lancer une promotion',
            text: 'Un prix barré et un compte à rebours s’affichent sur votre vitrine.',
            href: route('products.index'), cta: stats.active_promos ? 'Gérer' : 'Créer',
        },
        {
            done: stats.active_packs > 0, Icon: Link2,
            title: stats.active_packs ? `${stats.active_packs} pack${stats.active_packs > 1 ? 's' : ''} actif${stats.active_packs > 1 ? 's' : ''}` : 'Créer un pack ou un lien de paiement',
            text: stats.active_packs ? `${stats.pack_views} vues · ${stats.pack_sales} ventes depuis vos liens.` : 'Idéal à partager en story ou dans une conversation.',
            href: route('seller.smartlinks.index'), cta: stats.active_packs ? 'Voir' : 'Créer',
        },
        {
            done: stats.campaigns_used > 0, Icon: Megaphone,
            title: 'Envoyer une campagne WhatsApp',
            text: `${stats.campaigns_used} / ${stats.campaigns_quota} campagne${stats.campaigns_quota > 1 ? 's' : ''} utilisée${stats.campaigns_used > 1 ? 's' : ''} ce mois-ci. Annoncez vos nouveautés à vos ${stats.customers} clients.`,
            href: route('customers.index'), cta: 'Préparer',
        },
    ];

    return (
        <AuthenticatedLayout>
            <Head title="Marketing, Biolinko" />
            <div className="space-y-6 pb-12">
                <PageHeader title="Marketing" sub="Vos chiffres des 30 derniers jours et les actions qui font vendre." />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Stat label="Ventes (30 j)" value={fcfa(stats.revenue)} Icon={trend !== null && trend < 0 ? TrendingDown : TrendingUp} delay={0.03}
                        hint={trend === null || trend === undefined ? 'Pas de comparaison disponible' : `${trend >= 0 ? '+' : ''}${trend} % vs 30 jours précédents`} />
                    <Stat label="Commandes payées" value={`${stats.paid_orders ?? 0} / ${stats.orders ?? 0}`} hint="Payées sur passées" Icon={ShoppingBag} delay={0.06} />
                    <Stat label="Taux de paiement" value={`${stats.conversion ?? 0} %`} hint="Commandes réellement payées" Icon={Target} delay={0.09} />
                    <Stat label="Panier moyen" value={fcfa(stats.average_basket)} Icon={Percent} delay={0.12} />
                </div>

                <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
                    <Card delay={0.08}>
                        <CardHeader title="Actions recommandées" sub="Classées par impact sur vos ventes." />
                        <ul className="mt-5 space-y-2.5">{actions.map((a) => <Action key={a.title} {...a} />)}</ul>
                    </Card>

                    <div className="space-y-4">
                        <Card delay={0.1}>
                            <CardHeader title="Partager ma boutique" sub="Le geste qui rapporte le plus : votre lien partout." />
                            <div className="mt-4 flex items-center gap-2 rounded-2xl bg-[#F6F5F1] p-3">
                                <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-[#141412]">{shopLink.replace(/^https?:\/\//, '')}</span>
                                <Button size="sm" onClick={copy}><Copy className="h-4 w-4" /> Copier</Button>
                            </div>
                            <div className="mt-3 grid grid-cols-3 gap-2">
                                <Button size="sm" href={`https://wa.me/?text=${encodeURIComponent(`Découvrez ma boutique : ${shopLink}`)}`} target="_blank" rel="noreferrer"><WhatsappIcon className="h-4 w-4 text-[#16A34A]" /> Statut</Button>
                                <Button size="sm" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shopLink)}`} target="_blank" rel="noreferrer"><FacebookIcon className="h-4 w-4 text-[#1877F2]" /> Facebook</Button>
                                <Button size="sm" onClick={copy}><TiktokIcon className="h-4 w-4" /> Bio</Button>
                            </div>
                        </Card>

                        <Card delay={0.12}>
                            <CardHeader title="Audience" />
                            <dl className="mt-4 grid grid-cols-2 gap-3">
                                {[['Clients', stats.customers], ['Clients fidèles', stats.repeat_customers], ['Produits', stats.products], ['Vues des packs', stats.pack_views]].map(([l, v]) => (
                                    <div key={l} className="rounded-2xl bg-[#F6F5F1] p-4"><dd className="text-[22px] font-medium tabular-nums text-[#141412]">{v ?? 0}</dd><dt className="text-[13px] text-[#8B8A83]">{l}</dt></div>
                                ))}
                            </dl>
                            <Link href={route('customers.index')} className="mt-4 inline-flex items-center gap-1 text-[14px] text-[#5F5E58] hover:text-[#141412]"><Users className="h-4 w-4" /> Voir mes clients</Link>
                        </Card>
                    </div>
                </div>

                <div className="grid gap-4 xl:grid-cols-2">
                    <Card delay={0.12}>
                        <CardHeader title="Produits qui se vendent" sub="30 derniers jours" />
                        {topProducts.length ? (
                            <ol className="mt-4 space-y-3">
                                {topProducts.map((p, i) => (
                                    <li key={p.product_title} className="flex items-center gap-3">
                                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-medium ${i === 0 ? 'bg-[#FFCC00]' : 'bg-[#F6F5F1] text-[#5F5E58]'}`}>{i + 1}</span>
                                        <span className="min-w-0 flex-1 truncate text-[14px] text-[#141412]">{p.product_title}</span>
                                        <span className="text-[13px] text-[#8B8A83]">{p.qty} vendu{p.qty > 1 ? 's' : ''}</span>
                                        <span className="w-28 text-right text-[14px] tabular-nums text-[#141412]">{fcfa(p.revenue)}</span>
                                    </li>
                                ))}
                            </ol>
                        ) : <p className="mt-4 text-[14px] text-[#8B8A83]">Aucune vente sur les 30 derniers jours.</p>}
                    </Card>

                    <Card delay={0.14}>
                        <CardHeader title="Mesure publicitaire" sub="Suivez les ventes générées par vos publicités Facebook, Instagram, TikTok et Google." action={!user.has_marketing && <Badge tone="brand">Pro</Badge>} />
                        {user.has_marketing ? (
                            <form onSubmit={save} className="mt-4 space-y-3">
                                <Field label="Pixel Meta (Facebook / Instagram)" error={errors?.facebook_pixel_id}>
                                    <input value={pixels.facebook_pixel_id} onChange={(e) => setPixels((p) => ({ ...p, facebook_pixel_id: e.target.value }))} placeholder="Ex. 123456789012345" className={fieldClass} />
                                </Field>
                                <Field label="Pixel TikTok" error={errors?.tiktok_pixel_id}>
                                    <input value={pixels.tiktok_pixel_id} onChange={(e) => setPixels((p) => ({ ...p, tiktok_pixel_id: e.target.value }))} placeholder="Ex. C4ABC123DEF" className={fieldClass} />
                                </Field>
                                <Field label="Google Analytics" error={errors?.google_analytics_id}>
                                    <input value={pixels.google_analytics_id} onChange={(e) => setPixels((p) => ({ ...p, google_analytics_id: e.target.value }))} placeholder="Ex. G-XXXXXXXXXX" className={fieldClass} />
                                </Field>
                                <div className="flex justify-end"><Button variant="primary" type="submit" disabled={saving}>Enregistrer</Button></div>
                            </form>
                        ) : (
                            <div className="mt-4"><PlanLock plan="Pro" text="Connectez vos pixels publicitaires à partir du plan Pro." /></div>
                        )}
                    </Card>
                    {seo && <SeoCard store={store} seo={seo} />}
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
