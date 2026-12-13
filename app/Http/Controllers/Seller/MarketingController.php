<?php

namespace App\Http\Controllers\Seller;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\SmartLink;
use App\Support\SeoCache;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class MarketingController extends Controller
{
    /**
     * Espace de pilotage : indicateurs des 30 derniers jours et actions de croissance.
     */
    public function index(Request $request): Response
    {
        $user = $request->user();
        $store = $user->store;
        abort_unless($store, 404);

        $since = now()->subDays(30);
        $before = now()->subDays(60);

        $orders = Order::where('store_id', $store->id)->where('is_manual', false)->where('created_at', '>=', $before)->get();
        $current = $orders->where('created_at', '>=', $since);
        $previous = $orders->where('created_at', '<', $since);

        $revenue = (float) $current->where('payment_status', 'paid')->sum('price_vendor');
        $previousRevenue = (float) $previous->where('payment_status', 'paid')->sum('price_vendor');
        $paidCount = $current->where('payment_status', 'paid')->count();
        // Mêmes paniers que l'onglet « Paniers à relancer » (non payés ou paiement échoué, moins de 7 jours)
        $pending = Order::where('store_id', $store->id)->recoverable()->get();

        $topProducts = OrderItem::select('product_title', DB::raw('SUM(quantity) as qty'), DB::raw('SUM(total_price_vendor) as revenue'))
            ->whereHas('order', fn ($q) => $q->where('store_id', $store->id)->paid()->where('created_at', '>=', $since))
            ->groupBy('product_title')->orderByDesc('revenue')->limit(5)->get();

        $customers = $store->customers()->get();
        $smartLinks = SmartLink::where('store_id', $store->id)->get();
        $quota = $user->getWhatsappCampaignsQuota();

        return Inertia::render('Seller/Marketing/Index', [
            'store' => $store,
            'user' => [
                'plan' => $user->effectivePlan(),
                'has_marketing' => $user->hasPlan('pro'),
            ],
            'stats' => [
                'revenue' => $revenue,
                'revenue_trend' => $previousRevenue > 0 ? round((($revenue - $previousRevenue) / $previousRevenue) * 100) : null,
                'orders' => $current->count(),
                'paid_orders' => $paidCount,
                'conversion' => $current->count() ? round(($paidCount / $current->count()) * 100) : 0,
                'average_basket' => $paidCount ? round($revenue / $paidCount) : 0,
                'abandoned_count' => $pending->count(),
                'abandoned_value' => (float) $pending->sum('price_vendor'),
                'customers' => $customers->count(),
                'repeat_customers' => $customers->filter(fn ($c) => $c->pivot->total_orders_count >= 2)->count(),
                'active_promos' => Product::where('store_id', $store->id)->where('is_promo', true)->count(),
                'products' => Product::where('store_id', $store->id)->count(),
                'active_packs' => $smartLinks->where('is_active', true)->count(),
                'pack_views' => (int) $smartLinks->sum('views_count'),
                'pack_sales' => (int) $smartLinks->sum('sales_count'),
                'campaigns_used' => $user->getUsedWhatsappCampaignsThisMonthCount(),
                'campaigns_quota' => $quota['max_campaigns_per_month'],
            ],
            'topProducts' => $topProducts,
            'seo' => [
                'seo_title' => $store->seo_title ?? '',
                'seo_description' => $store->seo_description ?? '',
                'indexed_products' => Product::where('store_id', $store->id)->where('is_active', true)->count(),
                'missing_category' => Product::where('store_id', $store->id)->where('is_active', true)->whereNull('category')->count(),
                'short_description' => Product::where('store_id', $store->id)->where('is_active', true)
                    ->where(fn ($q) => $q->whereNull('description')->orWhereRaw('LENGTH(description) < 80'))->count(),
                'missing_photo' => Product::where('store_id', $store->id)->where('is_active', true)->whereNull('image_url')
                    ->where(fn ($q) => $q->whereNull('images')->orWhereRaw("CAST(images AS TEXT) = '[]'"))->count(), // colonne json : pas de « = » direct sous PostgreSQL
                'reviews' => $store->reviews()->where('is_featured', true)->count(),
                'published' => (bool) $store->is_published,
                // Recherche locale (« pâtisserie à Douala ») et assistants IA : où, quand, quoi
                'has_place' => filled($store->city_location) && filled($store->location_address),
                'has_hours' => collect($store->opening_schedule ?: [])->filter()->isNotEmpty(),
                'has_about' => mb_strlen(trim(strip_tags((string) ($store->description ?: $store->about_text)))) >= 80,
            ],
            'marketing' => [
                'facebook_pixel_id' => $store->facebook_pixel_id ?? '',
                'tiktok_pixel_id' => $store->tiktok_pixel_id ?? '',
                'google_analytics_id' => $store->google_analytics_id ?? '',
            ],
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $user = $request->user();

        if (! $user->hasPlan('pro')) {
            return redirect()->route('seller.subscriptions.index')->with('warning', 'Le module Marketing & Pixels nécessite au minimum le Plan Pro.');
        }

        $validated = $request->validate([
            'facebook_pixel_id' => ['nullable', 'regex:/^\d{6,20}$/'],
            'tiktok_pixel_id' => ['nullable', 'regex:/^[A-Za-z0-9]{8,30}$/'],
            'google_analytics_id' => ['nullable', 'regex:/^(G|AW)-[A-Za-z0-9]{4,20}$/i'],
        ], [
            'facebook_pixel_id.regex' => 'L’identifiant du pixel Meta ne contient que des chiffres (ex. 123456789012345).',
            'tiktok_pixel_id.regex' => 'L’identifiant du pixel TikTok ne contient que des lettres et des chiffres (ex. C4ABCD123EFG).',
            'google_analytics_id.regex' => 'L’identifiant Google commence par G- (ex. G-AB12CD34EF).',
        ]);

        $store = $user->store;
        if ($store) {
            $store->update($validated);
        }

        return redirect()->back()->with('success', 'Paramètres marketing et pixels mis à jour avec succès.');
    }

    /** Titre et description de la boutique sur Google : ouvert à tous les plans. */
    public function updateSeo(Request $request): RedirectResponse
    {
        $store = $request->user()->store;
        abort_unless($store, 404);

        $data = $request->validate([
            'seo_title' => ['nullable', 'string', 'max:70'],
            'seo_description' => ['nullable', 'string', 'max:170'],
        ]);
        $store->update(array_map(fn ($v) => filled($v) ? trim($v) : null, $data));
        SeoCache::forget($store->slug);

        return back()->with('success', 'Référencement de la boutique enregistré.');
    }
}
