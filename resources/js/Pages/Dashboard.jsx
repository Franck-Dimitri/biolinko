import UpgradeHint from '@/Components/Dashboard/UpgradeHint';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, usePage } from '@inertiajs/react';
import { motion } from 'framer-motion';
import {
    ArrowRight, ArrowUpRight, Check, Eye, FileText, Link2, MessageCircle, Package, PackageCheck, Palette, Plus, Rocket, ShoppingBag, TrendingUp, Wallet,
} from 'lucide-react';
import { EASE_OUT } from '@/Components/UI/Motion';
import { storeUrl } from '@/Components/Storefront/storeUrl';
import { Breakdown, COUNTRY, SOURCE, VisitsChart } from '@/Components/Dashboard/TrafficParts';
import { money } from '@/money';

const fcfa = (n) => money(n);

const reveal = (delay = 0) => ({
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.45, delay, ease: EASE_OUT },
});

const ORDER_STATUS = {
    pending: ['En attente', 'bg-[#FFF3C4] text-[#7A5B00]'],
    paid: ['Payée', 'bg-[#DCFCE7] text-[#15803D]'],
    in_delivery: ['En livraison', 'bg-[#DBEAFE] text-[#1D4ED8]'],
    delivered: ['Livrée', 'bg-[#F2F1EC] text-[#5F5E58]'],
    cancelled: ['Annulée', 'bg-red-50 text-[#B91C1C]'],
};

function Card({ children, className = '', delay = 0 }) {
    return (
        <motion.section {...reveal(delay)} className={`min-w-0 rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-6 ${className}`}>
            {children}
        </motion.section>
    );
}

function CardHeader({ title, sub, href, linkLabel }) {
    return (
        <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
                <h2 className="text-[17px] font-medium text-[#141412]">{title}</h2>
                {sub && <p className="mt-0.5 text-[14px] text-[#8B8A83]">{sub}</p>}
            </div>
            {href && (
                <Link href={href} className="flex shrink-0 items-center gap-1 text-[14px] text-[#5F5E58] hover:text-[#141412]">
                    {linkLabel} <ArrowRight className="h-4 w-4" />
                </Link>
            )}
        </div>
    );
}

