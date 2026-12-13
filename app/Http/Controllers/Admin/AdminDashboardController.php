<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderReport;
use App\Models\Product;
use App\Models\Store;
use App\Models\Subscription;
use App\Models\User;
use App\Models\Wallet;
use App\Models\Withdrawal;
use App\Payments\Countries;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Inertia\Inertia;
use Inertia\Response;

class AdminDashboardController extends Controller
{
    public function index(Request $request): Response
    {
        $paid = fn () => Order::where('payment_status', 'paid');
        $since = now()->subDays(30);

        // Montants convertis en FCFA (Countries::sqlToXaf) : les boutiques vendent dans plusieurs devises
        // Revenus Biolinko : frais client + commissions + frais de retrait + abonnements payés
        $revenue = fn ($from = null) => [
            'client_fees' => (float) $paid()->when($from, fn ($q) => $q->where('paid_at', '>=', $from))->sum(Countries::sqlToXaf('saas_margin')),
            'commissions' => (float) $paid()->when($from, fn ($q) => $q->where('paid_at', '>=', $from))->sum(Countries::sqlToXaf('commission_amount')),
            'withdrawal_fees' => (float) Withdrawal::where('status', 'completed')->when($from, fn ($q) => $q->where('processed_at', '>=', $from))->sum(Countries::sqlToXaf('fee')),
            'subscriptions' => (float) Subscription::where('payment_status', 'paid')->where(fn ($q) => $q->whereNull('payment_provider')->orWhereNotIn('payment_provider', ['simulation', 'admin']))
                ->when($from, fn ($q) => $q->where('updated_at', '>=', $from))->sum(Countries::sqlToXaf('amount')),
        ];

        // Ventes des 30 derniers jours, jour par jour
        $daily = $paid()->where('paid_at', '>=', $since)->get(['paid_at', 'total_client', 'currency'])
            ->groupBy(fn ($o) => $o->paid_at->toDateString())
            ->map(fn ($day) => $day->sum(fn ($o) => Countries::toXaf($o->total_client, $o->currency)));
        $chart = collect(range(29, 0))->map(fn ($i) => [
            'date' => now()->subDays($i)->toDateString(),
            'total' => (float) ($daily[now()->subDays($i)->toDateString()] ?? 0),
        ]);

        $underReview = Store::has('reports', '>=', OrderReport::REVIEW_THRESHOLD)->withCount('reports')->get(['id', 'name', 'slug']);

        return Inertia::render('Admin/Dashboard', [
            'metrics' => [
                'sellers' => User::where('role', 'seller')->orWhereNull('role')->count(),
                'new_sellers' => User::where(fn ($q) => $q->where('role', 'seller')->orWhereNull('role'))->where('created_at', '>=', $since)->count(),
                'stores_published' => Store::where('is_published', true)->count(),
                'stores' => Store::count(),
                'products' => Product::count(),
                'orders_paid' => $paid()->count(),
                'gmv' => (float) $paid()->sum(Countries::sqlToXaf('total_client')),
                'gmv_30' => (float) $paid()->where('paid_at', '>=', $since)->sum(Countries::sqlToXaf('total_client')),
                'orders_30' => $paid()->where('paid_at', '>=', $since)->count(),
            ],
            'revenue' => $revenue(),
            'revenue30' => $revenue($since),
            'chart' => $chart,
            'byCountry' => $this->byCountry($since),
            'planCounts' => [
                'starter' => User::where(fn ($q) => $q->where('role', 'seller')->orWhereNull('role'))->where(fn ($q) => $q->where('plan', 'starter')->orWhereNull('plan'))->count(),
                'pro' => User::where('plan', 'pro')->count(),
                'growth' => User::where('plan', 'growth')->count(),
                'business' => User::where('plan', 'business')->count(),
            ],
            'todo' => [
                'withdrawals' => Withdrawal::where('status', 'pending')->count(),
                'withdrawals_amount' => (float) Withdrawal::where('status', 'pending')->sum(Countries::sqlToXaf('amount')),
                'reports' => OrderReport::whereIn('status', ['open', 'answered'])->count(),
                'under_review' => $underReview,
                'unpublished' => Store::where('is_published', false)->count(),
            ],
            'recentStores' => Store::with('user:id,name,email,plan')->latest()->take(6)->get(['id', 'user_id', 'name', 'slug', 'country', 'is_published', 'created_at', 'logo_url']),
            'pendingWithdrawals' => Withdrawal::with('wallet.store:id,name,slug')->where('status', 'pending')->latest()->take(6)->get(),
        ]);
    }

