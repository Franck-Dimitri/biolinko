<?php

namespace App\Http\Controllers\Seller;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Support\BusinessTypes;
use App\Support\ImageUpload;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{
    public function index(Request $request): Response
    {
        $store = $request->user()->store;

        $products = $store->products()
            ->with('variants')
            ->latest()
            ->get();

        // Stats Metrics
        $totalProducts = $products->count();
        $totalStockValue = $products->sum(function ($p) {
            return (float) $p->price_vendor * (int) $p->stock;
        });
        // Les produits sur commande n'ont pas de stock
        $lowStockCount = $products->filter(fn ($p) => ! $p->example_of && $p->tracksStock() && (int) $p->stock <= 3)->count();

        $topProduct = $products->sortByDesc('stock')->first();

        return Inertia::render('Products/Index', [
            'store' => $store,
            'products' => $products,
            'metrics' => [
                'totalProducts' => $totalProducts,
                'totalStockValue' => $totalStockValue,
                'lowStockCount' => $lowStockCount,
                'topProduct' => $topProduct,
            ],
            'planLimits' => [
                'max_products' => $request->user()->getPlanMaxProducts(),
                'max_stock' => $request->user()->getPlanMaxStock(),
                'max_images' => $request->user()->getPlanMaxImagesPerProduct(),
                'plan' => $request->user()->effectivePlan(),
            ],
            // Modèle de l'activité : type de produit et champs suggérés à la création
            'template' => BusinessTypes::get($store->business_type),
            'leadTimes' => BusinessTypes::LEAD_TIMES,
            'appUrl' => request()->getSchemeAndHttpHost() ?: config('app.url', 'http://localhost:8000'),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $user = $request->user();
        $store = $user->store;
        $userPlan = $user->effectivePlan();

        // Limites du plan : nombre de produits et stock cumulé (voir User::PLAN_LIMITS)
        $quotaError = $this->checkStockAndProductQuotas($user, $store, (int) $request->input('stock', 0));
        if ($quotaError) {
            return redirect()->back()->withErrors([
                'limite' => $quotaError,
            ]);
        }

        if ($request->input('promo_price') === '') {
            $request->merge(['promo_price' => null]);
        }
        if ($request->input('promo_start_at') === '') {
            $request->merge(['promo_start_at' => null]);
        }
        if ($request->input('promo_end_at') === '') {
            $request->merge(['promo_end_at' => null]);
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'category' => ['nullable', 'string', 'max:60'],
            'seo_title' => ['nullable', 'string', 'max:70'],
            'seo_description' => ['nullable', 'string', 'max:170'],
            'price_vendor' => ['required', 'numeric', 'min:1'],
            'stock' => ['required', 'integer', 'min:0'],
            'min_order_quantity' => ['required', 'integer', 'min:1'],
            'is_promo' => ['nullable', 'boolean'],
            'promo_price' => ['nullable', 'numeric', 'min:0'],
            'promo_start_at' => ['nullable', 'date'],
            'promo_end_at' => ['nullable', 'date'],
            'is_active' => ['nullable', 'boolean'],
            'image_file' => ['nullable', 'image', 'max:5120'],
            'images_files' => ['nullable', 'array'],
            'images_files.*' => ['nullable', 'image', 'max:5120'],
            'image_url_input' => ['nullable', 'string'],
            'variants' => ['nullable', 'array'],
        ]);

        if ($request->boolean('is_promo') && $userPlan === 'starter') {
            return redirect()->back()->withErrors([
                'title' => 'La mise en promotion des produits est réservée aux abonnements PRO, GROWTH et BUSINESS. Passez au plan Pro pour activer les promotions.',
            ]);
        }

        $filledVariants = array_filter($validated['variants'] ?? [], fn ($v) => ! empty($v['name']) || ! empty($v['size']) || ! empty($v['color']));
        if ($userPlan === 'starter' && count($filledVariants) > 1) {
            return redirect()->back()->withErrors([
                'limite' => 'Starter : 1 variante par produit.',
            ]);
        }

        $maxImages = $user->getPlanMaxImagesPerProduct();
        $imagePaths = [];

        if ($request->hasFile('images_files')) {
            foreach ($request->file('images_files') as $file) {
                if ($file && count($imagePaths) < $maxImages) {
                    $path = ImageUpload::store($file, 'products');
                    $imagePaths[] = '/storage/'.$path;
                }
            }
        } elseif ($request->hasFile('image_file')) {
            $path = ImageUpload::store($request->file('image_file'), 'products');
            $imagePaths[] = '/storage/'.$path;
        }

        if (! empty($validated['image_url_input'])) {
            $imagePaths[] = $validated['image_url_input'];
        }

        // Sans photo : la vitrine affiche un emplacement neutre, jamais l'image d'un autre produit

        $slug = Str::slug($validated['title']).'-'.Str::random(4);

        $fulfillment = $this->fulfillmentData($request);

        $product = $store->products()->create($fulfillment + [
            'title' => $validated['title'],
            'slug' => $slug,
            'description' => $validated['description'] ?? null,
            'category' => filled($validated['category'] ?? null) ? trim($validated['category']) : null,
            'seo_title' => $validated['seo_title'] ?? null,
            'seo_description' => $validated['seo_description'] ?? null,
            'price_vendor' => $validated['price_vendor'],
            'stock' => $validated['stock'],
            'min_order_quantity' => $validated['min_order_quantity'] ?? 1,
            'is_promo' => $request->boolean('is_promo'),
            'promo_price' => $validated['promo_price'] ?? null,
            'promo_start_at' => $validated['promo_start_at'] ?? null,
            'promo_end_at' => $validated['promo_end_at'] ?? null,
            'is_active' => $request->boolean('is_active', true),
            'image_url' => $imagePaths[0] ?? null,
            'images' => $imagePaths,
        ]);

        if (! empty($validated['variants'])) {
            $validVariants = array_filter($validated['variants'], function ($v) {
                return ! empty($v['name']) || ! empty($v['size']) || ! empty($v['color']);
            });

            foreach ($validVariants as $v) {
                $product->variants()->create([
                    'name' => $v['name'] ?? null,
                    'size' => $v['size'] ?? null,
                    'color' => $v['color'] ?? null,
                    'price' => ! empty($v['price']) ? (float) $v['price'] : null,
                    'stock_quantity' => isset($v['stock_quantity']) ? (int) $v['stock_quantity'] : 10,
                ]);
            }
        }

        return redirect()->back()->with('message', 'Produit créé avec succès !');
    }

    public function update(Request $request, Product $product): RedirectResponse
    {
        $store = $request->user()->store;
        if ($product->store_id !== $store->id) {
            abort(403);
        }

        // Convert empty string inputs to null for optional fields
        if ($request->input('promo_price') === '') {
            $request->merge(['promo_price' => null]);
        }
        if ($request->input('promo_start_at') === '') {
            $request->merge(['promo_start_at' => null]);
        }
        if ($request->input('promo_end_at') === '') {
            $request->merge(['promo_end_at' => null]);
        }

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'category' => ['nullable', 'string', 'max:60'],
            'seo_title' => ['nullable', 'string', 'max:70'],
            'seo_description' => ['nullable', 'string', 'max:170'],
            'price_vendor' => ['sometimes', 'required', 'numeric', 'min:1'],
            'stock' => ['sometimes', 'required', 'integer', 'min:0'],
            'min_order_quantity' => ['nullable', 'integer', 'min:1'],
            'is_promo' => ['nullable', 'boolean'],
            'promo_price' => ['nullable', 'numeric', 'min:0'],
            'promo_start_at' => ['nullable', 'date'],
            'promo_end_at' => ['nullable', 'date'],
            'is_active' => ['sometimes', 'nullable', 'boolean'],
            'image_file' => ['nullable', 'image', 'max:5120'],
            'images_files' => ['nullable', 'array'],
            'images_files.*' => ['nullable', 'image', 'max:5120'],
            'variants' => ['nullable', 'array'],
        ]);

        $userPlan = $request->user()->effectivePlan();
        if ($request->boolean('is_promo') && $userPlan === 'starter') {
            return redirect()->back()->withErrors([
                'title' => 'La mise en promotion des produits est réservée aux abonnements PRO, GROWTH et BUSINESS. Passez au plan Pro pour activer les promotions.',
            ]);
        }

        $filledVariants = array_filter((array) $request->input('variants', []), fn ($v) => ! empty($v['name']) || ! empty($v['size']) || ! empty($v['color']));
        if ($userPlan === 'starter' && count($filledVariants) > 1) {
            return redirect()->back()->withErrors([
                'limite' => 'Starter : 1 variante par produit.',
            ]);
        }

        // Photos : celles que le vendeur garde (kept_images), puis les nouvelles, dans la limite du plan
        $imagesTouched = $request->has('kept_images') || $request->hasFile('images_files');
        $current = $product->images ?? [];
        $kept = $request->has('kept_images')
            ? array_values(array_intersect((array) $request->input('kept_images', []), $current))
            : $current;
        $maxImages = $request->user()->getPlanMaxImagesPerProduct();
        $imagePaths = array_slice($kept, 0, $maxImages);

        if ($request->hasFile('images_files')) {
            foreach ($request->file('images_files') as $file) {
                if ($file && count($imagePaths) < $maxImages) {
                    $imagePaths[] = '/storage/'.ImageUpload::store($file, 'products');
                }
            }
        }

        $updateData = [];

        if ($request->has('is_promo')) {
            $updateData['is_promo'] = $request->boolean('is_promo');
        }

        if (array_key_exists('promo_price', $validated)) {
            $updateData['promo_price'] = $validated['promo_price'];
        }
        if (array_key_exists('promo_start_at', $validated)) {
            $updateData['promo_start_at'] = $validated['promo_start_at'];
        }
        if (array_key_exists('promo_end_at', $validated)) {
            $updateData['promo_end_at'] = $validated['promo_end_at'];
        }
        if (array_key_exists('min_order_quantity', $validated)) {
            $updateData['min_order_quantity'] = $validated['min_order_quantity'];
        }

        if (array_key_exists('title', $validated)) {
            $updateData['title'] = $validated['title'];
        }
        foreach (['category', 'seo_title', 'seo_description'] as $field) {
            if (array_key_exists($field, $validated)) {
                $updateData[$field] = filled($validated[$field]) ? trim($validated[$field]) : null;
            }
        }
        if (array_key_exists('description', $validated)) {
            $updateData['description'] = $validated['description'];
        }
        if (array_key_exists('price_vendor', $validated)) {
            $updateData['price_vendor'] = $validated['price_vendor'];
        }
        if (array_key_exists('stock', $validated)) {
            $quotaError = $this->checkStockAndProductQuotas($request->user(), $store, (int) $validated['stock'], $product->id);
            if ($quotaError) {
                return redirect()->back()->withErrors([
                    'limite' => $quotaError,
                ]);
            }
            $updateData['stock'] = $validated['stock'];
        }
        if (array_key_exists('is_active', $validated)) {
            $updateData['is_active'] = (bool) $validated['is_active'];
        }

        if ($imagesTouched) {
            $updateData['image_url'] = $imagePaths[0] ?? null;
            $updateData['images'] = $imagePaths;
        }

        // Exemple retouché par le vendeur : il devient un vrai produit (compte pour la publication)
        $updateData['example_of'] = null;

        $product->update($updateData + $this->fulfillmentData($request));

        // Sync Variants
        if ($request->has('variants')) {
            $existingIds = [];
            $variantsData = $request->input('variants', []);
            if (is_array($variantsData)) {
                foreach ($variantsData as $v) {
                    if (empty($v['name']) && empty($v['size']) && empty($v['color'])) {
                        continue;
                    }
                    if (! empty($v['id'])) {
                        $variant = $product->variants()->find($v['id']);
                        if ($variant) {
                            $variant->update([
                                'name' => $v['name'] ?? null,
                                'size' => $v['size'] ?? null,
                                'color' => $v['color'] ?? null,
                                'price' => ! empty($v['price']) ? (float) $v['price'] : null,
                                'stock_quantity' => isset($v['stock_quantity']) ? (int) $v['stock_quantity'] : 10,
                            ]);
                            $existingIds[] = $variant->id;
                        }
                    } else {
                        $newVar = $product->variants()->create([
                            'name' => $v['name'] ?? null,
                            'size' => $v['size'] ?? null,
                            'color' => $v['color'] ?? null,
                            'price' => ! empty($v['price']) ? (float) $v['price'] : null,
                            'stock_quantity' => isset($v['stock_quantity']) ? (int) $v['stock_quantity'] : 10,
                        ]);
                        $existingIds[] = $newVar->id;
                    }
                }
            }
            $product->variants()->whereNotIn('id', $existingIds)->delete();
        }

        return redirect()->back()->with('message', 'Produit mis à jour avec succès !');
    }

    public function destroy(Request $request, Product $product): RedirectResponse
    {
        $store = $request->user()->store;
        if ($product->store_id !== $store->id) {
            abort(403);
        }

        $product->delete();

        return redirect()->back()->with('message', 'Produit supprimé !');
    }

    /** Retire d'un coup tous les produits d'exemple ajoutés à la création de la boutique. */
    public function destroyExamples(Request $request): RedirectResponse
    {
        $count = $request->user()->store->products()->whereNotNull('example_of')->get()->each->delete()->count();

        return redirect()->back()->with('success', $count > 1 ? "{$count} produits d’exemple supprimés." : 'Produit d’exemple supprimé.');
    }

    /**
     * Check product count and total stock quotas per subscription plan.
     */
    protected function checkStockAndProductQuotas($user, $store, int $addedStock, ?int $existingProductId = null): ?string
    {
        $userPlan = $user->effectivePlan();
        $maxProducts = $user->getPlanMaxProducts();
        $maxStock = $user->getPlanMaxStock();

        // Check product count limit if creating a new product
        // Les produits d'exemple ne comptent pas dans la limite du plan
        if (! $existingProductId && $store->products()->whereNull('example_of')->count() >= $maxProducts) {
            return "Limite atteinte : {$maxProducts} produits en ".ucfirst($userPlan).'.';
        }

        // Un vendeur déjà au-dessus de sa limite peut toujours modifier un produit sans augmenter son stock
        if ($existingProductId && $addedStock <= (int) $store->products()->whereKey($existingProductId)->value('stock')) {
            return null;
        }

        // Calculate current total stock across all store products
        $currentStockQuery = $store->products();
        if ($existingProductId) {
            $currentStockQuery->where('id', '!=', $existingProductId);
        }
        $currentTotalStock = (int) $currentStockQuery->sum('stock');
        $projectedTotalStock = $currentTotalStock + $addedStock;

        if ($projectedTotalStock > $maxStock) {
            $left = max(0, $maxStock - $currentTotalStock);

            return $left > 0 ? "Stock trop élevé : {$left} articles possibles en ".ucfirst($userPlan).'.' : "Limite atteinte : {$maxStock} articles en stock en ".ucfirst($userPlan).'.';
        }

        return null;
    }

    /**
     * Type de produit : en stock, ou sur commande (pâtisserie, couture, prestation…) avec délai de préparation,
     * capacité par jour et champs que le client remplit (message sur le gâteau, mensurations…).
     */
    private function fulfillmentData(Request $request): array
    {
        $v = $request->validate([
            'fulfillment' => ['nullable', 'in:stock,made_to_order,to_confirm'],
            'lead_time_hours' => ['nullable', 'integer', 'min:0', 'max:720'],
            'daily_capacity' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'custom_fields' => ['nullable', 'array', 'max:5'],
            'custom_fields.*.label' => ['required', 'string', 'max:60'],
            'custom_fields.*.type' => ['required', 'in:text,select'],
            'custom_fields.*.required' => ['nullable', 'boolean'],
            'custom_fields.*.options' => ['nullable', 'array', 'max:12'],
            'custom_fields.*.options.*' => ['nullable', 'string', 'max:40'],
            // Supplément de prix de chaque choix (configurateur : « 12 parts +6000 »)
            'custom_fields.*.prices' => ['nullable', 'array', 'max:12'],
            'custom_fields.*.prices.*' => ['nullable', 'integer', 'min:0', 'max:10000000'],
            'duration_minutes' => ['nullable', 'integer', 'min:5', 'max:1440'],
            'specs' => ['nullable', 'array', 'max:12'],
            'specs.*.label' => ['nullable', 'string', 'max:40'],
            'specs.*.value' => ['nullable', 'string', 'max:120'],
        ], ['custom_fields.max' => '5 champs personnalisés au maximum.', 'custom_fields.*.label.required' => 'Donnez un nom à chaque champ.', 'specs.max' => '12 caractéristiques au maximum.']);

        // Caractéristiques (électronique) ou composition (santé, beauté) : lignes « libellé : valeur »
        $specs = [];
        if ($request->has('specs')) {
            $rows = collect($v['specs'] ?? [])->map(fn ($r) => ['label' => trim((string) ($r['label'] ?? '')), 'value' => trim((string) ($r['value'] ?? ''))])
                ->filter(fn ($r) => $r['label'] !== '' && $r['value'] !== '')->values()->all();
            $specs = ['specs' => $rows ?: null];
        }

        if (! $request->has('fulfillment')) {
            return $specs;
        }

        $madeToOrder = ($v['fulfillment'] ?? 'stock') === 'made_to_order';
        $fields = collect($v['custom_fields'] ?? [])->map(function ($f) {
            // Choix et suppléments restent alignés : on filtre les choix vides ensemble
            $pairs = $f['type'] === 'select'
                ? collect($f['options'] ?? [])->map(fn ($o, $i) => [trim((string) $o), (int) ($f['prices'][$i] ?? 0)])->filter(fn ($p) => $p[0] !== '')->values()
                : collect();
            $field = ['label' => trim($f['label']), 'type' => $f['type'], 'required' => (bool) ($f['required'] ?? false), 'options' => $pairs->pluck(0)->all()];
            if ($pairs->contains(fn ($p) => $p[1] > 0)) {
                $field['prices'] = $pairs->pluck(1)->all();
            }

            return $field;
        })->filter(fn ($f) => $f['type'] !== 'select' || count($f['options']) >= 2)->values()->all();

        return [
            'fulfillment' => $v['fulfillment'] ?? 'stock',
            'lead_time_hours' => $madeToOrder ? (int) ($v['lead_time_hours'] ?? 0) : null,
            'daily_capacity' => $madeToOrder ? ($v['daily_capacity'] ?? null) : null,
            'custom_fields' => $fields ?: null,
            'duration_minutes' => $madeToOrder ? ($v['duration_minutes'] ?? null) : null,
        ] + $specs;
    }
}
