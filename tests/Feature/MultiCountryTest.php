<?php

use App\Models\Order;
use App\Models\PilotApplication;
use App\Models\Store;
use App\Models\Subscription;
use App\Models\User;
use App\Models\Wallet;
use App\Payments\Countries;
use App\Payments\Gateways\TestGateway;
use App\Payments\PaymentManager;
use App\Payments\Subscriptions\SubscriptionPayments;
use App\Payments\Subscriptions\SubscriptionRenewals;
use App\Support\OpeningHours;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;

function registerIn(array $overrides = []): TestResponse
{
    return test()->post('/register', $overrides + [
        'name' => 'Ama Mensah', 'store_name' => 'Ama Bakes', 'store_slug' => 'ama-bakes',
        'email' => 'ama@example.com', 'password' => 'password123', 'password_confirmation' => 'password123',
        'phone_whatsapp' => '0244123456', 'country' => 'GH', 'terms' => '1',
    ]);
}

test('les 11 pays Mercy Pay sont ouverts et partagés avec les pages', function () {
    expect(array_keys(Countries::enabled()))->toBe(['CM', 'CG', 'BJ', 'CI', 'SN', 'CD', 'RW', 'SL', 'UG', 'ZM', 'GH']);

    $this->get('/register')->assertInertia(fn ($page) => $page->has('countries', 11)->where('countries.10.code', 'GH')->where('countries.10.dial', '233'));
});

test('un vendeur du Ghana s’inscrit : boutique en GHS et numéro +233', function () {
    registerIn()->assertRedirect(route('verification.notice'));

    $user = User::where('email', 'ama@example.com')->firstOrFail();
    $store = Store::where('user_id', $user->id)->firstOrFail();
    expect($user->phone_whatsapp)->toBe('+233244123456')
        ->and($store->country)->toBe('GH')
        ->and($store->currency)->toBe('GHS')
        ->and(Wallet::where('store_id', $store->id)->exists())->toBeTrue();
});

test('sans pays envoyé (ancien formulaire), l’inscription reste au Cameroun', function () {
    registerIn(['country' => null, 'phone_whatsapp' => '677445566'])->assertRedirect(route('verification.notice'));

    $store = User::where('email', 'ama@example.com')->firstOrFail()->store;
    expect($store->country)->toBe('CM')->and($store->currency)->toBe('XAF');
});

test('un pays non couvert ou un numéro d’un autre pays est refusé', function () {
    registerIn(['country' => 'FR'])->assertSessionHasErrors('country');
    registerIn(['country' => 'BJ', 'phone_whatsapp' => '677445566', 'email' => 'b@example.com'])->assertSessionHasErrors('phone_whatsapp');
    expect(User::count())->toBe(0);
});

test('l’équipe crée une boutique au Sénégal pour un vendeur', function () {
    $admin = User::factory()->create(['role' => 'admin']);

    $this->actingAs($admin)->post(route('admin.users.managed.store'), [
        'name' => 'Fatou Diop', 'email' => 'fatou@example.com', 'country' => 'SN', 'phone_whatsapp' => '77 123 45 67',
        'store_name' => 'Chez Fatou', 'store_slug' => 'chez-fatou', 'business_type' => 'patisserie', 'pilot' => false,
    ])->assertSessionHasNoErrors();

    $user = User::where('email', 'fatou@example.com')->firstOrFail();
    expect($user->phone_whatsapp)->toBe('+221771234567')
        ->and($user->store->country)->toBe('SN')
        ->and($user->store->currency)->toBe('XOF');
});

test('les prix des formules et les montants suivent la devise du vendeur', function () {
    $gh = User::factory()->create(['plan' => 'starter']);
    Store::create(['user_id' => $gh->id, 'name' => 'G', 'slug' => 'g', 'country' => 'GH', 'currency' => 'GHS']);
    $cm = User::factory()->create(['plan' => 'starter']);
    Store::create(['user_id' => $cm->id, 'name' => 'C', 'slug' => 'c']);

    expect($gh->localPlanPrice('growth'))->toBe(175)
        ->and($cm->localPlanPrice('growth'))->toBe(7000)
        ->and(SubscriptionRenewals::cyclePrice('pro', 12, $gh))->toBe((int) round(60 * 12 * 0.85))
        ->and(Countries::money(62.5, 'GHS'))->toBe('62,50 GH₵')
        ->and(Countries::money(7000, 'XAF'))->toBe('7 000 FCFA')
        ->and(Countries::minWithdrawal('RW'))->toBe(2300);

    $this->actingAs($gh)->get(route('seller.subscriptions.index'))
        ->assertInertia(fn ($page) => $page->where('planPrices.growth', 175)->where('currency', 'GHS')->where('storeCountry', 'GH'));
});