    /**
     * Finances par pays, dans la devise du pays (jamais additionnées entre pays) :
     * boutiques, ventes, revenus Biolinko, soldes des vendeurs et retraits. Équivalent FCFA pour comparer.
     */
    private function byCountry($since): array
    {
        $country = "COALESCE(stores.country, 'CM')";
        $keyed = fn (Collection $rows) => $rows->keyBy('country');

        $stores = $keyed(Store::query()->selectRaw("{$country} as country, COUNT(*) as n, SUM(CASE WHEN is_published THEN 1 ELSE 0 END) as published")->groupByRaw($country)->get());
        $orders = $keyed(Order::query()->join('stores', 'stores.id', '=', 'orders.store_id')->where('orders.payment_status', 'paid')
            ->selectRaw("{$country} as country, COUNT(*) as n, SUM(orders.total_client) as gmv, SUM(orders.saas_margin) as client_fees, SUM(orders.commission_amount) as commissions,
                SUM(CASE WHEN orders.paid_at >= ? THEN orders.total_client ELSE 0 END) as gmv_30, SUM(CASE WHEN orders.paid_at >= ? THEN 1 ELSE 0 END) as n_30", [$since->toDateTimeString(), $since->toDateTimeString()])
            ->groupByRaw($country)->get());
        $wallets = $keyed(Wallet::query()->join('stores', 'stores.id', '=', 'wallets.store_id')
            ->selectRaw("{$country} as country, SUM(balance_available) as available, SUM(balance_pending) as pending, SUM(balance_held) as held")->groupByRaw($country)->get());
        $withdrawals = $keyed(Withdrawal::query()->join('wallets', 'wallets.id', '=', 'withdrawals.wallet_id')->join('stores', 'stores.id', '=', 'wallets.store_id')
            ->selectRaw("{$country} as country,
                SUM(CASE WHEN withdrawals.status = 'completed' THEN withdrawals.fee ELSE 0 END) as fees,
                SUM(CASE WHEN withdrawals.status = 'completed' THEN COALESCE(withdrawals.net_amount, withdrawals.amount) ELSE 0 END) as paid_out,
                SUM(CASE WHEN withdrawals.status = 'pending' THEN 1 ELSE 0 END) as pending_n,
                SUM(CASE WHEN withdrawals.status = 'pending' THEN withdrawals.amount ELSE 0 END) as pending_amount")
            ->groupByRaw($country)->get());
        $subscriptions = $keyed(Subscription::query()->join('stores', 'stores.user_id', '=', 'subscriptions.user_id')->where('subscriptions.payment_status', 'paid')
            ->where(fn ($q) => $q->whereNull('subscriptions.payment_provider')->orWhereNotIn('subscriptions.payment_provider', ['simulation', 'admin']))
            ->selectRaw("{$country} as country, SUM(subscriptions.amount) as amount")->groupByRaw($country)->get());

        $codes = collect(array_keys(Countries::enabled()))->merge($stores->keys())->unique();

        return $codes->map(function ($code) use ($stores, $orders, $wallets, $withdrawals, $subscriptions) {
            $c = (array) config('payments.countries.'.$code, []);
            $currency = $c['currency'] ?? 'XAF';
            $o = $orders[$code] ?? null;
            $w = $withdrawals[$code] ?? null;
            $revenue = [
                'commissions' => (float) ($o->commissions ?? 0),
                'client_fees' => (float) ($o->client_fees ?? 0),
                'withdrawal_fees' => (float) ($w->fees ?? 0),
                'subscriptions' => (float) ($subscriptions[$code]->amount ?? 0),
            ];
            $gmv = (float) ($o->gmv ?? 0);

            return [
                'code' => $code, 'name' => $c['name'] ?? $code, 'currency' => $currency,
                'stores' => (int) ($stores[$code]->n ?? 0), 'stores_published' => (int) ($stores[$code]->published ?? 0),
                'orders' => (int) ($o->n ?? 0), 'orders_30' => (int) ($o->n_30 ?? 0),
                'gmv' => $gmv, 'gmv_30' => (float) ($o->gmv_30 ?? 0),
                'revenue' => $revenue, 'revenue_total' => array_sum($revenue),
                'balances' => ['available' => (float) ($wallets[$code]->available ?? 0), 'pending' => (float) ($wallets[$code]->pending ?? 0), 'held' => (float) ($wallets[$code]->held ?? 0)],
                'paid_out' => (float) ($w->paid_out ?? 0),
                'withdrawals_pending' => ['count' => (int) ($w->pending_n ?? 0), 'amount' => (float) ($w->pending_amount ?? 0)],
                'gmv_xaf' => Countries::toXaf($gmv, $currency),
                'revenue_xaf' => Countries::toXaf(array_sum($revenue), $currency),
            ];
        })->sortByDesc(fn ($r) => [$r['gmv_xaf'], $r['stores']])->values()->all();
    }
}
