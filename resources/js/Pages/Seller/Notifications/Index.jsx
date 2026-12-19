import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router, usePage } from '@inertiajs/react';
import { BadgeCheck, Bell, CheckCheck, Flag, Megaphone, Package, PackageCheck, Wallet } from 'lucide-react';
import { Button, Card, Empty, PageHeader, Pagination, dateTime } from '@/Components/Dashboard/UI';

// Début de l'étiquette posée par App\Support\Push
const ICONS = { order: PackageCheck, availability: PackageCheck, stock: Package, funds: Wallet, withdrawal: Wallet, report: Flag, identity: BadgeCheck, message: Megaphone };

export default function Index({ notifications }) {
    const unread = usePage().props.unreadNotifications;
    const readAll = () => router.post(route('seller.notifications.readAll'), {}, { preserveScroll: true });

    return (
        <AuthenticatedLayout>
            <Head title="Notifications" />
            <div className="mx-auto max-w-3xl space-y-6">
                <PageHeader title="Notifications" sub="Vos ventes, votre argent et les messages de Biolinko."
                    actions={unread > 0 && <Button onClick={readAll}><CheckCheck className="h-4 w-4" /> Tout marquer comme lu</Button>} />
                {notifications.data.length ? (
                    <Card padded={false} className="overflow-hidden">
                        <ul className="divide-y divide-black/[0.06]">
                            {notifications.data.map((n) => {
                                const Icon = ICONS[n.tag.split('-')[0]] || Bell;
                                return (
                                    <li key={n.id}>
                                        <button type="button" onClick={() => router.post(route('seller.notifications.open', n.id))}
                                            className={`flex w-full items-start gap-3 px-4 py-4 text-left transition-colors hover:bg-[#F6F5F1] sm:px-5 ${n.read_at ? '' : 'bg-[#FFFBEA]'}`}>
                                            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${n.read_at ? 'bg-[#F2F1EC] text-[#5F5E58]' : 'bg-[#FFCC00] text-[#141412]'}`}><Icon className="h-5 w-5" /></span>
                                            <span className="min-w-0 flex-1">
                                                <span className={`block break-words text-[15px] text-[#141412] ${n.read_at ? '' : 'font-semibold'}`}>{n.title}</span>
                                                <span className="mt-0.5 block whitespace-pre-line break-words text-[14px] leading-snug text-[#5F5E58]">{n.body}</span>
                                                <span className="mt-1 block text-[13px] text-[#8B8A83]">{dateTime(n.created_at)}</span>
                                            </span>
                                            {!n.read_at && <span role="img" aria-label="Non lue" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#DC2626]" />}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        <div className="px-5 pb-4"><Pagination page={notifications} label="notifications" /></div>
                    </Card>
                ) : <Empty Icon={Bell} title="Rien de nouveau" text="Vos prochaines ventes s’afficheront ici." />}
            </div>
        </AuthenticatedLayout>
    );
}
