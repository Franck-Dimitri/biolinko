<?php

namespace App\Http\Controllers\Storefront;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\PromoCode;
use App\Models\SmartLink;
use App\Models\Store;
use App\Payments\Countries;
use App\Payments\Orders\OrderPayments;
use App\Payments\PaymentException;
use App\Services\Sales\OrderInvoiceService;
use App\Services\Sales\RecurringBaskets;
use App\Services\Whatsapp\WhatsappGatewayService;
use App\Support\BusinessTypes;
use App\Support\StoreUrl;
use App\Support\TemplateStats;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class CheckoutController extends Controller
{
    protected OrderPayments $orderPayments;

    protected OrderInvoiceService $invoiceService;

    protected WhatsappGatewayService $whatsappService;

    public function __construct(
        OrderPayments $orderPayments,
        OrderInvoiceService $invoiceService,
        WhatsappGatewayService $whatsappService
    ) {
        $this->orderPayments = $orderPayments;
        $this->invoiceService = $invoiceService;
        $this->whatsappService = $whatsappService;
    }

    public function lookupCustomer(Request $request): JsonResponse
    {
        // Pré-remplissage limité à un client qui a déjà commandé dans CETTE boutique, avec le numéro exact :
        // une recherche large exposait les coordonnées de n'importe quel client de la plateforme.
        $storeId = (int) $request->query('store_id');
        // Numéro lu selon le pays de la boutique
        $country = ($storeId ? Store::whereKey($storeId)->value('country') : null) ?: 'CM';
        try {
            $formatted = Countries::formatPhone($country, (string) $request->query('phone', ''));
        } catch (\InvalidArgumentException $e) {
            return response()->json(['found' => false]);
        }

        $customer = $storeId
            ? Customer::where('phone', $formatted)->whereHas('stores', fn ($q) => $q->where('stores.id', $storeId))->first()
            : null;

        if (! $customer) {
            return response()->json(['found' => false]);
        }

        return response()->json([
            'found' => true,
            'customer' => [
                'name' => $customer->name,
                'city' => $customer->city,
            ],
        ]);
    }

    /**
     * Vérifie un code promo depuis le panier. Le montant est recalculé côté serveur au paiement.
     */
    public function checkPromo(Request $request): JsonResponse
    {
        $data = $request->validate([
            'store_id' => ['required', 'integer'],
            'code' => ['required', 'string', 'max:30'],
            'subtotal' => ['required', 'numeric', 'min:0'],
        ]);

        $promo = PromoCode::where('store_id', $data['store_id'])->where('code', PromoCode::normalize($data['code']))->first();
        if (! $promo) {
            return response()->json(['valid' => false, 'message' => 'Ce code promo n’existe pas dans cette boutique.']);
        }

        [$discount, $error] = $promo->evaluate((float) $data['subtotal']);
        if ($error) {
            return response()->json(['valid' => false, 'message' => $error]);
        }

        return response()->json(['valid' => true, 'code' => $promo->code, 'label' => $promo->label(), 'discount' => $discount]);
    }

    public function checkStatus(Request $request, string $reference): JsonResponse
    {
        $order = Order::where('payment_reference', $reference)
            ->orWhere('tracking_code', $reference)
            ->first();

        if (! $order) {
            return response()->json(['status' => 'NOT_FOUND', 'paid' => false], 404);
        }

        $status = $this->orderPayments->refresh($order);

        if ($status === 'SUCCESS') {
            return response()->json([
                'status' => 'SUCCESS',
                'paid' => true,
                'tracking_code' => $order->tracking_code,
                // Un ajout après paiement ramène sur le suivi de la commande d'origine
                'redirect_url' => StoreUrl::track($order->parent ?? $order),
            ]);
        }

        if ($status === 'FAILED') {
            return response()->json([
                'status' => 'FAILED',
                'paid' => false,
                'message' => 'Le paiement Mobile Money n’a pas abouti. Vous pouvez réessayer.',
            ]);
        }

        return response()->json(['status' => 'PENDING', 'paid' => false]);
    }

    public function process(Request $request)
    {
        $validated = $request->validate([
            'store_id' => ['required', 'exists:stores,id'],
            'customer_name' => ['required', 'string', 'max:255'],
            'customer_phone' => ['required', 'string', 'max:50'],
            'customer_email' => ['nullable', 'email', 'max:255'],
            'customer_whatsapp' => ['nullable', 'string', 'max:50'],
            'delivery_address' => ['required', 'string', 'max:500'],
            'delivery_city' => ['nullable', 'string', 'max:120'],
            'smart_link_code' => ['nullable', 'string', 'exists:smart_links,code'],
            'notes' => ['nullable', 'string', 'max:500'],
            'operator' => ['nullable', 'string', 'in:MTN,ORANGE,mtn,orange'],
            'promo_code' => ['nullable', 'string', 'max:30'],
            'payment_mode' => ['nullable', 'in:full,deposit'],
            // La commande est créée, puis le client paie sur la page de paiement Biolinko
            'defer_payment' => ['nullable', 'boolean'],
            // Panier de la semaine (alimentation) : la commande revient chaque semaine
            'recurring' => ['nullable', 'boolean'],

            // Single-item checkout
            'product_id' => ['nullable', 'exists:products,id'],
            'variant_id' => ['nullable', 'exists:product_variants,id'],
            'quantity' => ['nullable', 'integer', 'min:1'],

            // Multi-item Cart Checkout
            'items' => ['nullable', 'array'],
            'items.*.product_id' => ['required_with:items', 'exists:products,id'],
            'items.*.variant_id' => ['nullable', 'exists:product_variants,id'],
            'items.*.quantity' => ['required_with:items', 'integer', 'min:1'],
            'items.*.customizations' => ['nullable', 'array', 'max:5'],
            'items.*.customizations.*.label' => ['required', 'string', 'max:60'],
            'items.*.customizations.*.value' => ['nullable', 'string', 'max:300'],

            // Produits sur commande : date (et créneau) souhaités par le client
            'desired_date' => ['nullable', 'date_format:Y-m-d'],
            'desired_slot' => ['nullable', 'in:'.implode(',', array_keys(BusinessTypes::SLOTS))],
        ]);

        $store = Store::with('user')->findOrFail($validated['store_id']);

        if (! $store->is_published || $store->user?->is_banned) {
            return response()->json(['error' => 'Cette boutique n’accepte pas de commandes pour le moment.'], 422);
        }

        // Numéro Mobile Money au format du pays de la boutique
        try {
            $formattedPhone = Countries::formatPhone($store->country ?: 'CM', $validated['customer_phone']);
        } catch (\InvalidArgumentException $e) {
            return response()->json(['error' => $e->getMessage(), 'errors' => ['customer_phone' => [$e->getMessage()]]], 422);
        }

        // Determine items
        // Pack (SmartLink) : les articles et le prix viennent du lien, pas du client
        $smartLink = null;
        if (! empty($validated['smart_link_code'])) {
            $smartLink = SmartLink::where('code', $validated['smart_link_code'])
                ->where('store_id', $store->id)
                ->first();

            if (! $smartLink || ! $smartLink->isValid()) {
                return response()->json(['error' => 'Ce lien de commande est expiré ou n\'est plus disponible.'], 422);
            }

            $validated['items'] = collect($smartLink->items)->map(fn ($it) => [
                'product_id' => $it['product_id'],
                'variant_id' => null,
                'quantity' => $it['quantity'],
            ])->all();
        }

        $checkoutItems = [];
        if (! empty($validated['items']) && count($validated['items']) > 0) {
            $checkoutItems = $validated['items'];
        } elseif (! empty($validated['product_id'])) {
            $checkoutItems[] = [
                'product_id' => $validated['product_id'],
                'variant_id' => $validated['variant_id'] ?? null,
                'quantity' => $validated['quantity'] ?? 1,
                'customizations' => [],
            ];
        } else {
            return back()->withErrors(['product_id' => 'Aucun article sélectionné pour la commande.']);
        }

        $priceVendorTotal = 0;
        $saasMarginTotal = 0;
        $apiFeeTotal = 0;
        $totalClient = 0;

        $preparedOrderItems = [];

        foreach ($checkoutItems as $item) {
            $product = Product::where('store_id', $store->id)
                ->where('id', $item['product_id'])
                ->where('is_active', true)
                ->first();

            if (! $product) {
                return response()->json(['error' => 'Un article de votre panier n’est plus disponible.'], 422);
            }

            $variant = null;
            if (! empty($item['variant_id'])) {
                $variant = ProductVariant::where('product_id', $product->id)
                    ->where('id', $item['variant_id'])
                    ->first();
            }

            $minQ = $smartLink ? 1 : ($product->min_order_quantity ?: 1);
            $quantity = max((int) $item['quantity'], $minQ);

            // Produit sur commande : pas de stock, mais une date, une capacité par jour et les précisions du client
            $customizations = [];
            // (un pack se commande tel quel : les précisions se règlent avec le vendeur)
            if ($product->customFields() && ! $smartLink) {
                [$customizations, $fieldError] = $this->customizationsFor($product, $item['customizations'] ?? []);
                if ($fieldError) {
                    return response()->json(['error' => $fieldError], 422);
                }
            }
            if ($product->isMadeToOrder()) {
                if ($scheduleError = $this->checkSchedule($product, $quantity, $validated['desired_date'] ?? null, (bool) $smartLink)) {
                    return response()->json(['error' => $scheduleError, 'errors' => ['desired_date' => [$scheduleError]]], 422);
                }
            }

            // Stock Check Enforcement
            if ($product->tracksStock() && $product->stock <= 0) {
                $errMsg = "Désolé, le produit '{$product->title}' est actuellement en rupture de stock (Stock Épuisé).";
                if ($request->wantsJson() || $request->header('X-Inertia')) {
                    return response()->json(['error' => $errMsg], 422);
                }

                return back()->withErrors(['product_id' => $errMsg]);
            }

            if ($product->tracksStock() && $quantity > $product->stock) {
                $errMsg = "Désolé, il ne reste que {$product->stock} article(s) disponible(s) en stock pour '{$product->title}'.";
                if ($request->wantsJson() || $request->header('X-Inertia')) {
                    return response()->json(['error' => $errMsg], 422);
                }

                return back()->withErrors(['quantity' => $errMsg]);
            }

            if ($variant && ! $product->needsConfirmation() && $variant->stock_quantity !== null && $quantity > (int) $variant->stock_quantity) {
                $errMsg = "Il ne reste que {$variant->stock_quantity} article(s) pour cette option de '{$product->title}'.";
                if ($request->wantsJson() || $request->header('X-Inertia')) {
                    return response()->json(['error' => $errMsg], 422);
                }

                return back()->withErrors(['quantity' => $errMsg]);
            }

            $currentPv = $product->promoActive()
                ? (float) $product->promo_price
                : (float) $product->price_vendor;

            if ($variant && (float) $variant->price > 0) {
                $currentPv = (float) $variant->price;
            }
            // Suppléments des choix du configurateur (ex. 12 parts +6 000 FCFA), recalculés ici
            $currentPv += (float) collect($customizations)->sum(fn ($c) => $c['price'] ?? 0);

            // Frais de service payés par le client (config payments.client_fee_percent)
            $saasMarginUnit = Order::clientFee($currentPv);
            $tcUnit = $currentPv + $saasMarginUnit;

            $itemVendorPrice = $currentPv * $quantity;
            $itemSaasMargin = $saasMarginUnit * $quantity;
            $itemApiFee = 0;
            $itemTotalClient = $tcUnit * $quantity;

            $priceVendorTotal += $itemVendorPrice;
            $saasMarginTotal += $itemSaasMargin;
            $apiFeeTotal += $itemApiFee;
            $totalClient += $itemTotalClient;

            $variantLabel = $variant ? trim(($variant->size ? "Taille: {$variant->size} " : '').($variant->color ? "Couleur: {$variant->color}" : '')) : null;

            $preparedOrderItems[] = [
                'product_id' => $product->id,
                'variant_id' => $variant ? $variant->id : null,
                'product_title' => $product->title,
                'variant_label' => $variantLabel,
                'customizations' => $customizations ?: null,
                'quantity' => $quantity,
                'unit_price_vendor' => $currentPv,
                'total_price_vendor' => $itemVendorPrice,
            ];
        }

        // Frais calculés sur le total, exactement comme le panier côté client
        $saasMarginTotal = Order::clientFee($priceVendorTotal);
        $totalClient = $priceVendorTotal + $saasMarginTotal;

        // Le pack a son propre prix (remise incluse)
        $goods = $smartLink ? (float) $smartLink->total_amount : $priceVendorTotal;

        // Code promo (pas sur les packs, déjà remisés)
        $promo = null;
        $discount = 0;
        if (! $smartLink && ! empty($validated['promo_code'])) {
            $promo = $store->promoCodes()->where('code', PromoCode::normalize($validated['promo_code']))->first();
            [$discount, $promoError] = $promo ? $promo->evaluate($goods) : [0, 'Ce code promo n’existe pas dans cette boutique.'];
            if ($promoError) {
                return response()->json(['error' => $promoError, 'errors' => ['promo_code' => [$promoError]]], 422);
            }
        }

        // WhatsApp du client (le vendeur le contacte pour la livraison) : par défaut le numéro Mobile Money
        try {
            $whatsapp = filled($validated['customer_whatsapp'] ?? null)
                ? Countries::formatPhone($store->country ?: 'CM', $validated['customer_whatsapp'])
                : $formattedPhone;
        } catch (\InvalidArgumentException $e) {
            $msg = 'Entrez un numéro WhatsApp valide (9 chiffres).';

            return response()->json(['error' => $msg, 'errors' => ['customer_whatsapp' => [$msg]]], 422);
        }

        $city = trim($validated['delivery_city'] ?? '') ?: $validated['delivery_address'];

        // Minimum de commande du vendeur (restaurants : souvent quelques milliers de FCFA)
        if ($store->min_order_amount && $goods < (float) $store->min_order_amount) {
            $msg = 'La commande minimum chez '.$store->name.' est de '.Countries::money($store->min_order_amount, $store->currency).'. Ajoutez un article.';

            return response()->json(['error' => $msg], 422);
        }

        $deliveryFee = $store->deliveryFeeFor($city, $goods - $discount);
        if ($deliveryFee === null) {
            return response()->json(['error' => "{$store->name} ne livre pas à {$city}. Choisissez une ville de livraison proposée."], 422);
        }

        // Ce que reçoit le vendeur (articles remisés + livraison) ; les frais de service s'ajoutent pour le client
        $priceVendorTotal = $goods - $discount + $deliveryFee;
        $saasMarginTotal = Order::clientFee($priceVendorTotal);
        $totalClient = $priceVendorTotal + $saasMarginTotal;

        $minOrder = Countries::minOrder($store->country ?: 'CM');
        if ($priceVendorTotal < $minOrder) {
            return response()->json(['error' => 'Le montant minimum d’une commande est de '.Countries::money($minOrder, $store->currency).'. Ajoutez un article ou augmentez la quantité.'], 422);
        }

        // Acompte : le client paie une partie en ligne, le reste en espèces au livreur
        $balanceDue = 0;
        if (($validated['payment_mode'] ?? 'full') === 'deposit' && $store->deposit_percent) {
            $deposit = Order::depositFor($priceVendorTotal, $store->deposit_percent, $minOrder);
            $balanceDue = $priceVendorTotal - $deposit;
            $saasMarginTotal = Order::clientFee($deposit);
            $totalClient = $deposit + $saasMarginTotal;
        }

        // 1. SAVE OR UPDATE CUSTOMER
        $customer = Customer::firstOrNew(['phone' => $formattedPhone]);
        $customer->name = $validated['customer_name'];
        if (! empty($validated['customer_email'])) {
            $customer->email = $validated['customer_email'];
        }
        $customer->whatsapp = $whatsapp;
        $customer->delivery_address = $validated['delivery_address'];
        $customer->city = $city;
        $customer->save();

        // 2. Rattache le client à la boutique (ses totaux sont mis à jour au paiement, voir Order::markAsPaid)
        if (! $store->customers()->where('customer_id', $customer->id)->exists()) {
            $store->customers()->attach($customer->id, ['total_orders_count' => 0, 'total_spent' => 0, 'last_order_at' => now()]);
        }

        $trackingCode = 'BLK-CMD-'.strtoupper(Str::random(10));

        $extraNotes = [];
        if (! empty($validated['notes'])) {
            $extraNotes[] = "Note: {$validated['notes']}";
        }

        $addressWithNotes = $validated['delivery_address'].(count($extraNotes) > 0 ? ' ('.implode(' | ', $extraNotes).')' : '');

        // Create Order with PENDING status for Mobile Money USSD
        $order = Order::create([
            'uuid' => (string) Str::uuid(),
            'tracking_code' => $trackingCode,
            'store_id' => $store->id,
            'smart_link_id' => $smartLink?->id,
            'customer_id' => $customer->id,
            'customer_name' => $validated['customer_name'],
            'customer_phone' => $formattedPhone,
            'customer_email' => $validated['customer_email'] ?? null,
            'customer_whatsapp' => $whatsapp,
            'city' => $city,
            'desired_date' => $validated['desired_date'] ?? null,
            'desired_slot' => $validated['desired_slot'] ?? null,
            'address_details' => $addressWithNotes,
            'price_vendor' => $priceVendorTotal,
            'subtotal' => $goods,
            'discount_amount' => $discount,
            'delivery_fee' => $deliveryFee,
            'promo_code_id' => $promo?->id,
            'promo_code' => $promo?->code,
            'balance_due' => $balanceDue,
            'saas_margin' => $saasMarginTotal,
            'api_fee' => $apiFeeTotal,
            'total_client' => $totalClient,
            'status' => 'pending',
            'payment_status' => 'pending',
            'payment_phone' => $formattedPhone,
            'currency' => $store->currency ?: 'XAF',
            'payment_country' => $store->country ?: 'CM',
            // Mesures de lancement : template affiché au moment de la commande
            'design_template' => TemplateStats::templateOf($store),
        ]);

        foreach ($preparedOrderItems as $itemData) {
            $order->items()->create($itemData);
        }

        if ($request->boolean('recurring') && ! $smartLink && RecurringBaskets::eligible($store)) {
            app(RecurringBaskets::class)->prepare($order, $checkoutItems);
        }

        // Notify Customer & Vendor via WhatsApp that order has been initiated
        try {
            $this->whatsappService->notifyOrderPlaced($order);
        } catch (\Exception $e) {
            Log::warning('WhatsApp notifyOrderPlaced failed', ['order_id' => $order->id, 'err' => $e->getMessage()]);
        }

        // Article à vérifier chez le fournisseur : rien à payer avant la réponse du vendeur
        if ($order->requestAvailability()) {
            return response()->json([
                'success' => true,
                'availability_requested' => true,
                'tracking_code' => $order->tracking_code,
                'payment_url' => StoreUrl::track($order),
            ]);
        }

        // Page de paiement Biolinko : le client y choisit son moyen de paiement et son numéro
        if ($request->boolean('defer_payment')) {
            return response()->json([
                'success' => true,
                'tracking_code' => $order->tracking_code,
                'payment_url' => StoreUrl::payment($order),
            ]);
        }

        // Demande de paiement Mobile Money sur le téléphone du client (agrégateur configuré)
        try {
            $payment = $this->orderPayments->start($order, $formattedPhone, $validated['operator'] ?? null);
        } catch (PaymentException|\InvalidArgumentException $e) {
            Log::warning('Checkout payment start failed', ['order_id' => $order->id, 'err' => $e->getMessage()]);
            $order->update(['status' => 'cancelled', 'payment_status' => 'failed']);

            return response()->json(['success' => false, 'error' => $e->getMessage()], 422);
        } catch (\Throwable $e) {
            report($e);
            $order->update(['status' => 'cancelled', 'payment_status' => 'failed']);

            return response()->json(['success' => false, 'error' => 'La demande de paiement n’a pas pu être envoyée. Réessayez dans un instant.'], 422);
        }

        return response()->json(['success' => true, 'requires_ussd' => true] + $payment);
    }

    /**
     * Réponses du client aux champs du produit (message sur le gâteau, mensurations…), vérifiées.
     *
     * @return array{0: array<int, array{label: string, value: string}>, 1: ?string}
     */
    private function customizationsFor(Product $product, array $given): array
    {
        $answers = collect($given)->mapWithKeys(fn ($c) => [trim((string) ($c['label'] ?? '')) => trim((string) ($c['value'] ?? ''))]);
        $out = [];
        foreach ($product->customFields() as $field) {
            $value = mb_substr((string) ($answers[$field['label']] ?? ''), 0, 300);
            if ($value === '') {
                if (! empty($field['required'])) {
                    return [[], "Précisez « {$field['label']} » pour « {$product->title} »."];
                }

                continue;
            }
            $price = 0;
            if (($field['type'] ?? 'text') === 'select') {
                $index = array_search($value, $field['options'] ?? [], true);
                if ($index === false) {
                    return [[], "Choix invalide pour « {$field['label']} » (« {$product->title} »)."];
                }
                $price = (int) ($field['prices'][$index] ?? 0);
            }
            $out[] = ['label' => $field['label'], 'value' => $value] + ($price > 0 ? ['price' => $price] : []);
        }

        return [$out, null];
    }

    /** Date souhaitée pour un produit sur commande : après le délai de préparation, dans la capacité du jour. */
    private function checkSchedule(Product $product, int $quantity, ?string $date, bool $fromPack): ?string
    {
        if (! $date) {
            // Un pack se règle avec le vendeur ; une commande du panier doit indiquer sa date
            return $fromPack ? null : "Choisissez la date souhaitée pour « {$product->title} ».";
        }

        $day = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
        $earliest = now()->addHours((int) $product->lead_time_hours);
        if ($day->lt($earliest)) {
            return "« {$product->title} » demande un délai de préparation : choisissez une date à partir du ".$earliest->locale('fr')->translatedFormat('j F').'.';
        }

        if ($product->daily_capacity) {
            $booked = OrderItem::where('product_id', $product->id)
                ->whereHas('order', fn ($q) => $q->whereDate('desired_date', $date)->where(fn ($q) => $q->where('payment_status', 'paid')
                    ->orWhere(fn ($q) => $q->where('payment_status', 'pending')->where('created_at', '>', now()->subMinutes(30)))))
                ->sum('quantity');
            if ($booked + $quantity > $product->daily_capacity) {
                return "Plus de place pour « {$product->title} » le ".$day->locale('fr')->translatedFormat('j F').' : choisissez une autre date.';
            }
        }

        return null;
    }
}
