<?php

namespace App\Http\Controllers\Storefront;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\SmartLink;
use App\Models\Store;
use App\Models\StoreReport;
use App\Models\StoreSlugRedirect;
use App\Support\Seo;
use App\Support\StoreUrl;
use App\Support\TemplateStats;
use Illuminate\Http\Request;
use Inertia\Inertia;

class StorefrontController extends Controller
{
    /** Le vendeur a changé d'adresse : les liens déjà partagés mènent à la nouvelle (301, la recherche suit). */
    private function movedStore(string $slug, string $path = '')
    {
        $store = StoreSlugRedirect::where('old_slug', $slug)->first()?->store;
        if (! $store) {
            return null;
        }
        $query = request()->getQueryString();

        return redirect()->away(StoreUrl::home($store, $path).($query ? '?'.$query : ''), 301);
    }

    public function show(string $slug)
    {
        $store = Store::where('slug', $slug)
            ->with(['user', 'reviews' => function ($q) {
                $q->where('is_featured', true)->latest();
            }])
            ->first();

        // 1. Boutique inexistante (ou ancienne adresse d'une boutique qui en a changé)
        if (! $store) {
            return $this->movedStore($slug) ?? Inertia::render('Errors/StoreUnavailable', [
                'reason' => 'not_found',
                'slug' => $slug,
            ])->toResponse(request())->setStatusCode(404);
        }

        // Ancienne adresse biolinko.app/<nom> : la boutique vit sur <nom>.biolinko.store
        if ($redirect = StoreUrl::redirectFromApp(request(), $store)) {
            return $redirect;
        }

        // 2. Compte vendeur banni / suspendu
        if ($store->user && $store->user->is_banned) {
            return Inertia::render('Errors/StoreUnavailable', [
                'reason' => 'banned',
                'storeName' => $store->name,
                'slug' => $slug,
            ])->toResponse(request())->setStatusCode(403);
        }

        // 3. Boutique non publiée (privée / en brouillon)
        $isOwnerOrAdmin = auth()->check() && (auth()->id() === $store->user_id || (method_exists(auth()->user(), 'isAdmin') && auth()->user()->isAdmin()));
        if (! $store->is_published && ! $isOwnerOrAdmin) {
            return Inertia::render('Errors/StoreUnavailable', [
                'reason' => 'unpublished',
                'storeName' => $store->name,
                'slug' => $slug,
            ])->toResponse(request())->setStatusCode(403);
        }

        $products = $store->products()
            ->where('is_active', true)
            ->with('variants')
            ->latest()
            ->get()
            ->map(function ($product) {
                $pv = (float) $product->price_vendor;

                if ($product->promoActive()) {
                    $promoPv = (float) $product->promo_price;
                    $pb = $promoPv; // Promo Base Vendor Price
                    $originalPb = $pv; // Original Base Vendor Price
                    $savings = $originalPb - $pb;

                    $product->price_display = $pb;
                    $product->original_price_display = $originalPb;
                    $product->savings_display = $savings;
                    $product->discount_percentage = $originalPb > 0 ? round(($savings / $originalPb) * 100) : 0;
                } else {
                    $pb = $pv;
                    $product->price_display = $pb;
                    $product->original_price_display = null;
                    $product->savings_display = 0;
                    $product->discount_percentage = 0;
                }

                $tc = $pb + Order::clientFee($pb); // prix + frais de service client
                $product->price_client_total = $tc;
                $product->api_fee_unit = $tc - $pb;

                return $product;
            });

        // Packs affichés : actifs, non expirés et pas encore épuisés
        $activeSmartLinks = SmartLink::where('store_id', $store->id)
            ->where('is_active', true)
            ->latest()
            ->get()
            ->filter(fn ($link) => $link->isValid())
            ->values();

        if (empty($store->sections_json)) {
            $store->sections_json = Store::getDefaultSections();
        }

        // Mesures de lancement : une visite pour le template affiché (ni vendeur, ni aperçu, ni robot)
        if ($store->is_published && ! $isOwnerOrAdmin && ! request()->has('apercu') && ! TemplateStats::isBot(request()->userAgent())) {
            TemplateStats::hit($store, 'views');
        }

        // Aperçu d'une boutique non publiée : jamais indexé
        $meta = $store->is_published && ! $store->is_demo ? Seo::store($store, $products, $store->reviews) : Seo::noindex($store->name);

        return Inertia::render('Storefront/Boutique', [
            'store' => $store->forPublic(),
            'products' => $products,
            'activeSmartLinks' => $activeSmartLinks,
            'appUrl' => request()->getSchemeAndHttpHost() ?: config('app.url', 'http://localhost:8000'),
            'isPreview' => ! $store->is_published && $isOwnerOrAdmin,
            'seoTitle' => $meta['title'],
        ])->withViewData(['meta' => $meta]);
    }

