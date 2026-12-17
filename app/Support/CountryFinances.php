<?php

namespace App\Support;

use App\Models\Order;
use App\Models\Store;
use App\Models\Subscription;
use App\Models\Wallet;
use App\Models\Withdrawal;
use App\Payments\Countries;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Finances de l'administration, pays par pays, toujours dans la devise du pays.
 */
class CountryFinances
{
    /** Tableau de bord : par pays, le solde Biolinko et la courbe des ventes des 30 derniers jours. */
    public static function summary(): array
    {
        $since = now()->subDays(29)->startOfDay();
        $spark = static::daily($since);

        return collect(static::rows($since))->map(fn ($r) => [
            'code' => $r['code'], 'name' => $r['name'], 'currency' => $r['currency'], 'stores' => $r['stores'], 'orders' => $r['orders'],
            'balance' => $r['revenue_total'], 'gmv_30' => $r['gmv_30'], 'pending_withdrawals' => $r['withdrawals_pending']['count'],
            'spark' => static::series($spark[$r['code']] ?? collect(), $since),
        ])->all();
    }

    /** Page du pays : chiffres détaillés, courbe, dernières ventes, retraits et boutiques. */
    public static function detail(string $code): array
    {
        $since = now()->subDays(29)->startOfDay();
        $row = collect(static::rows($since))->firstWhere('code', $code);
        $inCountry = fn ($q) => $code === 'CM'
            ? $q->where(fn ($w) => $w->where('country', 'CM')->orWhereNull('country'))
            : $q->where('country', $code);

        return [
            'country' => $row,
            'chart' => static::series(static::daily($since)[$code] ?? collect(), $since),
            'sales' => Order::real()->with('store:id,name,slug,user_id')->whereHas('store', $inCountry)->where('payment_status', 'paid')->latest('paid_at')->take(12)
                ->get(['id', 'store_id', 'tracking_code', 'customer_name', 'total_client', 'saas_margin', 'commission_amount', 'currency', 'paid_at', 'status']),
            'withdrawals' => Withdrawal::with('wallet.store:id,name,user_id')->whereHas('wallet.store', $inCountry)->latest()->take(10)
                ->get(['id', 'wallet_id', 'amount', 'fee', 'currency', 'operator', 'status', 'created_at', 'processed_at']),
            // select() avant withSum : sinon withSum ajoute stores.* et toutes les colonnes partent
            'stores' => Store::query()->select(['id', 'user_id', 'name', 'slug', 'city_location', 'is_published', 'logo_url'])->tap($inCountry)->with('user:id,name')
                ->withSum(['orders as sales' => fn ($q) => $q->real()->where('payment_status', 'paid')], 'total_client')
                ->withCount(['orders as orders_paid' => fn ($q) => $q->real()->where('payment_status', 'paid')])
                ->orderByDesc('sales')->take(12)->get(),
        ];
    }

    /** Ventes payées par pays et par jour depuis $since. */
    private static function daily(Carbon $since): Collection
    {
        return Order::query()->real()->join('stores', 'stores.id', '=', 'orders.store_id')->where('orders.payment_status', 'paid')->where('orders.paid_at', '>=', $since)
            ->selectRaw("COALESCE(stores.country, 'CM') as country, DATE(orders.paid_at) as day, SUM(orders.total_client) as total")
            ->groupByRaw("COALESCE(stores.country, 'CM'), DATE(orders.paid_at)")->get()
            ->groupBy('country')->map(fn ($days) => $days->mapWithKeys(fn ($d) => [substr((string) $d->day, 0, 10) => (float) $d->total]));
    }

    /** 30 points, un par jour (0 les jours sans vente). */
    private static function series(Collection $byDay, Carbon $since): array
    {
        return collect(range(0, 29))->map(fn ($i) => [
            'date' => $date = $since->copy()->addDays($i)->toDateString(),
            'total' => (float) ($byDay[$date] ?? 0),
        ])->all();
    }

    /**
     * Finances par pays, dans la devise du pays (jamais additionnées entre pays) :
     * boutiques, ventes, revenus Biolinko, soldes des vendeurs et retraits. Équivalent FCFA pour comparer.
     */
    public static function rows(Carbon $since): array
    {
        $country = "COALESCE(stores.country, 'CM')";
        $keyed = fn (Collection $rows) => $rows->keyBy('country');

        $stores = $keyed(Store::query()->selectRaw("{$country} as country, COUNT(*) as n, SUM(CASE WHEN is_published THEN 1 ELSE 0 END) as published")->groupByRaw($country)->get());
        $orders = $keyed(Order::query()->real()->join('stores', 'stores.id', '=', 'orders.store_id')->where('orders.payment_status', 'paid')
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
