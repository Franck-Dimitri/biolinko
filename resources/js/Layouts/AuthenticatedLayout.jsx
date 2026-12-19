import { toastErrors } from '@/Components/UI/toastErrors';
import { Link, usePage, router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { DashboardSkeleton, useSlowNavigation } from '@/Components/UI/Skeleton';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import AppToaster from '@/Components/UI/AppToaster';
import {
    Activity, ArrowUpRight, BadgeCheck, BarChart3, Bell, ChevronDown, Copy, CreditCard, Crown, FileText, Flag, LayoutDashboard, LayoutTemplate, Link2, LogOut, Megaphone, Menu, Package, PackageCheck, Palette, Rocket, Settings, ShieldCheck, Store, Truck, Users, Wallet, Wrench, X,
} from 'lucide-react';
import { absoluteStoreUrl, storeAddress, storeUrl } from '@/Components/Storefront/storeUrl';
import { InstallMenuItem } from '@/Components/Dashboard/InstallApp';
import AppSheet from '@/Components/Dashboard/AppSheet';
import { syncPush } from '@/push';

const SELLER_NAV = [
    ['Principal', [
        ['Accueil', 'dashboard', LayoutDashboard, ['dashboard', 'seller.dashboard']],
        ['Commandes', 'orders.index', PackageCheck, ['orders.*']],
        ['Produits', 'products.index', Package, ['products.*']],
        ['Clients', 'customers.index', Users, ['customers.*']],
        ['Notifications', 'seller.notifications.index', Bell, ['seller.notifications.*']],
    ]],
    ['Ventes', [
        ['Factures', 'seller.invoices.index', FileText, ['seller.invoices.*']],
        ['Liens de paiement', 'seller.smartlinks.index', Link2, ['seller.smartlinks.*']],
        ['Livraison & promos', 'seller.selling.index', Truck, ['seller.selling.*']],
        ['Portefeuille', 'seller.wallet.index', Wallet, ['seller.wallet.*']],
    ]],
    ['Croissance', [
        ['Marketing', 'seller.marketing.index', Megaphone, ['seller.marketing.*']],
        ['Outils', 'seller.tools.index', Wrench, ['seller.tools.*']],
    ]],
    ['Boutique', [
        ['Ma boutique', 'appearance.index', Palette, ['appearance.*']],
        ['Abonnement', 'seller.subscriptions.index', Crown, ['seller.subscriptions.*']],
    ]],
];

const ADMIN_NAV = [
    ['Supervision', [
        ['Vue d’ensemble', 'admin.dashboard', LayoutDashboard, ['admin.dashboard', 'admin.countries.*']],
        ['Trafic', 'admin.traffic.index', Activity, ['admin.traffic.*']],
        ['Boutiques', 'admin.stores.index', Store, ['admin.stores.*']],
        ['Templates', 'admin.templates.index', LayoutTemplate, ['admin.templates.*']],
        ['Vendeurs', 'admin.users.index', Users, ['admin.users.*']],
        ['Produits', 'admin.products.index', Package, ['admin.products.*']],
        ['Programme pilote', 'admin.pilot.index', Rocket, ['admin.pilot.*']],
        ['Vérifications', 'admin.verifications.index', BadgeCheck, ['admin.verifications.*']],
        ['Messages', 'admin.messages.index', Megaphone, ['admin.messages.*']],
        ['Signalements', 'admin.storeReports.index', Flag, ['admin.storeReports.*']],
    ]],
    ['Finance', [
        ['Revenus', 'admin.wallet.index', CreditCard, ['admin.wallet.*']],
        ['Abonnements', 'admin.subscriptions.index', Crown, ['admin.subscriptions.*']],
        ['Transactions', 'admin.transactions.index', BarChart3, ['admin.transactions.*']],
        ['Retraits', 'admin.withdrawals.index', Wallet, ['admin.withdrawals.*']],
    ]],
    ['Système', [
        ['Paramètres', 'admin.settings.index', Settings, ['admin.settings.*']],
    ]],
];

const badge = (n) => (n > 99 ? '99+' : n);

/** Cloche de la barre du haut, avec le nombre d'alertes non lues. */
function NotificationBell({ className = '' }) {
    const unread = usePage().props.unreadNotifications || 0;
    return (
        <Link href={route('seller.notifications.index')} aria-label={unread ? `Notifications, ${unread} non lue${unread > 1 ? 's' : ''}` : 'Notifications'}
            className={`relative flex items-center justify-center rounded-full border border-black/10 text-[#141412] hover:border-black/30 ${className}`}>
            <Bell className="h-[18px] w-[18px]" />
            {unread > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[11px] font-semibold tabular-nums text-white ring-2 ring-white">{badge(unread)}</span>}
        </Link>
    );
}

const isActive = (patterns) => patterns.some((p) => route().current(p));

function NavLink({ label, name, Icon, patterns, onNavigate }) {
    const active = isActive(patterns);
    const unread = usePage().props.unreadNotifications || 0;
    return (
        <Link href={route(name)} onClick={onNavigate}
            className={`group relative flex items-center gap-3 rounded-xl px-2 py-1.5 text-[14px] transition-colors ${active ? 'font-medium text-[#141412]' : 'text-[#5F5E58] hover:bg-[#F6F5F1] hover:text-[#141412]'}`}>
            {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-[#FFF6CC]" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
            <span className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${active ? 'bg-[#FFCC00] text-[#141412]' : 'text-[#8B8A83] group-hover:text-[#141412]'}`}>
                <Icon className="h-[17px] w-[17px]" />
            </span>
            <span className="relative truncate">{label}</span>
            {name === 'seller.notifications.index' && unread > 0 && <span className="relative ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1.5 text-[11px] font-semibold tabular-nums text-white">{badge(unread)}</span>}
        </Link>
    );
}

function Sidebar({ user, store, onNavigate }) {
    const [menu, setMenu] = useState(false);
    const groups = user?.role === 'admin' ? ADMIN_NAV : SELLER_NAV;
    const shopLink = store ? absoluteStoreUrl(store.slug) : null;

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(shopLink);
            toast.success('Lien de la boutique copié');
        } catch (e) { /* presse-papiers indisponible */ }
    };

    return (
        <div className="flex h-full flex-col">
            <div className="flex h-16 shrink-0 items-center px-5">
                <Link href={route('dashboard')} className="flex items-center gap-2" onClick={onNavigate}>
                    <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-[#FFCC00]">
                        <img src="/images/brand/logo-noir.svg" alt="" className="h-12 w-12 max-w-none" />
                    </span>
                    <span className="text-[18px] font-semibold tracking-tight text-[#141412]">Biolinko</span>
                    {user?.role === 'admin' && <span className="rounded-full bg-[#141412] px-2 py-0.5 text-[10px] font-medium text-white">Admin</span>}
                </Link>
            </div>

            {store && user?.role !== 'admin' && (
                <div className="mx-3 mb-2 rounded-2xl border border-black/[0.06] bg-[#F6F5F1] p-3">
                    <div className="flex items-center gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#FFCC00]">
                            {store.logo_url ? <img src={store.logo_url} alt="" className="h-full w-full object-cover" /> : <Store className="h-4 w-4" />}
                        </span>
                        <span className="min-w-0">
                            <span className="block truncate text-[14px] font-medium text-[#141412]">{store.name}</span>
                            <span className="block truncate text-[12px] text-[#8B8A83]">{storeAddress(store.slug)}</span>
                        </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-1.5">
                        <a href={storeUrl(store.slug)} target="_blank" rel="noreferrer" className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-white text-[12px] font-medium text-[#141412] ring-1 ring-black/[0.06] hover:ring-black/20">
                            Voir <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                        <button type="button" onClick={copyLink} className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-white text-[12px] font-medium text-[#141412] ring-1 ring-black/[0.06] hover:ring-black/20">
                            Copier <Copy className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>
            )}

            <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
                {groups.map(([title, links]) => (
                    <div key={title}>
                        <p className="px-3 pb-1.5 text-[12px] text-[#8B8A83]">{title}</p>
                        <div className="space-y-0.5">
                            {links.map(([label, name, Icon, patterns]) => (
                                <NavLink key={name} label={label} name={name} Icon={Icon} patterns={patterns} onNavigate={onNavigate} />
                            ))}
                        </div>
                    </div>
                ))}
            </nav>

            {user?.role !== 'admin' && <InstallMenuItem />}

            <div className="relative border-t border-black/[0.06] p-3">
                <AnimatePresence>
                    {menu && (
                        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.15 }}
                            className="absolute inset-x-3 bottom-full mb-2 overflow-hidden rounded-2xl border border-black/[0.08] bg-white p-1.5 shadow-[0_20px_40px_-20px_rgba(20,20,10,0.35)]">
                            <Link href={route('profile.edit')} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] text-[#141412] hover:bg-[#F6F5F1]"><Settings className="h-4 w-4 text-[#8B8A83]" /> Mon compte</Link>
                            {user?.role === 'admin' && <Link href={route('admin.dashboard')} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] text-[#141412] hover:bg-[#F6F5F1]"><ShieldCheck className="h-4 w-4 text-[#8B8A83]" /> Console admin</Link>}
                            <Link href={route('logout')} method="post" as="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] text-[#B91C1C] hover:bg-red-50"><LogOut className="h-4 w-4" /> Déconnexion</Link>
                        </motion.div>
                    )}
                </AnimatePresence>
                <button type="button" onClick={() => setMenu((v) => !v)} aria-expanded={menu}
                    className="flex w-full items-center gap-2.5 rounded-xl p-2 text-left hover:bg-[#F6F5F1]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#141412] text-[13px] font-medium text-white">{user.name.charAt(0).toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium text-[#141412]">{user.name}</span>
                        <span className="block truncate text-[12px] text-[#8B8A83]">{user.email}</span>
                    </span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-[#8B8A83] transition-transform ${menu ? 'rotate-180' : ''}`} />
                </button>
            </div>
        </div>
    );
}

const PLAN_LABELS = { starter: 'Starter', pro: 'Pro', growth: 'Growth', business: 'Business' };

// Titre de la page courante, déduit du menu
function currentSection(user) {
    const groups = user?.role === 'admin' ? ADMIN_NAV : SELLER_NAV;
    for (const [group, links] of groups) {
        const hit = links.find(([, , , patterns]) => isActive(patterns));
        if (hit) return [group, hit[0]];
    }
    if (route().current('profile.*')) return ['Compte', 'Mon compte'];
    return [null, null];
}

/** Barre du haut (ordinateur) : fil d'Ariane, plan, accès boutique et compte. */
function TopBar({ user, store }) {
    const [group, page] = currentSection(user);
    const plan = (user?.plan || 'starter').toLowerCase();
    const expires = user?.subscription_expires_at ? new Date(user.subscription_expires_at) : null;
    const daysLeft = expires ? Math.ceil((expires - Date.now()) / 86400000) : null;
    const isPaid = plan !== 'starter';
    const expired = isPaid && daysLeft !== null && daysLeft <= 0;

    return (
        <div className="sticky top-0 z-20 hidden h-16 items-center justify-between gap-4 border-b border-black/[0.06] bg-white/85 px-8 backdrop-blur-md md:flex 2xl:px-12">
            <nav aria-label="Fil d’Ariane" className="flex min-w-0 items-center gap-2 text-[14px]">
                {group && <span className="text-[#8B8A83]">{group}</span>}
                {group && <span className="text-[#8B8A83]">/</span>}
                <span className="truncate font-medium text-[#141412]">{page || 'Tableau de bord'}</span>
            </nav>

            <div className="flex shrink-0 items-center gap-2">
                {user?.role !== 'admin' && (
                    <Link href={route('seller.subscriptions.index')}
                        className={`inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors ${expired ? 'bg-red-50 text-[#B91C1C] hover:bg-red-100' : isPaid ? 'bg-[#FFF8D6] text-[#141412] hover:bg-[#FFF0B3]' : 'border border-black/10 text-[#141412] hover:border-black/30'}`}>
                        <Crown className="h-4 w-4" />
                        {expired
                            ? `Plan ${PLAN_LABELS[plan]} expiré · Renouveler`
                            : isPaid
                                ? `Plan ${PLAN_LABELS[plan]}${daysLeft !== null ? ` · ${daysLeft} j restants` : ''}`
                                : 'Starter · Passer au Pro'}
                    </Link>
                )}
                {store && user?.role !== 'admin' && (
                    <a href={storeUrl(store.slug)} target="_blank" rel="noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#141412] px-3.5 text-[13px] font-medium text-white hover:bg-[#2B2A26]">
                        Ma boutique <ArrowUpRight className="h-4 w-4" />
                    </a>
                )}
                {user?.role === 'seller' && <NotificationBell className="h-9 w-9" />}
                <Link href={route('profile.edit')} aria-label="Mon compte" title={user.name}
                    className="ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-[#F2F1EC] text-[13px] font-medium text-[#141412] ring-1 ring-black/[0.06] hover:ring-black/20">
                    {user.name.charAt(0).toUpperCase()}
                </Link>
            </div>
        </div>
    );
}

export default function AuthenticatedLayout({ header, children }) {
    const loading = useSlowNavigation();
    const { auth, flash, pushKey } = usePage().props;
    const user = auth.user;
    const store = usePage().props.store || user.store;
    const [open, setOpen] = useState(false);

    useEffect(() => { if (pushKey) syncPush(auth.user.id, pushKey); }, [pushKey, auth.user.id]);

    // Alerte reçue pendant que l'application est ouverte (message du service worker) : la cloche suit
    useEffect(() => {
        const sw = navigator.serviceWorker;
        if (!sw || user?.role !== 'seller') return undefined;
        const refresh = (e) => { if (e.data === 'notification') router.reload({ only: ['unreadNotifications', 'notifications'] }); };
        sw.addEventListener('message', refresh);
        return () => sw.removeEventListener('message', refresh);
    }, [user?.role]);

    // Confirmations envoyées par le serveur après une action
    useEffect(() => {
        if (flash?.message) toast.success(flash.message);
        if (flash?.success) toast.success(flash.success);
        if (flash?.warning) toast.warning(flash.warning);
        if (flash?.error) toast.error(flash.error, { id: 'form-errors' });
    }, [flash]);

    // Formulaire refusé : une notification courte, partout dans l'espace vendeur et l'administration
    useEffect(() => router.on('error', (e) => toastErrors(e.detail.errors)), []);

    return (
        <div className="min-h-screen bg-[#FAFAF8] font-poppins text-[#141412] antialiased">
            <AppToaster />

            {/* Barre mobile */}
            <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-black/[0.06] bg-white/90 px-4 backdrop-blur md:hidden">
                <Link href={route('dashboard')} className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-lg bg-[#FFCC00]">
                        <img src="/images/brand/logo-noir.svg" alt="" className="h-10 w-10 max-w-none" />
                    </span>
                    <span className="text-[17px] font-semibold tracking-tight">Biolinko</span>
                </Link>
                <div className="flex items-center gap-2.5">
                    {user?.role === 'seller' && <NotificationBell className="h-10 w-10" />}
                    <button type="button" onClick={() => setOpen(true)} aria-label="Ouvrir le menu" className="flex h-10 w-10 items-center justify-center rounded-full border border-black/10">
                        <Menu className="h-5 w-5" />
                    </button>
                </div>
            </div>

            {/* Menu latéral fixe (ordinateur) */}
            <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-black/[0.06] bg-white md:block">
                <Sidebar user={user} store={store} />
            </aside>

            {/* Menu latéral en tiroir (mobile) */}
            <AnimatePresence>
                {open && (
                    <>
                        <motion.div key="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
                            onClick={() => setOpen(false)} className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm md:hidden" />
                        <motion.aside key="drawer" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                            className="fixed inset-y-0 left-0 z-50 w-72 bg-white md:hidden">
                            <button type="button" onClick={() => setOpen(false)} aria-label="Fermer le menu" className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5">
                                <X className="h-5 w-5" />
                            </button>
                            <Sidebar user={user} store={store} onNavigate={() => setOpen(false)} />
                        </motion.aside>
                    </>
                )}
            </AnimatePresence>

            <div className="md:pl-64">
                <TopBar user={user} store={store} />
                {header && (
                    <header className="border-b border-black/[0.06] bg-white">
                        <div className="px-4 py-5 sm:px-8 2xl:px-12">{header}</div>
                    </header>
                )}
                <main className="w-full overflow-x-hidden px-4 py-6 sm:px-8 sm:py-8 2xl:px-12">
                    {/* Vendeur inscrit avant l'obligation : on lui demande son numéro WhatsApp */}
                    {auth?.user?.role === 'seller' && !auth?.user?.phone_whatsapp && !route().current('profile.edit') && (
                        <Link href={route('profile.edit')} className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-[#FFCC00]/60 bg-[#FFFBEA] p-4 text-[14px] text-[#141412]">
                            <span>Ajoutez votre numéro WhatsApp : il sert à vous alerter de vos ventes et à vous assister.</span>
                            <span className="shrink-0 font-medium underline underline-offset-4">Ajouter</span>
                        </Link>
                    )}
                    {auth?.user?.role === 'seller' && <AppSheet />}
                    {loading ? <DashboardSkeleton /> : children}
                </main>
            </div>
        </div>
    );
}