    /** Un visiteur signale la boutique (fausse boutique, arnaque, produit interdit) à l'équipe Biolinko. */
    public function reportStore(Request $request, string $slug)
    {
        $store = Store::where('slug', $slug)->firstOrFail();

        // Champ piège : rempli uniquement par les robots
        if (filled($request->input('website'))) {
            return back()->with('success', 'Merci, votre signalement a été envoyé.');
        }

        $validated = $request->validate([
            'reason' => ['required', 'in:'.implode(',', array_keys(StoreReport::REASONS))],
            'message' => ['required', 'string', 'min:10', 'max:1500'],
            'contact' => ['nullable', 'string', 'max:120'],
        ], ['message.min' => 'Décrivez le problème en quelques mots (10 caractères minimum).']);

        StoreReport::create([
            'store_id' => $store->id,
            'reason' => $validated['reason'],
            'message' => $validated['message'],
            'contact' => ($validated['contact'] ?? null) ?: null,
            'ip_hash' => hash('sha256', $request->ip().config('app.key')),
        ]);

        return back()->with('success', 'Merci, votre signalement a été envoyé à l’équipe Biolinko.');
    }

    public function submitReview(Request $request, string $slug)
    {
        $store = Store::where('slug', $slug)->firstOrFail();

        $validated = $request->validate([
            'customer_name' => ['required', 'string', 'max:255'],
            'customer_phone' => ['nullable', 'string', 'max:50'],
            'customer_email' => ['nullable', 'string', 'max:255'],
            'customer_city' => ['nullable', 'string', 'max:255'],
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'comment' => ['required', 'string', 'max:1000'],
            'tracking_code' => ['nullable', 'string', 'max:100'],
            'product_id' => ['nullable', 'integer'],
        ]);

        $product = null;
        if (! empty($validated['product_id'])) {
            $product = $store->products()->where('id', $validated['product_id'])->where('is_active', true)->first();
            if (! $product) {
                return back()->withErrors(['product_id' => 'Ce produit n’est plus disponible.']);
            }
        }

        $customerPhone = $request->input('customer_phone');
        $customerEmail = $request->input('customer_email');
        $trackingCode = $request->input('tracking_code');

        $hasOrder = false;
        if ($trackingCode) {
            // Achat vérifié : commande payée de cette boutique, contenant ce produit pour un avis produit
            $hasOrder = Order::where('store_id', $store->id)
                ->where('tracking_code', $trackingCode)->paid()
                ->when($product, fn ($q) => $q->whereHas('items', fn ($i) => $i->where('product_id', $product->id)))
                ->exists();
        } elseif ($customerPhone) {
            $hasOrder = Order::where('store_id', $store->id)
                ->where('customer_phone', $customerPhone)
                ->exists();
        } elseif ($customerEmail) {
            $hasOrder = Order::where('store_id', $store->id)
                ->where('customer_email', $customerEmail)
                ->exists();
        }

        $reviewData = [
            'customer_name' => $validated['customer_name'],
            'customer_city' => $validated['customer_city'] ?? null,
            'rating' => $validated['rating'],
            'comment' => $validated['comment'],
            'is_verified' => $hasOrder, // acheteur vérifié uniquement s'il a déjà commandé
            'product_id' => $product?->id,
            'is_featured' => true,
        ];

        $store->reviews()->create($reviewData);

        return redirect()->back()->with('message', 'Merci ! Votre avis a été enregistré avec succès.');
    }