test('le paiement d’un abonnement part dans la devise et le pays du vendeur', function () {
    $user = User::factory()->create(['plan' => 'starter']);
    Store::create(['user_id' => $user->id, 'name' => 'R', 'slug' => 'r', 'country' => 'RW', 'currency' => 'RWF']);
    $sub = Subscription::create(['user_id' => $user->id, 'plan' => 'growth', 'billing_cycle' => 1, 'amount' => 16000, 'payment_status' => 'pending']);

    $sent = null;
    $gateway = Mockery::mock(TestGateway::class)->makePartial();
    $gateway->shouldReceive('deposit')->once()->andReturnUsing(function ($payment) use (&$sent) {
        $sent = $payment;

        return ['reference' => $payment['reference'], 'status' => 'PENDING', 'operator' => 'MTN', 'transaction_id' => 't', 'message' => ''];
    });
    $manager = Mockery::mock(PaymentManager::class);
    $manager->shouldReceive('driver')->andReturn($gateway);

    (new SubscriptionPayments($manager))->start($sub, '250781234567', 'MTN', 'RW');

    expect($sent['currency'])->toBe('RWF')->and($sent['country'])->toBe('RW')->and($sent['amount'])->toBe(16000);
});

test('le paiement sur le solde annonce les montants dans la devise du vendeur', function () {
    Mail::fake();
    $user = User::factory()->create(['plan' => 'starter']);
    $store = Store::create(['user_id' => $user->id, 'name' => 'U', 'slug' => 'u', 'country' => 'UG', 'currency' => 'UGX']);
    Wallet::create(['store_id' => $store->id, 'balance_available' => 50000, 'balance_pending' => 0]);

    $this->actingAs($user)->postJson(route('seller.subscriptions.subscribe'), ['plan' => 'growth', 'method' => 'wallet', 'cycle' => 1])
        ->assertOk()->assertJsonPath('paid', true);

    expect((float) Wallet::where('store_id', $store->id)->value('balance_available'))->toBe(8000.0)
        ->and(Subscription::where('user_id', $user->id)->value('amount'))->toEqual(42000);
});

test('les totaux admin additionnent des FCFA, pas des devises mélangées', function () {
    $owner = User::factory()->create(['role' => 'seller']);
    $store = $owner->ensureStore('ama-bakes', 'Ama Bakes', 'GH');
    $order = fn (string $ref, float $total, string $currency) => Order::create(['tracking_code' => $ref, 'store_id' => $store->id,
        'customer_name' => 'Kofi', 'customer_phone' => '233244123456', 'city' => 'Accra', 'address_details' => 'Osu',
        'price_vendor' => $total, 'saas_margin' => 0, 'api_fee' => 0, 'total_client' => $total, 'currency' => $currency,
        'status' => 'delivered', 'payment_status' => 'paid']);
    $order('BLK-GH1', 100, 'GHS');
    $order('BLK-CM1', 5000, 'XAF');

    expect(Countries::toXaf(100, 'GHS'))->toEqual(4000.0)
        ->and((float) Order::sum(Countries::sqlToXaf('total_client')))->toEqual(9000.0);

    $wallet = Wallet::firstOrCreate(['store_id' => $store->id]);
    expect($wallet->withdrawals()->create(['amount' => 50, 'operator' => 'MTN', 'phone_number' => '233244123456', 'status' => 'pending'])->currency)->toBe('GHS')
        ->and(Subscription::create(['user_id' => $owner->id, 'plan' => 'pro', 'amount' => 60, 'status' => 'pending'])->currency)->toBe('GHS');
});