function Metric({ label, value, hint, Icon, href, delay }) {
    const body = (
        <motion.div {...reveal(delay)} className="group h-full min-w-0 rounded-2xl border border-black/[0.06] bg-white p-3.5 sm:rounded-3xl sm:p-5 transition-colors hover:border-black/15">
            <div className="flex items-center justify-between gap-2 text-[13px] text-[#5F5E58] sm:text-[14px]">
                {label}
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-8 sm:w-8 sm:rounded-xl bg-[#F6F5F1] text-[#141412]"><Icon className="h-4 w-4" /></span>
            </div>
            <p className="mt-1.5 text-[18px] font-medium sm:mt-4 sm:text-[26px] tracking-[-0.02em] tabular-nums text-[#141412]">{value}</p>
            {hint && <p className="mt-1 text-[12px] leading-snug text-[#8B8A83] sm:text-[13px]">{hint}</p>}
        </motion.div>
    );
    return href ? <Link href={href} className="block">{body}</Link> : body;
}

function SalesChart({ days }) {
    const max = Math.max(...days.map((d) => d.revenue), 1);
    const total = days.reduce((a, d) => a + d.revenue, 0);
    return (
        <div>
            <p className="text-[26px] font-medium tracking-[-0.02em] tabular-nums text-[#141412]">{fcfa(total)}</p>
            <div className="mt-6 flex h-44 items-end gap-1.5">
                {days.map((d, i) => {
                    const h = d.revenue > 0 ? Math.max(6, (d.revenue / max) * 100) : 3;
                    return (
                        <div key={i} className="group relative flex h-full flex-1 flex-col justify-end">
                            <span className="pointer-events-none absolute -top-9 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#141412] px-2 py-1 text-[11px] text-white opacity-0 transition-opacity group-hover:opacity-100">
                                {d.date} · {fcfa(d.revenue)}
                            </span>
                            <motion.span initial={{ height: 0 }} animate={{ height: `${h}%` }} transition={{ duration: 0.7, delay: i * 0.03, ease: EASE_OUT }}
                                className={`w-full rounded-md ${d.revenue > 0 ? 'bg-[#FFCC00] group-hover:bg-[#E6B800]' : 'bg-[#F2F1EC]'}`} />
                        </div>
                    );
                })}
            </div>
            <div className="mt-2 flex justify-between text-[12px] text-[#8B8A83]">
                <span>{days[0]?.date}</span><span>{days[days.length - 1]?.date}</span>
            </div>
        </div>
    );
}

function Onboarding({ store, checklist, percent, productsCount }) {
    const steps = [
        ['Compte créé', checklist?.store_created, null, Check],
        ['Logo et couleurs', checklist?.appearance_configured, route('appearance.index'), Palette],
        [`Premier produit${productsCount ? ` (${productsCount})` : ''}`, checklist?.first_product, route('products.index'), Package],
        ['Publier la boutique', store?.is_published, null, Rocket],
    ];
    return (
        <Card className="overflow-hidden">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                <div>
                    <p className="text-[14px] text-[#8B8A83]">Mise en route · {percent} %</p>
                    <h2 className="mt-1 text-[22px] font-medium tracking-[-0.02em] text-[#141412]">Encore quelques étapes avant votre première vente</h2>
                </div>
                <Link href={route('store.togglePublish')} method="post" as="button"
                    className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#141412] px-5 text-[14px] font-medium text-white hover:bg-[#2B2A26]">
                    <Rocket className="h-4 w-4" /> Publier ma boutique
                </Link>
            </div>
            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-[#F2F1EC]">
                <motion.div className="h-full rounded-full bg-[#FFCC00]" initial={{ width: 0 }} animate={{ width: `${percent}%` }} transition={{ duration: 0.9, ease: EASE_OUT }} />
            </div>
            <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {steps.map(([label, done, href, Icon]) => {
                    const inner = (
                        <span className={`flex items-center gap-3 rounded-2xl border p-3.5 text-[14px] ${done ? 'border-transparent bg-[#F0FDF4] text-[#15803D]' : 'border-black/[0.08] text-[#141412] hover:border-black/20'}`}>
                            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${done ? 'bg-[#16A34A] text-white' : 'bg-[#F6F5F1]'}`}>
                                {done ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                            </span>
                            {label}
                        </span>
                    );
                    return href && !done ? <Link key={label} href={href}>{inner}</Link> : <div key={label}>{inner}</div>;
                })}
            </div>
        </Card>
    );
}

export default function Dashboard({ toConfirmCount = 0, traffic = null, templateInvite = null, pilot = null, upgradeHint = null, totalNet = 0, store, wallet, productsCount, ordersCount, totalRevenue, recentOrders = [], setupChecklist, completionPercentage, analytics }) {
    const user = usePage().props.auth.user;
    const products = usePage().props.products || [];
    const dailySales = analytics?.dailySales || [];
    const topProducts = analytics?.topProducts || [];
    const ready = store?.is_published || completionPercentage >= 100;
    const hour = new Date().getHours();
    const hello = hour < 18 ? 'Bonjour' : 'Bonsoir';

    return (
        <AuthenticatedLayout>
            <Head title="Tableau de bord, Biolinko" />

            <div className="space-y-6 pb-12">
                {/* En-tête */}
                <motion.div {...reveal()} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                        <p className="flex items-center gap-2 text-[14px] text-[#8B8A83]">
                            <span className={`h-2 w-2 rounded-full ${store?.is_published ? 'bg-[#16A34A]' : 'bg-[#F59E0B]'}`} />
                            {store?.is_published ? 'Boutique en ligne' : 'Boutique non publiée'}
                        </p>
                        <h1 className="mt-1 text-[30px] font-medium tracking-[-0.03em] text-[#141412]">{hello}, {(user?.name || '').split(' ')[0]}</h1>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:flex">
                        <Link href={route('products.index')} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#141412] px-3 sm:h-10 sm:px-4 text-[14px] font-medium text-white hover:bg-[#2B2A26]">
                            <Plus className="h-4 w-4 shrink-0" /> <span className="sm:hidden">Produit</span><span className="hidden sm:inline">Ajouter un produit</span>
                        </Link>
                        {store && (
                            <a href={storeUrl(store.slug)} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-black/10 bg-white px-3 text-[14px] font-medium text-[#141412] hover:border-black/30 sm:h-10 sm:px-4">
                                <Eye className="h-4 w-4 shrink-0" /> Ma boutique
                            </a>
                        )}
                    </div>
                </motion.div>

                {/* Un client attend : avant toute autre information */}
                {toConfirmCount > 0 && (
                    <Link href={route('orders.index', { status: 'to_confirm' })} className="flex items-center justify-between gap-3 rounded-2xl bg-[#FFCC00] p-4 text-[#141412] hover:bg-[#F5C400] sm:rounded-3xl sm:p-5">
                        <span className="min-w-0"><span className="block text-[15px] font-medium">{toConfirmCount} demande{toConfirmCount > 1 ? 's' : ''} à confirmer</span><span className="block text-[13.5px]">Un client attend votre réponse pour payer.</span></span>
                        <ArrowRight className="h-5 w-5 shrink-0" />
                    </Link>
                )}

                {/* Boutique encore sur l'apparence d'origine : invitation à essayer les templates de son activité */}
                {templateInvite && (
                    <div className="flex flex-col gap-3 rounded-2xl border border-black/[0.08] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                            <p className="text-[15px] font-medium text-[#141412]">Nouveau : {templateInvite.count} templates pensés pour « {templateInvite.activity} »</p>
                            <p className="text-[14px] text-[#5F5E58]">Aperçu en direct, sans rien changer pour vos clients.</p>
                        </div>
                        <Link href={route('appearance.index', { onglet: 'templates' })} className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-[#141412] px-4 text-[14px] font-medium text-white">Essayer les templates</Link>
                    </div>
                )}

                {pilot && (
                    <div className="flex flex-col gap-3 rounded-2xl border border-[#FFCC00]/60 bg-[#FFFBEA] p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                            <p className="text-[15px] font-medium text-[#141412]">Programme pilote : formule Growth offerte jusqu’au {new Date(pilot.ends_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</p>
                            <p className="text-[14px] text-[#5F5E58]">
                                {pilot.target
                                    ? `${pilot.paid} / ${pilot.target} commandes payées dans Biolinko : à ${pilot.target}, un mois de plus vous est offert (${pilot.months_earned} / ${pilot.months_max} mois).`
                                    : `Vous avez obtenu les ${pilot.months_max} mois offerts. Merci de faire partie du pilote !`}
                            </p>
                        </div>
                        {pilot.target && (
                            <div className="h-2 w-full shrink-0 overflow-hidden rounded-full bg-white sm:w-40" role="progressbar" aria-valuenow={pilot.paid} aria-valuemax={pilot.target}>
                                <div className="h-full rounded-full bg-[#141412]" style={{ width: `${Math.min(100, Math.round(((pilot.paid - (pilot.months_earned - 1) * pilot.step) / pilot.step) * 100))}%` }} />
                            </div>
                        )}
                    </div>
                )}
                <UpgradeHint hint={upgradeHint} />

                {!ready && store && <Onboarding store={store} checklist={setupChecklist} percent={completionPercentage} productsCount={productsCount} />}

                {analytics?.pendingFollowupsCount > 0 && (
                    <motion.div {...reveal(0.05)} className="flex items-center justify-between gap-3 rounded-2xl border border-[#FFCC00]/50 bg-[#FFF8D6] p-4 sm:rounded-3xl sm:p-5">
                        <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FFCC00]"><MessageCircle className="h-5 w-5" /></span>
                            <div>
                                <p className="text-[15px] font-medium text-[#141412]">
                                    {analytics.pendingFollowupsCount} commande{analytics.pendingFollowupsCount > 1 ? 's' : ''} en attente de paiement
                                </p>
                                <p className="hidden text-[14px] text-[#5F5E58] sm:block">Relancez vos clients sur WhatsApp pour finaliser ces ventes.</p>
                            </div>
                        </div>
                        <Link href={route('orders.index')} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-[#141412] px-4 text-[14px] font-medium text-white hover:bg-[#2B2A26]">
                            <span className="hidden sm:inline">Voir les commandes</span><span className="sm:hidden">Voir</span> <ArrowRight className="h-4 w-4" />
                        </Link>
                    </motion.div>
                )}

                {/* Indicateurs */}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
                     <Metric label="Chiffre d’affaires" value={fcfa(totalRevenue)} hint={totalRevenue > totalNet ? `${fcfa(totalNet)} après commission` : 'Total des ventes payées'} Icon={TrendingUp} delay={0.04} />
                    <Metric label="Solde disponible" value={fcfa(wallet?.balance_available)} hint={Number(wallet?.balance_held) > 0 ? `+ ${fcfa(wallet.balance_held)} en attente` : 'Retirable vers Mobile Money'} Icon={Wallet} href={route('seller.wallet.index')} delay={0.08} />
                    <Metric label="Commandes" value={(ordersCount || 0).toLocaleString('fr-FR')} hint={analytics?.pendingFollowupsCount ? `${analytics.pendingFollowupsCount} en attente` : 'Toutes périodes'} Icon={PackageCheck} href={route('orders.index')} delay={0.12} />
                    <Metric label="Produits" value={(productsCount || 0).toLocaleString('fr-FR')} hint="Dans votre catalogue" Icon={ShoppingBag} href={route('products.index')} delay={0.16} />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card className="lg:col-span-2" delay={0.1}>
                        <CardHeader title="Ventes des 14 derniers jours" sub="Revenus encaissés par jour" />
                        <div className="mt-5"><SalesChart days={dailySales} /></div>
                    </Card>

                    <Card delay={0.14} className="flex flex-col">
                        <CardHeader title="Liens de paiement" sub="Ventes depuis vos liens partagés" href={route('seller.smartlinks.index')} linkLabel="Gérer" />
                        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                            {[['Vues', analytics?.totalViews || 0], ['Ventes', analytics?.totalSmartSales || 0], ['Conversion', `${analytics?.conversionRate || 0} %`]].map(([l, v]) => (
                                <div key={l} className="rounded-2xl bg-[#F6F5F1] p-3">
                                    <p className="text-[20px] font-medium tabular-nums text-[#141412]">{v}</p>
                                    <p className="text-[12px] text-[#8B8A83]">{l}</p>
                                </div>
                            ))}
                        </div>
                        <div className="mt-auto pt-5">
                            <Link href={route('seller.smartlinks.index')} className="flex h-11 items-center justify-center gap-2 rounded-full border border-black/10 text-[14px] font-medium text-[#141412] hover:border-black/30">
                                <Link2 className="h-4 w-4" /> Créer un lien de paiement
                            </Link>
                        </div>
                    </Card>
                </div>

                {traffic && (
                    <div className="grid gap-4 lg:grid-cols-3">
                        <Card className="lg:col-span-2" delay={0.1}>
                            <CardHeader title="Visites de votre boutique" sub={`${traffic.visitors.toLocaleString('fr-FR')} visiteurs · ${traffic.views.toLocaleString('fr-FR')} pages vues sur 30 jours${traffic.conversion !== null ? ` · ${String(traffic.conversion).replace('.', ',')} % ont acheté` : ''}`} />
                            <div className="mt-5"><VisitsChart series={traffic.series} /></div>
                        </Card>
                        <Card delay={0.14}>
                            <CardHeader title="D’où viennent vos visiteurs" sub="Sources et pays, 30 jours" />
                            <div className="mt-5 space-y-6">
                                <Breakdown rows={traffic.sources.slice(0, 4)} labels={SOURCE} empty="Partagez votre lien sur WhatsApp pour voir vos premières visites." />
                                {traffic.countries.length > 0 && <Breakdown rows={traffic.countries.slice(0, 3)} labels={COUNTRY} flag />}
                            </div>
                        </Card>
                    </div>
                )}

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card className="lg:col-span-2" delay={0.12}>
                        <CardHeader title="Dernières commandes" href={route('orders.index')} linkLabel="Tout voir" />
                        {recentOrders.length ? (
                            <ul className="mt-4 divide-y divide-black/[0.06]">
                                {recentOrders.map((o) => {
                                    const [label, cls] = ORDER_STATUS[o.status] || ORDER_STATUS.pending;
                                    return (
                                        <li key={o.id} className="flex items-center gap-3 py-3">
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F6F5F1] text-[13px] font-medium text-[#141412]">{(o.customer_name || '?').charAt(0).toUpperCase()}</span>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-[14px] text-[#141412]">{o.customer_name}</p>
                                                <p className="truncate text-[13px] text-[#8B8A83]">
                                                    {(o.items || []).map((it) => it.product_title).filter(Boolean).join(', ') || o.tracking_code}
                                                </p>
                                            </div>
                                            <span className={`hidden shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-medium sm:inline ${cls}`}>{label}</span>
                                            <span className="shrink-0 text-right text-[14px] tabular-nums text-[#141412] sm:w-28">
                                                {fcfa(o.total_client)}
                                                <span className={`ml-auto mt-0.5 block w-fit rounded-full px-2 text-[11px] font-medium sm:hidden ${cls}`}>{label}</span>
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : (
                            <div className="mt-4 rounded-2xl bg-[#F6F5F1] p-8 text-center text-[14px] text-[#5F5E58]">
                                Aucune commande pour l’instant. Partagez le lien de votre boutique pour recevoir vos premières ventes.
                            </div>
                        )}
                    </Card>

                    <Card delay={0.16}>
                        <CardHeader title="Meilleures ventes" href={route('products.index')} linkLabel="Catalogue" />
                        {topProducts.length ? (
                            <ul className="mt-4 space-y-3">
                                {topProducts.map((p, i) => (
                                    <li key={i} className="flex items-center gap-3">
                                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F6F5F1] text-[12px] font-medium text-[#5F5E58]">{i + 1}</span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-[14px] text-[#141412]">{p.product_title}</span>
                                            <span className="text-[12px] text-[#8B8A83]">{p.total_qty} vendu{p.total_qty > 1 ? 's' : ''}</span>
                                        </span>
                                        <span className="shrink-0 text-[13px] tabular-nums text-[#141412]">{fcfa(p.total_revenue)}</span>
                                    </li>
                                ))}
                            </ul>
                        ) : products.length ? (
                            <ul className="mt-4 space-y-3">
                                {products.slice(0, 4).map((p) => (
                                    <li key={p.id} className="flex items-center gap-3">
                                        <span className="h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-[#F6F5F1]">
                                            {p.image_url ? <img src={p.image_url} alt="" className="h-full w-full object-cover" /> : <ShoppingBag className="m-2.5 h-5 w-5 text-[#8B8A83]" />}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-[14px] text-[#141412]">{p.title}</span>
                                            <span className={`text-[12px] ${p.example_of ? 'text-[#B45309]' : 'text-[#8B8A83]'}`}>{p.example_of ? 'Exemple · en brouillon' : !p.is_active ? 'Masqué' : p.fulfillment === 'made_to_order' ? 'Sur commande' : p.fulfillment === 'to_confirm' ? 'À confirmer' : `Stock : ${p.stock}`}</span>
                                        </span>
                                        <span className="shrink-0 text-[13px] tabular-nums text-[#141412]">{fcfa(p.promo_active ? p.promo_price : p.price_vendor)}</span>
                                    </li>
                                ))}
                                <li className="pt-1 text-[13px] text-[#8B8A83]">Le classement apparaîtra après vos premières ventes.</li>
                            </ul>
                        ) : (
                            <div className="mt-4 rounded-2xl bg-[#F6F5F1] p-6 text-center text-[14px] text-[#5F5E58]">Aucun produit pour l’instant.</div>
                        )}
                    </Card>
                </div>

                {/* Raccourcis */}
                <motion.div {...reveal(0.2)} className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
                    {[
                        [FileText, 'Facture', route('seller.invoices.index')],
                        [Wallet, 'Retrait', route('seller.wallet.index')],
                        [Palette, 'Apparence', route('appearance.index')],
                        [ArrowUpRight, 'Abonnement', route('seller.subscriptions.index')],
                    ].map(([Icon, label, href]) => (
                        <Link key={label} href={href} className="group flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-white p-3 text-[14px] text-[#141412] hover:border-black/20 sm:p-4">
                            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F5F1]"><Icon className="h-4 w-4" /></span>
                            {label}
                            <ArrowRight className="ml-auto hidden h-4 w-4 text-[#8B8A83] sm:block transition-transform group-hover:translate-x-0.5" />
                        </Link>
                    ))}
                </motion.div>
            </div>
        </AuthenticatedLayout>
    );
}