    public function showProduct(string $slug, string $product_slug)
    {
        $store = Store::where('slug', $slug)->with(['user', 'reviews'])->first();

        // 1. Boutique inexistante (ou ancienne adresse d'une boutique qui en a changé)
        if (! $store) {
            return $this->movedStore($slug, '/p/'.$product_slug) ?? Inertia::render('Errors/StoreUnavailable', [
                'reason' => 'not_found',
                'slug' => $slug,
            ])->toResponse(request())->setStatusCode(404);
        }

        if ($redirect = StoreUrl::redirectFromApp(request(), $store, '/p/'.$product_slug)) {
            return $redirect;
        }

        // 2. Compte vendeur banni / suspendu
        if ($store->user && $store->user->is_banned) {
            return Inertia::render('Errors/StoreUnavailable', [
                'reason' => 'banned',
                'storeName' => $store->name,
                'slug' => $slug,
            ])->toResponse(request())->setStatusCode(403);
        }

        // 3. Boutique non publiée
        $isOwnerOrAdmin = auth()->check() && (auth()->id() === $store->user_id || (method_exists(auth()->user(), 'isAdmin') && auth()->user()->isAdmin()));
        if (! $store->is_published && ! $isOwnerOrAdmin) {
            return Inertia::render('Errors/StoreUnavailable', [
                'reason' => 'unpublished',
                'storeName' => $store->name,
                'slug' => $slug,
            ])->toResponse(request())->setStatusCode(403);
        }

        // 4. Produit inexistant ou inactif
        $product = $store->products()
            ->where('slug', $product_slug)
            ->where('is_active', true)
            ->with('variants')
            ->first();

        if (! $product) {
            return Inertia::render('Errors/ProductUnavailable', [
                'store' => [
                    'name' => $store->name,
                    'slug' => $store->slug,
                    'logo_url' => $store->logo_url,
                ],
                'productSlug' => $product_slug,
            ])->toResponse(request())->setStatusCode(404);
        }

        $store->load(['products' => function ($q) {
            $q->where('is_active', true)->latest();
        }]);

        $store->products->transform(function ($p) {
            $pv = (float) $p->price_vendor;
            if ($p->promoActive()) {
                $p->price_display = (float) $p->promo_price;
            } else {
                $p->price_display = $pv;
            }

            return $p;
        });

        $pv = (float) $product->price_vendor;
        if ($product->promoActive()) {
            $promoPv = (float) $product->promo_price;
            $pb = $promoPv;
            $originalPb = $pv;
            $savings = $originalPb - $pb;

            $product->price_display = $pb;
            $product->original_price_display = $originalPb;
            $product->savings_display = $savings;
            $product->discount_percentage = $originalPb > 0 ? round(($savings / $originalPb) * 100) : 0;
        } else {
            $pb = $pv;
            $product->price_display = $pb;
            $product->original_price_display = null;
            $product->savings_display = 0;
            $product->discount_percentage = 0;
        }

        $tc = $pb + Order::clientFee($pb);
        $product->price_client_total = $tc;
        $product->api_fee_unit = $tc - $pb;

        $productReviews = $store->reviews()->where('product_id', $product->id)->where('is_featured', true)->latest()->take(30)
            ->get(['id', 'customer_name', 'customer_city', 'rating', 'comment', 'is_verified', 'created_at']);
        $rating = $productReviews->count() ? ['avg' => round($productReviews->avg('rating'), 1), 'count' => $productReviews->count()] : null;

        $meta = $store->is_published && ! $store->is_demo ? Seo::product($store, $product, $productReviews) : Seo::noindex($product->title);

        return Inertia::render('Storefront/[slug]', [
            'store' => $store->forPublic(),
            'product' => $product,
            'productReviews' => $productReviews,
            'rating' => $rating,
            'appUrl' => request()->getSchemeAndHttpHost() ?: config('app.url', 'http://localhost:8000'),
            'isPreview' => ! $store->is_published && $isOwnerOrAdmin,
            'seoTitle' => $meta['title'],
        ])->withViewData(['meta' => $meta]);
    }
}