test('la page d’accueil donne les tarifs de chaque pays dans sa devise', function () {
    $this->get('/')->assertInertia(fn ($page) => $page->where('countries.10.code', 'GH')
        ->where('countries.10.plan_prices.growth', 175)->where('countries.0.plan_prices.growth', 7000));
});

test('le programme pilote accepte un numéro d’un autre pays couvert', function () {
    $this->post(route('site.pilot.store'), [
        'name' => 'Kofi', 'business_name' => 'Kofi Wear', 'country' => 'GH', 'phone_whatsapp' => '0244123456',
        'city' => 'Accra', 'category' => 'vêtements',
    ])->assertSessionHasNoErrors();

    expect(PilotApplication::first()->phone_whatsapp)->toBe('+233244123456');
});

test('les horaires d’ouverture suivent le fuseau du pays de la boutique', function () {
    $schedule = array_fill_keys(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], ['open' => '09:00', 'close' => '18:00']);
    $now = Carbon::parse('2026-12-14 17:30:00', 'UTC'); // 18 h 30 à Douala, 17 h 30 à Accra

    expect(OpeningHours::status($schedule, $now, Countries::timezone('CM'))['open'])->toBeFalse()
        ->and(OpeningHours::status($schedule, $now, Countries::timezone('GH'))['open'])->toBeTrue();
});

test('les textes de paiement citent les opérateurs du pays de la boutique', function () {
    expect(Countries::operatorsText('CM'))->toBe('MTN MoMo et Orange Money')
        ->and(Countries::operatorsText('GH'))->toBe('MTN MoMo, Telecel Cash et AirtelTigo Money')
        ->and(Countries::operatorsText('SL'))->toBe('Orange Money');
});

test('le tableau de bord admin sépare les finances de chaque pays dans sa devise', function () {
    $admin = User::factory()->create(['role' => 'admin']);
    $gh = User::factory()->create(['role' => 'seller'])->ensureStore('accra-shop', 'Accra Shop', 'GH');
    $cm = User::factory()->create(['role' => 'seller'])->ensureStore('douala-shop', 'Douala Shop', 'CM');
    $sale = fn ($store, $ref, $total, $currency) => Order::create(['tracking_code' => $ref, 'store_id' => $store->id, 'customer_name' => 'Client',
        'customer_phone' => '237699887766', 'city' => 'Ville', 'address_details' => 'Rue', 'price_vendor' => $total, 'saas_margin' => 0, 'api_fee' => 0,
        'commission_amount' => $total / 10, 'total_client' => $total, 'currency' => $currency, 'status' => 'delivered', 'payment_status' => 'paid', 'paid_at' => now()]);
    $sale($gh, 'BLK-GH2', 200, 'GHS');
    $sale($cm, 'BLK-CM2', 300000, 'XAF');
    Wallet::firstOrCreate(['store_id' => $gh->id])->update(['balance_available' => 150]);

    $this->actingAs($admin)->get(route('admin.dashboard'))->assertInertia(fn ($page) => $page
        ->where('byCountry.0.code', 'CM')->where('byCountry.0.currency', 'XAF')->where('byCountry.0.balance', 30000)->has('byCountry.0.spark', 30)
        ->where('byCountry.0.spark.29.total', 300000)
        ->where('byCountry.1.code', 'GH')->where('byCountry.1.currency', 'GHS')->where('byCountry.1.balance', 20)
        ->where('byCountry.2.stores', 0));

    $this->actingAs($admin)->get(route('admin.countries.show', 'gh'))->assertInertia(fn ($page) => $page->component('Admin/Countries/Show')
        ->where('country.code', 'GH')->where('country.gmv', 200)->where('country.balances.available', 150)
        ->has('sales', 1)->where('sales.0.tracking_code', 'BLK-GH2')->has('stores', 1)->where('stores.0.name', 'Accra Shop')->missing('stores.0.hero_title')
        ->where('chart.29.total', 200));

    $this->actingAs($admin)->get('/admin/pays/fr')->assertNotFound();
    $this->actingAs(User::factory()->create(['role' => 'seller']))->get(route('admin.countries.show', 'gh'))->assertRedirect();
});
