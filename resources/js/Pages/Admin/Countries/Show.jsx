import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, router } from '@inertiajs/react';
import { motion } from 'framer-motion';
import { Banknote, ShoppingBag, Store, TrendingUp, Users } from 'lucide-react';
import { Badge, Card, CardHeader, Empty, OrderStatus, PageHeader, Stat, Table, dateTime, reveal, shortDate } from '@/Components/Dashboard/UI';
import Flag from '@/Components/Flag';
import Sparkline from '@/Components/Dashboard/Sparkline';
import { money } from '@/money';

const CURRENCY_NAMES = { XAF: 'franc CFA (CEMAC)', XOF: 'franc CFA (UEMOA)', CDF: 'franc congolais', RWF: 'franc rwandais', SLE: 'leone', UGX: 'shilling ougandais', ZMW: 'kwacha', GHS: 'cedi' };
const REVENUE_LINES = [
    ['commissions', 'Commissions sur les ventes'],
    ['client_fees', 'Frais de service clients'],
    ['withdrawal_fees', 'Frais de retrait'],
    ['subscriptions', 'Abonnements'],
];
const WITHDRAWAL_STATUS = { pending: ['À traiter', 'warning'], processing: ['Virement en cours', 'info'], completed: ['Payé', 'success'], rejected: ['Rejeté, remboursé', 'danger'] };
const OPERATORS = { MTN: 'MTN MoMo', ORANGE: 'Orange Money', MOOV: 'Moov Money', AIRTEL: 'Airtel Money', FREE: 'Free Money', MPESA: 'M-Pesa', VODACOM: 'M-Pesa', TELECEL: 'Telecel Cash', AIRTELTIGO: 'AirtelTigo Money' };

