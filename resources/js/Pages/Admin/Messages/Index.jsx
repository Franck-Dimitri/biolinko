import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, useForm } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { BellRing, Check, Mail, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, CardHeader, Empty, Field, PageHeader, Pagination, SearchInput, Tabs, dateTime, fieldClass } from '@/Components/Dashboard/UI';

const PUSH_MAX = 180;
const MAIL_MAX = 3000;
const PLANS = { starter: 'Starter', pro: 'Pro', growth: 'Growth', business: 'Business' };
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

function Channel({ on, onClick, Icon, label }) {
    return (
        <button type="button" role="checkbox" aria-checked={on} onClick={onClick}
            className={`flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-xl border px-3.5 text-[14px] font-medium text-[#141412] transition-colors ${on ? 'border-[#141412] bg-[#FFF6CC]' : 'border-black/10 bg-white hover:border-black/25'}`}>
            <Icon className="h-4 w-4 shrink-0" /><span className="truncate">{label}</span>
            {on && <Check className="ml-auto hidden h-4 w-4 shrink-0 sm:block" />}
        </button>
    );
}

// Choix des vendeurs : recherche, formule, et qui est joignable par quel moyen
function Picker({ sellers, segments, value, onChange, mailKey }) {
    const [search, setSearch] = useState('');
    const [plan, setPlan] = useState('all');
    const [segment, setSegment] = useState('all');
    const list = useMemo(() => {
        const q = search.trim().toLowerCase();
        return sellers.filter((s) => (plan === 'all' || s.plan === plan) && (segment === 'all' || s.segments.includes(segment)) && (!q || [s.name, s.email, s.store].some((v) => v?.toLowerCase().includes(q))));
    }, [sellers, search, plan, segment]);
    const chosen = new Set(value);
    const all = list.length > 0 && list.every((s) => chosen.has(s.id));
    const toggle = (id) => onChange(chosen.has(id) ? value.filter((x) => x !== id) : [...value, id]);
    const toggleAll = () => {
        const ids = list.map((s) => s.id);
        onChange(all ? value.filter((x) => !ids.includes(x)) : [...new Set([...value, ...ids])]);
    };

    return (
        <div className="space-y-3">
            <SearchInput value={search} onChange={setSearch} placeholder="Nom, boutique, e-mail" />
            <div className="grid gap-2 sm:grid-cols-2">
                <select aria-label="Situation" value={segment} onChange={(e) => setSegment(e.target.value)} className="h-10 min-w-0 rounded-full border-black/10 bg-white pl-4 pr-9 text-[14px] focus:border-black/25 focus:ring-0">
                    <option value="all">Toutes les situations</option>
                    {Object.entries(segments).map(([k, l]) => <option key={k} value={k}>{l} ({sellers.filter((s) => s.segments.includes(k)).length})</option>)}
                </select>
                <select aria-label="Formule" value={plan} onChange={(e) => setPlan(e.target.value)} className="h-10 rounded-full border-black/10 bg-white pl-4 pr-9 text-[14px] focus:border-black/25 focus:ring-0">
                    <option value="all">Toutes les formules</option>
                    {Object.entries(PLANS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
            </div>
            <div className="overflow-hidden rounded-2xl border border-black/[0.08]">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-black/[0.06] bg-[#F6F5F1] px-3.5 text-[14px]">
                    <input type="checkbox" checked={all} onChange={toggleAll} className="h-5 w-5 rounded border-black/20 text-[#141412] focus:ring-0" />
                    <span className="flex-1">Tout cocher</span><span className="text-[#5F5E58]">{plural(value.length, 'choisi')}</span>
                </label>
                <ul className="max-h-72 divide-y divide-black/[0.06] overflow-y-auto">
                    {list.map((s) => (
                        <li key={s.id}>
                            <label className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 hover:bg-[#FAFAF8]">
                                <input type="checkbox" checked={chosen.has(s.id)} onChange={() => toggle(s.id)} className="h-5 w-5 shrink-0 rounded border-black/20 text-[#141412] focus:ring-0" />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[14px] text-[#141412]">{s.store || s.name}</span>
                                    <span className="block truncate text-[13px] text-[#8B8A83]">{s.email}</span>
                                </span>
                                <BellRing role="img" aria-label={s.push ? 'Notifications actives' : 'Pas de notification'} className={`h-4 w-4 shrink-0 ${s.push ? 'text-[#15803D]' : 'text-black/15'}`} />
                                <Mail role="img" aria-label={s[mailKey] ? 'E-mail possible' : 'Pas d’e-mail'} className={`h-4 w-4 shrink-0 ${s[mailKey] ? 'text-[#15803D]' : 'text-black/15'}`} />
                            </label>
                        </li>
                    ))}
                    {!list.length && <li className="px-4 py-8 text-center text-[14px] text-[#8B8A83]">Aucun vendeur trouvé</li>}
                </ul>
            </div>
        </div>
    );
}

// Modèles par domaine : un toucher remplit le message et, s'il vise une situation, coche les vendeurs concernés
function Templates({ templates, segments, sellers, current, onPick }) {
    const domains = [...new Set(templates.map((t) => t.domain))];
    const [domain, setDomain] = useState(domains[0]);
    return (
        <div className="space-y-2">
            <Tabs id="domain" tabs={domains.map((d) => [d, d])} value={domain} onChange={setDomain} />
            <ul className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl border border-black/[0.08]">
                {templates.filter((t) => t.domain === domain).map((t) => {
                    const on = current?.title === t.title;
                    const count = t.segment ? sellers.filter((s) => s.segments.includes(t.segment)).length : null;
                    return (
                        <li key={t.title}>
                            <button type="button" aria-pressed={on} onClick={() => onPick(t)} className={`block w-full px-3.5 py-3 text-left transition-colors ${on ? 'bg-[#FFF6CC]' : 'bg-white hover:bg-[#FAFAF8]'}`}>
                                <span className="flex items-start gap-2 text-[14px] font-medium text-[#141412]"><span className="min-w-0 flex-1">{t.title}</span>{on && <Check className="mt-0.5 h-4 w-4 shrink-0" />}</span>
                                <span className="mt-0.5 line-clamp-2 text-[13px] text-[#5F5E58]">{t.body}</span>
                                {t.segment && <span className="mt-1 block text-[13px] text-[#8B8A83]">{segments[t.segment]} : {plural(count, 'vendeur')}</span>}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

function History({ history, kinds }) {
    const label = (k) => kinds.find((x) => x.key === k)?.label || k;
    return (
        <Card padded={false}>
            <div className="p-5 pb-3"><CardHeader title="Messages envoyés" /></div>
            {history.data.length ? (
                <ul className="divide-y divide-black/[0.06]">
                    {history.data.map((m) => (
                        <li key={m.id} className="px-5 py-4">
                            <div className="flex items-start justify-between gap-3">
                                <p className="min-w-0 break-words text-[15px] font-medium text-[#141412]">{m.title}</p>
                                <Badge className="shrink-0">{label(m.kind)}</Badge>
                            </div>
                            <p className="mt-0.5 line-clamp-2 break-words text-[14px] text-[#5F5E58]">{m.body}</p>
                            <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-[#8B8A83]">
                                <span>{dateTime(m.created_at)}</span>
                                <span>{m.to_all ? 'Tous les vendeurs' : 'Sélection'}</span>
                                {m.push_total > 0 && <span>{plural(m.push_total, 'notification')}</span>}
                                {m.mail_total > 0 && <span>{m.mail_sent}/{m.mail_total} e-mails envoyés</span>}
                                {m.mail_failed > 0 && <span className="text-[#B91C1C]">{plural(m.mail_failed, 'échec')}</span>}
                            </p>
                        </li>
                    ))}
                </ul>
            ) : <div className="px-5 pb-5"><Empty Icon={Send} title="Aucun message pour l’instant" /></div>}
            <div className="px-5 pb-4"><Pagination page={history} label="messages" /></div>
        </Card>
    );
}

export default function Index({ kinds, pages, sellers, history, templates, segments, blank }) {
    const [confirm, setConfirm] = useState(false);
    const [template, setTemplate] = useState(null);
    const { data, setData, post, processing, errors, reset } = useForm({ kind: 'info', title: '', body: '', page: 'accueil', push: true, mail: false, to_all: true, users: [] });
    const set = (k, v) => { setData(k, v); setConfirm(false); };

    const pick = (t) => {
        const before = { data, template };
        const written = (data.title.trim() || data.body.trim()) && (data.title !== template?.title || data.body !== template?.body);
        // Vendeurs cochés par le modèle précédent : retirés. Un choix fait à la main reste.
        const audience = t.segment
            ? { to_all: false, users: sellers.filter((s) => s.segments.includes(t.segment)).map((s) => s.id) }
            : template?.segment ? { to_all: false, users: [] } : {};
        setData({ ...data, kind: t.kind, page: t.page, title: t.title, body: t.body, ...audience });
        setTemplate(t);
        setConfirm(false);
        if (written) {
            toast('Votre texte a été remplacé', { action: { label: 'Annuler', onClick: () => { setData(before.data); setTemplate(before.template); setConfirm(false); } } });
        }
    };

    const news = kinds.find((k) => k.key === data.kind)?.news;
    const mailKey = news ? 'news' : 'mail';
    const target = data.to_all ? sellers : sellers.filter((s) => data.users.includes(s.id));
    const pushCount = data.push ? target.length : 0;
    const phones = data.push ? target.filter((s) => s.push).length : 0;
    const mailCount = data.mail ? target.filter((s) => s[mailKey]).length : 0;
    const max = data.push ? PUSH_MAX : MAIL_MAX;
    const unfinished = data.body.includes(blank);
    const written = !unfinished && data.title.trim() && data.body.trim() && data.body.length <= max && (data.push || data.mail);
    const reach = [pushCount > 0 && `${plural(pushCount, 'notification')} (${phones} sur téléphone)`, mailCount > 0 && plural(mailCount, 'e-mail')].filter(Boolean).join(' et ');

    const send = () => post(route('admin.messages.store'), { preserveScroll: true, onSuccess: () => { reset(); setTemplate(null); }, onFinish: () => setConfirm(false) });
    const test = () => post(route('admin.messages.test'), { preserveScroll: true, preserveState: true });

    return (
        <AuthenticatedLayout>
            <Head title="Messages" />
            <div className="space-y-6">
                <PageHeader title="Messages" sub="Écrivez à vos vendeurs, sur leur téléphone ou par e-mail." />
                <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                    <Card>
                        <div className="space-y-5">
                            <Field label="Partir d’un modèle">
                                <Templates templates={templates} segments={segments} sellers={sellers} current={template} onPick={pick} />
                            </Field>
                            <Field label="Nature">
                                <Tabs id="kind" tabs={kinds.map((k) => [k.key, k.label])} value={data.kind} onChange={(v) => set('kind', v)} />
                            </Field>
                            <Field label="Envoyer par" error={errors.mail}>
                                <div className="flex gap-2">
                                    <Channel on={data.push} onClick={() => set('push', !data.push)} Icon={BellRing} label="Notification" />
                                    <Channel on={data.mail} onClick={() => set('mail', !data.mail)} Icon={Mail} label="E-mail" />
                                </div>
                            </Field>
                            <Field label="Titre" error={errors.title}>
                                <input value={data.title} maxLength={60} onChange={(e) => set('title', e.target.value)} placeholder="Ex. Les codes promo sont arrivés" className={fieldClass} />
                            </Field>
                            <Field label="Message" error={errors.body} hint={`${data.body.length}/${max}`}>
                                <textarea value={data.body} rows={data.push ? 3 : 7} onChange={(e) => set('body', e.target.value)} className={`${fieldClass} !h-auto py-3 ${data.body.length > max ? '!border-[#B91C1C]' : ''}`} />
                            </Field>
                            {unfinished && <p className="text-[13px] text-[#B45309]">Remplacez le passage entre crochets avant d’envoyer.</p>}
                            <Field label="Page ouverte au toucher">
                                <select value={data.page} onChange={(e) => set('page', e.target.value)} className={fieldClass}>
                                    {pages.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                                </select>
                            </Field>
                            <Field label="Destinataires" error={errors.users}>
                                <Tabs id="audience" tabs={[['all', 'Tous les vendeurs', sellers.length], ['some', 'Je choisis']]} value={data.to_all ? 'all' : 'some'} onChange={(v) => set('to_all', v === 'all')} />
                            </Field>
                            {!data.to_all && <Picker sellers={sellers} segments={segments} value={data.users} onChange={(v) => set('users', v)} mailKey={mailKey} />}

                            <div className="border-t border-black/[0.06] pt-5">
                                <p className="text-[14px] text-[#5F5E58]">{reach ? <>Partira : <span className="font-medium text-[#141412]">{reach}</span></> : !target.length ? "Choisissez au moins un vendeur." : (data.push || data.mail) ? "Personne à joindre de cette façon." : "Choisissez notification ou e-mail."}</p>
                                {confirm ? (
                                    <div className="mt-3 rounded-2xl bg-[#F6F5F1] p-4">
                                        <p className="text-[14px] text-[#141412]">Envoyer {reach} ? Un message parti ne se rattrape pas.</p>
                                        <div className="mt-3 flex gap-2">
                                            <Button variant="dark" className="flex-1 sm:flex-none" disabled={processing} onClick={send}><Check className="h-4 w-4" /> Confirmer</Button>
                                            <Button className="flex-1 sm:flex-none" onClick={() => setConfirm(false)}>Annuler</Button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                                        <Button variant="primary" size="lg" disabled={!written || pushCount + mailCount === 0} onClick={() => setConfirm(true)}><Send className="h-4 w-4" /> Envoyer</Button>
                                        {data.mail && <Button size="lg" disabled={!written || processing} onClick={test}>M’envoyer un e-mail d’essai</Button>}
                                    </div>
                                )}
                            </div>
                        </div>
                    </Card>

                    <div className="space-y-6">
                        {data.push && (
                            <Card>
                                <CardHeader title="Aperçu" />
                                <div className="mt-4 flex items-start gap-3 rounded-2xl bg-[#F2F1EC] p-3.5">
                                    <img src="/images/pwa/icon-192.png" alt="" className="h-9 w-9 shrink-0 rounded-lg" />
                                    <div className="min-w-0">
                                        <p className="break-words text-[14px] font-semibold text-[#141412]">{data.title || 'Titre'}</p>
                                        <p className="line-clamp-3 break-words text-[14px] leading-snug text-[#5F5E58]">{data.body || 'Votre message'}</p>
                                    </div>
                                </div>
                            </Card>
                        )}
                        <History history={history} kinds={kinds} />
                    </div>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
