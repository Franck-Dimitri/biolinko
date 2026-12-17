<?php

use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Models\Wallet;
use App\Payments\Orders\OrderPayments;
use App\Payments\Orders\OrderRefunds;
use App\Payments\PaymentException;

beforeEach(function () {
    $this->seller = User::factory()->create(['role' => 'seller', 'email_verified_at' => now(), 'plan' => 'growth', 'subscription_expires_at' => now()->addYear()]);
    $this->seller->ensureStore();
    $this->store = $this->seller->refresh()->store;
    $this->real = Product::create(['store_id' => $this->store->id, 'title' => 'Vrai produit', 'slug' => 'vrai', 'price_vendor' => 5000, 'stock' => 3, 'is_active' => true]);
    Wallet::where('store_id', $this->store->id)->update(['balance_available' => 900]);
    $this->artisan('boutique:demo', ['slug' => $this->store->slug])->assertSuccessful();
    $this->store->refresh();
});

it('remplit la boutique sans toucher au vrai portefeuille ni aux vrais produits', function () {
    expect($this->store->is_demo)->toBeTrue()->and($this->store->orders()->count())->toBe(26)
        ->and((float) Wallet::where('store_id', $this->store->id)->value('balance_available'))->toBe(900.0)
        ->and(Product::whereKey($this->real->id)->exists())->toBeTrue();
    $this->artisan('funds:release');
    expect((float) Wallet::where('store_id', $this->store->id)->value('balance_available'))->toBe(900.0);
    $this->artisan('boutique:demo', ['slug' => $this->store->slug])->assertSuccessful();
    expect($this->store->orders()->count())->toBe(26);
});

it('refuse paiement, remboursement et retrait de l’argent fictif', function () {
    $paid = $this->store->orders()->where('payment_status', 'paid')->first();
    $real = Order::create(['store_id' => $this->store->id, 'tracking_code' => 'BLK-VRAI-1', 'customer_name' => 'A', 'customer_phone' => '+237690000001', 'city' => 'Douala', 'address_details' => 'Akwa', 'subtotal' => 5000, 'saas_margin' => 0, 'api_fee' => 200, 'price_vendor' => 5000, 'total_client' => 5200, 'payment_status' => 'pending', 'status' => 'pending']);
    expect(fn () => app(OrderPayments::class)->start($real, '690000001'))->toThrow(PaymentException::class, 'démonstration')
        ->and(fn () => app(OrderRefunds::class)->refund($paid, 1000, 'test', $this->seller))->toThrow(PaymentException::class)
        ->and($this->store->orders()->where('payment_status', 'pending')->first()->markAsPaid())->toBeFalse();
    $this->actingAs($this->seller)->post(route('wallet.withdraw'), ['amount' => 50000, 'phone_number' => '690000001', 'operator' => 'ORANGE'])->assertSessionHasErrors();
    $this->assertDatabaseCount('withdrawals', 0);
});

it('reste hors des chiffres de l’administration et des moteurs de recherche', function () {
    expect(Order::real()->count())->toBe(0);
    $this->actingAs(User::factory()->create(['role' => 'admin', 'email_verified_at' => now()]))
        ->get(route('admin.dashboard'))->assertInertia(fn ($p) => $p->where('metrics.orders_paid', 0));
    $this->get('/boutique/'.$this->store->slug);
    expect($this->get('/sitemap-boutiques.xml')->getContent())->not->toContain($this->store->slug);
});

it('affiche les pages du vendeur avec les données', function () {
    foreach (['seller.dashboard', 'orders.index', 'seller.wallet.index', 'products.index', 'customers.index'] as $name) {
        $this->actingAs(User::find($this->seller->id))->get(route($name))->assertOk();
    }
});

it('retire la démonstration', function () {
    $this->artisan('boutique:demo', ['slug' => $this->store->slug, '--retirer' => true])->assertSuccessful();
    expect($this->store->refresh()->is_demo)->toBeFalse()->and($this->store->orders()->count())->toBe(0)
        ->and($this->store->products()->pluck('title')->all())->toBe(['Vrai produit']);
});

it('laisse modifier un produit quand le stock est déjà au-dessus de la limite', function () {
    $s = User::factory()->create(['role' => 'seller', 'email_verified_at' => now(), 'plan' => 'starter']);
    $s->ensureStore();
    $store = $s->refresh()->store;
    $p = fn ($slug, $stock) => Product::create(['store_id' => $store->id, 'title' => $slug, 'slug' => $slug, 'price_vendor' => 5000, 'stock' => $stock, 'is_active' => true]);
    $p('a', 75);
    $b = $p('b', 10);
    $send = fn ($stock) => $this->actingAs($s)->from('/')->put(route('products.update', $b->id), ['title' => 'Nouveau nom', 'price_vendor' => 5000, 'stock' => $stock]);
    $send(10)->assertSessionHasNoErrors();
    expect($b->refresh()->title)->toBe('Nouveau nom');
    $send(11)->assertSessionHasErrors('limite');
    expect(strlen(session('errors')->first('limite')))->toBeLessThan(70);
});