export default function Show({ country: c = {}, chart = [], sales = [], withdrawals = [], stores = [] }) {
    const m = (n) => money(n, c.currency);
    const b = c.balances || {};
    const pending = c.withdrawals_pending || {};

    return (
        <AuthenticatedLayout>
            <Head title={`${c.name}, Administration Biolinko`} />
            <div className="space-y-6 pb-12">
                <PageHeader
                    onBack={() => router.visit(route('admin.dashboard'))} backLabel="Vue d’ensemble"
                    title={<span className="flex items-center gap-3"><Flag code={c.code} className="h-9 w-9" /> {c.name}</span>}
                    sub={`Tous les montants en ${c.currency}${CURRENCY_NAMES[c.currency] ? ` (${CURRENCY_NAMES[c.currency]})` : ''}.`}
                />

                <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
                    <motion.section {...reveal()} className="relative overflow-hidden rounded-3xl bg-[#141412] p-7 text-white">
                        <div aria-hidden className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#FFCC00]/20 blur-3xl" />
                        <p className="relative text-[14px] text-white/60">Solde Biolinko · depuis le lancement</p>
                        <p className="relative mt-2 text-[40px] font-medium tracking-[-0.03em] tabular-nums">{m(c.revenue_total)}</p>
                        <dl className="relative mt-5 space-y-2 border-t border-white/10 pt-4 text-[14px]">
                            {REVENUE_LINES.map(([k, label]) => (
                                <div key={k} className="flex justify-between gap-3 text-white/70"><dt>{label}</dt><dd className="tabular-nums text-white">{m(c.revenue?.[k])}</dd></div>
                            ))}
                        </dl>
                    </motion.section>

                    <div className="grid grid-cols-2 gap-3 sm:gap-4">
                        <Stat label="Ventes depuis le lancement" value={m(c.gmv)} hint={`${c.orders ?? 0} commande${c.orders > 1 ? 's' : ''} payée${c.orders > 1 ? 's' : ''}`} Icon={TrendingUp} delay={0.03} />
                        <Stat label="Ventes 30 jours" value={m(c.gmv_30)} hint={`${c.orders_30 ?? 0} commande${c.orders_30 > 1 ? 's' : ''}`} Icon={ShoppingBag} delay={0.05} />
                        <Stat label="Boutiques" value={c.stores ?? 0} hint={`${c.stores_published ?? 0} en ligne`} Icon={Store} delay={0.07} />
                        <Stat label="Retraits à traiter" value={pending.count ?? 0} hint={pending.count ? m(pending.amount) : 'Rien en attente'} Icon={Banknote} delay={0.09} />
                    </div>
                </div>

                <Card delay={0.1}>
                    <CardHeader title="Ventes des 30 derniers jours" sub={`${m(c.gmv_30)} au total`} />
                    <Sparkline points={chart} color="#C99A00" className="mt-5 h-40 w-full" title="Ventes par jour" />
                    <div className="mt-2 flex justify-between text-[12px] text-[#8B8A83]"><span>{shortDate(chart[0]?.date)}</span><span>Aujourd’hui</span></div>
                </Card>

                <Card delay={0.12}>
                    <CardHeader title="Argent des vendeurs" sub="Ce que Biolinko garde pour les vendeurs du pays, et ce qui leur a déjà été versé." />
                    <dl className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
                        {[['Disponible au retrait', b.available], ['En attente de livraison', b.pending], ['Bloqué (signalements)', b.held], ['Déjà versé', c.paid_out]].map(([label, v]) => (
                            <div key={label} className="rounded-2xl bg-[#FBFAF6] p-4">
                                <dt className="text-[13px] text-[#8B8A83]">{label}</dt>
                                <dd className="mt-1 text-[20px] font-medium tabular-nums text-[#141412]">{m(v)}</dd>
                            </div>
                        ))}
                    </dl>
                </Card>

                <Card delay={0.14} padded={false}>
                    <div className="p-5 pb-0"><CardHeader title="Dernières ventes" action={<Link href={route('admin.transactions.index')} className="text-[13px] text-[#5F5E58] hover:text-[#141412]">Toutes les transactions</Link>} /></div>
                    {sales.length ? (
                        <div className="mt-3">
                            <Table head={[['Commande'], ['Boutique'], ['Client'], ['Statut'], ['Montant', 'text-right'], ['Pour Biolinko', 'text-right']]}>
                                {sales.map((o) => (
                                    <tr key={o.id}>
                                        <td className="px-4 py-3"><span className="block font-medium text-[#141412]">{o.tracking_code}</span><span className="text-[12px] text-[#8B8A83]">{dateTime(o.paid_at)}</span></td>
                                        <td className="px-4 py-3"><span className="block max-w-[180px] truncate">{o.store?.name}</span></td>
                                        <td className="px-4 py-3"><span className="block max-w-[160px] truncate text-[#5F5E58]">{o.customer_name}</span></td>
                                        <td className="px-4 py-3"><OrderStatus status={o.status} /></td>
                                        <td className="px-4 py-3 text-right tabular-nums">{m(o.total_client)}</td>
                                        <td className="px-4 py-3 text-right tabular-nums text-[#5F5E58]">{m(Number(o.saas_margin || 0) + Number(o.commission_amount || 0))}</td>
                                    </tr>
                                ))}
                            </Table>
                        </div>
                    ) : <div className="p-5"><Empty Icon={ShoppingBag} title="Aucune vente" text="Les ventes payées du pays apparaîtront ici." /></div>}
                </Card>

                <div className="grid gap-4 xl:grid-cols-2">
                    <Card delay={0.16} padded={false}>
                        <div className="p-5 pb-0"><CardHeader title="Retraits" action={<Link href={route('admin.withdrawals.index')} className="text-[13px] text-[#5F5E58] hover:text-[#141412]">Tout voir</Link>} /></div>
                        {withdrawals.length ? (
                            <ul className="mt-3 divide-y divide-black/[0.05]">
                                {withdrawals.map((w) => {
                                    const [label, tone] = WITHDRAWAL_STATUS[w.status] || WITHDRAWAL_STATUS.pending;
                                    return (
                                        <li key={w.id} className="flex items-center gap-3 px-5 py-3 text-[14px]">
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-[#141412]">{w.wallet?.store?.name || 'Boutique'}</span>
                                                <span className="block text-[12px] text-[#8B8A83]">{OPERATORS[w.operator] || w.operator} · {dateTime(w.created_at)}</span>
                                            </span>
                                            <Badge tone={tone}>{label}</Badge>
                                            <span className="w-28 shrink-0 text-right tabular-nums text-[#141412]">{m(w.amount)}</span>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : <div className="p-5"><Empty Icon={Banknote} title="Aucun retrait" text="Les retraits des vendeurs du pays apparaîtront ici." /></div>}
                    </Card>

                    <Card delay={0.18} padded={false}>
                        <div className="p-5 pb-0"><CardHeader title="Boutiques" sub="Classées par ventes" action={<Link href={route('admin.stores.index')} className="text-[13px] text-[#5F5E58] hover:text-[#141412]">Toutes les boutiques</Link>} /></div>
                        {stores.length ? (
                            <ul className="mt-3 divide-y divide-black/[0.05]">
                                {stores.map((s) => (
                                    <li key={s.id}>
                                        <Link href={s.user ? route('admin.users.show', s.user.id) : route('admin.stores.index')} className="flex items-center gap-3 px-5 py-3 text-[14px] hover:bg-black/[0.02]">
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#F6F5F1]">
                                                {s.logo_url ? <img src={s.logo_url} alt="" className="h-full w-full object-cover" /> : <Store className="h-4 w-4 text-[#8B8A83]" />}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-[#141412]">{s.name || 'Sans nom'}</span>
                                                <span className="block truncate text-[12px] text-[#8B8A83]">{[s.city_location, `${s.orders_paid || 0} vente${s.orders_paid > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}</span>
                                            </span>
                                            {!s.is_published && <Badge tone="neutral">Brouillon</Badge>}
                                            <span className="shrink-0 tabular-nums text-[#141412]">{m(s.sales)}</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        ) : <div className="p-5"><Empty Icon={Users} title="Aucune boutique" text="Les boutiques créées dans ce pays apparaîtront ici." /></div>}
                    </Card>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
