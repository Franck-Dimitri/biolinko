import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head } from '@inertiajs/react';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { BadgeCheck, BarChart3, FileText, Globe, Lock, Repeat, Table, Truck, Wrench } from 'lucide-react';
import { OperatorLogo } from '@/Components/Landing/Illustrations';
import { Badge, Button, PageHeader, Tabs, reveal } from '@/Components/Dashboard/UI';

const ICONS = { FileText, BadgeCheck, BarChart3, Repeat, Table, Globe, Truck };
const PLAN_LABEL = { starter: 'Starter', pro: 'Pro', growth: 'Growth', business: 'Business' };

const STATUS = {
    included: ['Inclus', 'success'],
    connected: ['Connecté', 'success'],
    available: ['À configurer', 'warning'],
    locked: ['Plan supérieur', 'neutral'],
    soon: ['Bientôt', 'neutral'],
};

function ToolCard({ tool, index }) {
    const Icon = ICONS[tool.icon] || Wrench;
    const [label, tone] = STATUS[tool.status];
    const dim = tool.status === 'soon';

    return (
        <motion.article {...reveal(Math.min(index, 8) * 0.03)}
            className={`flex gap-3 rounded-2xl border bg-white p-4 sm:flex-col sm:rounded-3xl sm:p-5 ${tool.status === 'available' ? 'border-[#FFCC00]/60' : 'border-black/[0.06]'}`}>
            <span className={`shrink-0 ${dim ? 'opacity-50' : ''}`}>
                {tool.logo
                    ? <OperatorLogo op={tool.logo} className="h-11 w-11" />
                    : <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F6F5F1]"><Icon className="h-5 w-5 text-[#141412]" /></span>}
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <h3 className={`text-[15px] font-medium sm:text-[16px] ${dim ? 'text-[#5F5E58]' : 'text-[#141412]'}`}>{tool.name}</h3>
                    <Badge tone={tone}>{tool.status === 'locked' && <Lock className="h-3 w-3" />}{label}</Badge>
                </div>
                <p className="mt-1 line-clamp-2 flex-1 text-[13.5px] leading-snug text-[#5F5E58] sm:line-clamp-none sm:text-[14px]">{tool.description}</p>
                <div className="mt-2.5 flex items-center justify-between gap-2 sm:mt-4 sm:border-t sm:border-black/[0.05] sm:pt-4 max-sm:empty:hidden">
                    <span className="hidden text-[13px] text-[#8B8A83] sm:inline">{tool.category} · {PLAN_LABEL[tool.plan]}{tool.plan !== 'starter' ? ' et plus' : ''}</span>
                    {tool.status === 'locked' && <Button size="sm" variant="primary" href={route('seller.subscriptions.index', { plan: tool.plan })}>Débloquer</Button>}
                    {tool.status === 'available' && tool.route && <Button size="sm" variant="primary" href={route(tool.route)}>Configurer</Button>}
                    {['connected', 'included'].includes(tool.status) && tool.route && <Button size="sm" href={route(tool.route)}>Ouvrir</Button>}
                </div>
            </div>
        </motion.article>
    );
}

export default function Index({ plan, tools = [] }) {
    const [filter, setFilter] = useState('all');
    const active = tools.filter((t) => ['included', 'connected'].includes(t.status)).length;
    const shown = tools.filter((t) => {
        if (filter === 'active') return ['included', 'connected'].includes(t.status);
        if (filter === 'available') return ['available', 'locked'].includes(t.status);
        if (filter === 'soon') return t.status === 'soon';
        return true;
    });

    return (
        <AuthenticatedLayout>
            <Head title="Outils, Biolinko" />
            <div className="space-y-6 pb-12">
                <PageHeader title="Outils" sub={`Connectez des services à votre boutique. ${active} outil${active > 1 ? 's' : ''} actif${active > 1 ? 's' : ''} avec votre plan ${PLAN_LABEL[plan] || 'Starter'}.`} />
                <Tabs id="tools" value={filter} onChange={setFilter} tabs={[
                    ['all', 'Tous', tools.length],
                    ['active', 'Actifs', active],
                    ['available', 'À activer', tools.filter((t) => ['available', 'locked'].includes(t.status)).length],
                    ['soon', 'Bientôt', tools.filter((t) => t.status === 'soon').length],
                ]} />
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
                    {shown.map((t, i) => <ToolCard key={t.id} tool={t} index={i} />)}
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
