import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Check, Clock, Hourglass, Landmark, ShieldCheck, ShoppingBag, TrendingUp, Truck, Wallet } from 'lucide-react';
import { OperatorLogo } from '@/Components/Landing/Illustrations';
import {
    Badge, Button, Card, CardHeader, SubPage, Empty, Field, PageHeader, Stat, Tabs, dateTime, fcfa, fieldClass, reveal, shortDate } from '@/Components/Dashboard/UI';
import { EASE_OUT } from '@/Components/UI/Motion';
import PasswordField from '@/Components/UI/PasswordField';
import { currencySymbol } from '@/money';

const STATUS = { completed: ['Effectué', 'success'], held: ['En attente', 'neutral'], pending: ['En cours', 'warning'], processing: ['Virement en cours', 'info'], rejected: ['Rejeté', 'danger'] };

const OPERATORS = [['MTN', 'MTN MoMo'], ['ORANGE', 'Orange Money']];
const opLabel = (op) => (OPERATORS.find(([id]) => id === op) || [op, op])[1];

function WithdrawDialog({ open, onClose, available, min, feePercent = 0, account, onEditAccount }) {
    const { errors } = usePage().props;
    const [amount, setAmount] = useState('');
    const [busy, setBusy] = useState(false);
    const value = Number(amount) || 0;
    const invalid = value < min || value > available;
    const fee = Math.ceil(value * feePercent / 100);

    const submit = (e) => {
        e.preventDefault();
        setBusy(true);
        router.post(route('wallet.withdraw'), { amount: value }, {
            preserveScroll: true,
            onSuccess: () => { setAmount(''); onClose(); },
            onFinish: () => setBusy(false),
        });
    };

    return (
        <SubPage open={open} onClose={onClose} title="Retirer vers Mobile Money" sub={`Disponible : ${fcfa(available)}`}>
            <form onSubmit={submit} className="space-y-5">
                <Field label="Montant" hint={`Minimum ${fcfa(min)}.`} error={errors?.amount}>
                    <div className="relative">
                        <input type="number" inputMode="numeric" min={min} max={available} required value={amount} onChange={(e) => setAmount(e.target.value)}
                            placeholder="0" className={`${fieldClass} h-14 pr-20 text-[22px] tabular-nums`} />
                        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[14px] text-[#8B8A83]">{currencySymbol()}</span>
                    </div>
                    <div className="mt-2 flex gap-1.5">
                        {[0.25, 0.5, 1].map((r) => (
                            <button key={r} type="button" onClick={() => setAmount(String(Math.floor(available * r)))} disabled={available * r < min}
                                className="rounded-full border border-black/10 px-3 py-1 text-[13px] text-[#5F5E58] hover:border-black/30 disabled:opacity-40">
                                {r === 1 ? 'Tout' : `${r * 100} %`}
                            </button>
                        ))}
                    </div>
                </Field>

                <Field label="Vers votre numéro de retrait">
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-black/[0.08] p-3">
                        <span className="flex min-w-0 items-center gap-3">
                            <OperatorLogo op={account?.operator} className="h-9 w-9" />
                            <span className="min-w-0">
                                <span className="block text-[15px] tabular-nums text-[#141412]">+{account?.phone}</span>
                                <span className="block truncate text-[13px] text-[#8B8A83]">{opLabel(account?.operator)} · {account?.name}</span>
                            </span>
                        </span>
                        <Button size="sm" variant="ghost" onClick={onEditAccount}>Modifier</Button>
                    </div>
                </Field>

                <div className="rounded-2xl bg-[#F6F5F1] p-4 text-[14px] text-[#5F5E58]">
                    <div className="flex justify-between"><span>Montant retiré</span><span className="tabular-nums">{fcfa(value)}</span></div>
                    {fee > 0
                        ? <div className="mt-1 flex justify-between"><span>Frais de retrait ({String(feePercent).replace('.', ',')} %)</span><span className="tabular-nums">−{fcfa(fee)}</span></div>
                        : <div className="mt-1 flex justify-between"><span>Frais de retrait</span><span className="font-medium text-[#15803D]">Gratuit</span></div>}
                    <div className="mt-2 flex justify-between border-t border-black/[0.08] pt-2 text-[#141412]"><span>Vous recevez</span><strong className="font-medium tabular-nums">{fcfa(Math.max(0, value - fee))}</strong></div>
                </div>

                <div className="flex justify-end gap-2">
                    <Button onClick={onClose}>Annuler</Button>
                    <Button variant="primary" type="submit" disabled={busy || invalid}><ArrowUpRight className="h-4 w-4" /> Demander le retrait</Button>
                </div>
            </form>
        </SubPage>
    );
}

/** Numéro de retrait : le premier est immédiat, un changement prend effet après un délai. */
function PayoutDialog({ open, onClose, account, delayHours, defaultPhone, defaultName }) {
    const { errors } = usePage().props;
    const [data, setData] = useState({ operator: account?.operator || 'MTN', phone: account?.phone ? `+${account.phone}` : (defaultPhone || ''), name: account?.name || defaultName || '', password: '' });
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => setData((d) => ({ ...d, [k]: e.target.value }));
    const first = !account?.phone;

    const submit = (e) => {
        e.preventDefault();
        setBusy(true);
        router.post(route('wallet.payout.save'), data, {
            preserveScroll: true,
            onSuccess: () => { setData((d) => ({ ...d, password: '' })); onClose(); },
            onFinish: () => setBusy(false),
        });
    };

    return (
        <SubPage open={open} onClose={onClose} title={first ? 'Votre numéro de retrait' : 'Changer de numéro de retrait'}
            sub="Vos retraits partent uniquement vers ce numéro. Il doit être à votre nom.">
            <form onSubmit={submit} className="space-y-5">
                {!first && (
                    <div className="flex gap-3 rounded-2xl border border-[#F59E0B]/50 bg-[#FFFBEB] p-4 text-[14px] text-[#141412]">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" />
                        <p>Pour votre sécurité, un nouveau numéro ne prend effet qu’après <strong className="font-medium">{delayHours} h</strong>. Vous recevez un e-mail et pouvez annuler le changement entre-temps.</p>
                    </div>
                )}
                <Field label="Opérateur">
                    <div className="grid grid-cols-2 gap-2">
                        {OPERATORS.map(([id, label]) => (
                            <button key={id} type="button" aria-pressed={data.operator === id} onClick={() => setData((d) => ({ ...d, operator: id }))}
                                className={`flex items-center gap-2.5 rounded-2xl border-2 p-3 text-left text-[14px] font-medium transition-colors ${data.operator === id ? 'border-[#141412] bg-[#FFFBEA]' : 'border-black/[0.08] hover:border-black/20'}`}>
                                <OperatorLogo op={id} className="h-8 w-8" /> {label}
                            </button>
                        ))}
                    </div>
                </Field>
                <Field label="Numéro" error={errors?.phone}>
                    <input type="tel" required value={data.phone} onChange={set('phone')} placeholder="6XX XX XX XX" className={fieldClass} />
                </Field>
                <Field label="Nom du titulaire du compte" hint="Tel qu’enregistré chez l’opérateur. Il doit correspondre à votre pièce d’identité." error={errors?.name}>
                    <input required value={data.name} onChange={set('name')} className={fieldClass} />
                </Field>
                <Field label="Mot de passe" hint="Pour confirmer que c’est bien vous." error={errors?.password}>
                    <PasswordField required autoComplete="current-password" value={data.password} onChange={set('password')} className={fieldClass} />
                </Field>
                <div className="flex justify-end gap-2">
                    <Button onClick={onClose}>Annuler</Button>
                    <Button variant="primary" type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Button>
                </div>
            </form>
        </SubPage>
    );
}

/** Conditions du premier retrait : identité vérifiée et numéro de retrait enregistré. */
function WithdrawalSetup({ verification, account, onPayout }) {
    const verified = verification?.status === 'approved';
    const steps = [
        {
            done: verified,
            title: 'Votre identité',
            text: verification?.status === 'pending' ? 'Documents reçus : vérification sous 24 à 48 h.'
                : verification?.status === 'rejected' ? `Documents refusés : ${verification.rejection_reason}`
                    : 'Pièce d’identité et selfie',
            action: !verified && verification?.status !== 'pending' && <Button size="sm" variant="primary" href={route('seller.verification.index')}>{verification?.status === 'rejected' ? 'Renvoyer' : 'Commencer'}</Button>,
        },
        {
            done: !!account?.phone,
            title: 'Numéro de retrait',
            text: account?.phone ? `+${account.phone} · ${opLabel(account.operator)}` : 'Mobile Money à votre nom',
            action: !account?.phone && <Button size="sm" onClick={onPayout}>Ajouter</Button>,
        },
    ];
    if (steps.every((x) => x.done)) return null;
    return (
        <Card>
            <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFCC00]"><ShieldCheck className="h-5 w-5 text-[#141412]" /></span>
                <div className="min-w-0">
                    <h2 className="text-[17px] font-medium text-[#141412]">Avant votre premier retrait</h2>
                    <p className="mt-1 text-[14px] text-[#5F5E58]">Deux étapes, une seule fois.</p>
                </div>
            </div>
            <ol className="mt-4 space-y-2">
                {steps.map((x, i) => (
                    <li key={x.title} className={`flex items-center justify-between gap-3 rounded-2xl p-3 ${x.done ? 'bg-[#F0FDF4]' : 'bg-[#F6F5F1]'}`}>
                        <span className="flex min-w-0 items-center gap-3">
                            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-medium ${x.done ? 'bg-[#16A34A] text-white' : 'bg-[#141412] text-white'}`}>
                                {x.done ? <Check className="h-4 w-4" /> : i + 1}
                            </span>
                            <span className="min-w-0">
                                <span className={`block text-[15px] font-medium ${x.done ? 'text-[#15803D]' : 'text-[#141412]'}`}>{x.title}</span>
                                <span className="block text-[13px] text-[#5F5E58] [overflow-wrap:anywhere]">{x.text}</span>
                            </span>
                        </span>
                        {x.action}
                    </li>
                ))}
            </ol>
        </Card>
    );
}

export default function Index({ ledger = [], monthly = [], pendingWithdrawals = [], heldSales = [], protection, verification, payoutAccount, payoutDelayHours = 48, metrics, defaultPhone }) {
    const { auth } = usePage().props;
    const [open, setOpen] = useState(false);
    const [payoutOpen, setPayoutOpen] = useState(false);
    const ready = verification?.status === 'approved' && !!payoutAccount?.phone;
    const pending = payoutAccount?.pending;
    const [filter, setFilter] = useState('all');
    const [allHeld, setAllHeld] = useState(false);
    const [allRows, setAllRows] = useState(false);
    const available = metrics?.available_balance || 0;
    const min = metrics?.min_withdrawal || 1000;
    const max = Math.max(...monthly.map((m) => m.total), 1);
    const rows = ledger.filter((l) => filter === 'all' || l.type === filter);

    return (
        <AuthenticatedLayout>
            <Head title="Portefeuille, Biolinko" />
            <WithdrawDialog open={open} onClose={() => setOpen(false)} available={available} min={min} feePercent={metrics?.withdrawal_fee_percent ?? 0}
                account={payoutAccount} onEditAccount={() => { setOpen(false); setPayoutOpen(true); }} />
            <PayoutDialog open={payoutOpen} onClose={() => setPayoutOpen(false)} account={payoutAccount} delayHours={payoutDelayHours} defaultPhone={defaultPhone} defaultName={auth?.user?.name} />
            <div className="space-y-6 pb-12" hidden={open || payoutOpen}>
                <PageHeader title="Portefeuille" sub="Vos revenus, votre solde et vos retraits vers Mobile Money." />

                <WithdrawalSetup verification={verification} account={payoutAccount} onPayout={() => setPayoutOpen(true)} />

                {pending && (
                    <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#F59E0B]/50 bg-[#FFFBEB] p-4 text-[14px] text-[#141412] sm:flex-row sm:items-center">
                        <p className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                            Nouveau numéro de retrait +{pending.phone} ({opLabel(pending.operator)}) : actif le {dateTime(pending.effective_at)}. Pas vous ? Annulez et changez votre mot de passe.</p>
                        <Button size="sm" variant="dark" onClick={() => router.delete(route('wallet.payout.cancel'), { preserveScroll: true })}>Annuler le changement</Button>
                    </div>
                )}

                <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
                    {/* Solde */}
                    <motion.section {...reveal()} className="relative overflow-hidden rounded-3xl bg-[#141412] p-5 text-white sm:p-7">
                        <div aria-hidden className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#FFCC00]/20 blur-3xl" />
                        <p className="relative text-[14px] text-white/60">Solde disponible</p>
                        <p className="relative mt-1 text-[32px] font-medium sm:mt-2 sm:text-[40px] tracking-[-0.03em] tabular-nums">{fcfa(available)}</p>
                        <div className="relative mt-6 flex flex-wrap items-center gap-3">
                            <Button variant="primary" size="lg" onClick={() => setOpen(true)} disabled={available < min || !ready}>
                                <ArrowUpRight className="h-4 w-4" /> Retirer
                            </Button>
                            {!ready ? <span className="text-[13px] text-white/55">Terminez les étapes ci-dessus</span>
                                : available < min && <span className="text-[13px] text-white/55">Retrait possible dès {fcfa(min)}</span>}
                        </div>
                        <div className="relative mt-6 space-y-1.5 text-[14px] text-white/70">
                            {(metrics?.held_balance || 0) > 0 && <p className="flex items-center gap-2"><Hourglass className="h-4 w-4" /> {fcfa(metrics.held_balance)} en attente</p>}
                            {(metrics?.pending_balance || 0) > 0 && <p className="flex items-center gap-2"><Clock className="h-4 w-4" /> {fcfa(metrics.pending_balance)} en cours de retrait</p>}
                        </div>
                    </motion.section>

                    {/* Revenus par mois */}
                    <Card delay={0.05}>
                        <CardHeader title="Revenus des 6 derniers mois" sub={`Ce mois-ci : ${fcfa(metrics?.this_month)}`} />
                        <div className="mt-6 flex h-36 items-end gap-3">
                            {monthly.map((m, i) => (
                                <div key={m.label} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
                                    <span className="text-[11px] tabular-nums text-[#8B8A83] opacity-0 transition-opacity group-hover:opacity-100">{Math.round(m.total / 1000)}k</span>
                                    <motion.span initial={{ height: 0 }} animate={{ height: `${m.total ? Math.max(6, (m.total / max) * 100) : 3}%` }} transition={{ duration: 0.7, delay: i * 0.05, ease: EASE_OUT }}
                                        className={`w-full rounded-lg ${i === monthly.length - 1 ? 'bg-[#FFCC00]' : 'bg-[#F2F1EC] group-hover:bg-[#E9E7E0]'}`} />
                                    <span className="text-[12px] text-[#8B8A83]">{m.label}</span>
                                </div>
                            ))}
                        </div>
                    </Card>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
                     <Stat label="Revenus cumulés" value={fcfa(metrics?.lifetime_earnings)} hint={(metrics?.commission_paid || 0) > 0 ? `Commissions Biolinko déduites : ${fcfa(metrics.commission_paid)}` : 'Ventes en ligne payées'} Icon={TrendingUp} delay={0.08} />
                    <Stat label="Déjà retiré" value={fcfa(metrics?.total_withdrawals)} Icon={Landmark} delay={0.1} />
                    <Stat label="En cours de retrait" value={fcfa(metrics?.pending_balance)} hint={`${pendingWithdrawals.length} demande${pendingWithdrawals.length > 1 ? 's' : ''}`} Icon={Clock} delay={0.12} />
                </div>

                {/* Délai de sécurité : ventes bientôt retirables */}
                <Card delay={0.1}>
                    <h2 className="text-[17px] font-medium text-[#141412]">Argent en attente</h2>
                    {/* Le délai en images plutôt qu'en paragraphe */}
                    <ol className="mt-4 grid grid-cols-3 gap-1 text-center" aria-label="Quand l’argent devient retirable">
                        {[[ShoppingBag, 'Client paie', 'Argent protégé'], [Truck, 'Vous livrez', 'Marquez « Livrée »'], [Wallet, 'Retirable', `${protection?.after_delivery_days ?? 3} jours après, ou dès réception confirmée`]].map(([Icon, title, text], i) => (
                            <li key={title} className="relative">
                                {i > 0 && <span aria-hidden className="absolute right-1/2 top-5 h-px w-full bg-black/10" />}
                                <span className={`relative mx-auto flex h-10 w-10 items-center justify-center rounded-full ${i === 2 ? 'bg-[#FFCC00]' : 'bg-[#F2F1EC]'}`}><Icon className="h-[18px] w-[18px]" /></span>
                                <span className="mt-2 block text-[13px] font-medium text-[#141412]">{title}</span>
                                <span className="block px-1 text-[12px] leading-snug text-[#8B8A83]">{text}</span>
                            </li>
                        ))}
                    </ol>
                    <p className="mt-3 text-center text-[12px] text-[#8B8A83]">Au plus tard {protection?.max_days ?? 14} jours après le paiement.</p>
                    {heldSales.length > 0 ? (
                        <ul className="mt-4 divide-y divide-black/[0.05] rounded-2xl border border-black/[0.06]">
                            {heldSales.slice(0, allHeld ? undefined : 4).map((h) => (
                                <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
                                    <span className="min-w-0">
                                        <span className="block truncate text-[#141412]">{h.customer_name}<span className="hidden font-mono text-[13px] sm:inline"> · {h.tracking_code}</span></span>
                                        <span className={`flex items-center gap-1.5 text-[13px] ${h.frozen ? 'text-[#B45309]' : 'text-[#8B8A83]'}`}>
                                            {h.frozen ? <><AlertTriangle className="h-3.5 w-3.5" /> Signalée par le client</>
                                                : h.delivered ? <>Disponible le {shortDate(h.available_at)}</>
                                                    : <>À livrer · au plus tard le {shortDate(h.available_at)}</>}
                                        </span>
                                    </span>
                                    <span className="shrink-0 tabular-nums text-[#141412]">{fcfa(h.amount)}</span>
                                </li>
                            ))}
                            {heldSales.length > 4 && <li><button type="button" onClick={() => setAllHeld((v) => !v)} className="h-11 w-full text-[14px] text-[#5F5E58] hover:text-[#141412]">{allHeld ? 'Réduire' : `Voir les ${heldSales.length} ventes`}</button></li>}
                        </ul>
                    ) : <p className="mt-4 text-[14px] text-[#8B8A83]">Aucune vente en attente : tout votre argent est disponible.</p>}
                </Card>

                <Card padded={false} delay={0.12}>
                    <div className="flex flex-col gap-3 border-b border-black/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
                        <h2 className="px-1 text-[17px] font-medium text-[#141412]">Mouvements</h2>
                        <Tabs id="ledger" value={filter} onChange={setFilter} tabs={[['all', 'Tout'], ['sale', 'Ventes'], ['withdrawal', 'Retraits'], ['subscription', 'Abonnements']]} />
                    </div>
                    {rows.length ? (
                        <ul className="divide-y divide-black/[0.05]">
                            {rows.slice(0, allRows ? undefined : 8).map((l) => {
                                const credit = l.amount > 0;
                                const [label, tone] = STATUS[l.status] || STATUS.completed;
                                return (
                                    <li key={l.id} className="flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5 sm:py-3.5">
                                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${credit ? 'bg-[#FFF6CC]' : 'bg-[#F2F1EC]'}`}>
                                            {credit ? <ArrowDownLeft className="h-4 w-4 text-[#141412]" /> : <ArrowUpRight className="h-4 w-4 text-[#141412]" />}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-[15px] text-[#141412]">{l.label}</span>
                                            <span className="text-[13px] text-[#8B8A83]"><span className="hidden sm:inline">{l.detail} · {dateTime(l.date)}</span><span className="sm:hidden">{shortDate(l.date)}</span></span>
                                        </span>
                                        {!credit && <Badge tone={tone}>{label}</Badge>}
                                        <span className={`shrink-0 text-right text-[14px] sm:w-32 sm:text-[15px] tabular-nums ${credit ? 'text-[#15803D]' : 'text-[#141412]'}`}>
                                            {credit ? '+' : '−'}{fcfa(Math.abs(l.amount))}
                                        </span>
                                    </li>
                                );
                            })}
                            {rows.length > 8 && <li><button type="button" onClick={() => setAllRows((v) => !v)} className="h-12 w-full text-[14px] text-[#5F5E58] hover:text-[#141412]">{allRows ? 'Réduire' : `Voir les ${rows.length} mouvements`}</button></li>}
                        </ul>
                    ) : (
                        <div className="p-4"><Empty Icon={Wallet} title="Aucun mouvement" text="Vos ventes payées en ligne apparaîtront ici et créditeront votre solde." /></div>
                    )}
                </Card>
            </div>

        </AuthenticatedLayout>
    );
}
