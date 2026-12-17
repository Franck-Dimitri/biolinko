<?php

use App\Jobs\SendPush;
use App\Mail\AvailabilityAnswerMail;
use App\Models\Order;
use App\Models\Product;
use App\Models\PushSubscription;
use App\Models\Store;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;

beforeEach(function () {
    Mail::fake();
    $this->seller = User::factory()->create(['role' => 'seller', 'phone_whatsapp' => '+237690000000']);
    $this->store = Store::create(['user_id' => $this->seller->id, 'name' => 'Chez Awa', 'slug' => 'chez-awa', 'is_published' => true]);
    Wallet::create(['store_id' => $this->store->id]);
    $this->product = Product::create(['store_id' => $this->store->id, 'title' => 'Sac cuir', 'slug' => 'sac', 'price_vendor' => 15000, 'stock' => 0, 'fulfillment' => 'to_confirm', 'is_active' => true]);
});

function ask($test): Order
{
    $res = $test->postJson(route('checkout.process'), ['store_id' => $test->store->id, 'customer_name' => 'Jean Mbarga', 'customer_phone' => '690123456', 'customer_email' => 'jean@example.com',
        'delivery_address' => 'Akwa', 'delivery_city' => 'Douala', 'defer_payment' => true, 'items' => [['product_id' => $test->product->id, 'quantity' => 1]]])->assertOk();
    $order = Order::latest('id')->first();
    expect($res->json('availability_requested'))->toBeTrue()->and($res->json('payment_url'))->toContain('/track/'.$order->tracking_code)->not->toContain('paiement');

    return $order;
}

test('un article à confirmer se demande sans payer, et le vendeur est prévenu', function () {
    Queue::fake([SendPush::class]);
    config(['services.webpush.public_key' => 'a', 'services.webpush.private_key' => 'b']);
    PushSubscription::create(['user_id' => $this->seller->id, 'endpoint' => 'https://fcm.googleapis.com/x', 'endpoint_hash' => 'h', 'public_key' => 'a', 'auth_token' => 'b']);
    $order = ask($this);

    expect($order->availability)->toBe('requested')->and($order->isRecoverable())->toBeFalse();
    Queue::assertPushed(SendPush::class, fn ($j) => $j->message['title'] === 'Est-ce disponible ?');
    $this->postJson(route('order.pay', $order->tracking_code), ['phone' => '690123456'])->assertStatus(422);
    $this->get(route('order.payment', $order->tracking_code))->assertRedirect();
});

test('confirmé : le client reçoit son lien et a 24 h pour payer', function () {
    $order = ask($this);
    $this->actingAs($this->seller)->patch(route('orders.availability', $order), ['available' => true])->assertSessionHasNoErrors();

    $order->refresh();
    expect($order->availability)->toBe('confirmed')->and($order->isRecoverable())->toBeTrue()->and(Order::recoverable()->count())->toBe(1);
    Mail::assertSent(AvailabilityAnswerMail::class, 'jean@example.com');
    (new AvailabilityAnswerMail($order))->assertSeeInHtml('Payer ma commande')->assertSeeInHtml('Sac cuir');
    $this->get(route('order.payment', $order->tracking_code))->assertOk();

    $this->travel(25)->hours();
    expect($order->fresh()->isRecoverable())->toBeFalse()->and(Order::recoverable()->count())->toBe(0);
    $this->artisan('orders:expire-unpaid');
    expect($order->fresh()->only(['availability', 'status']))->toBe(['availability' => 'expired', 'status' => 'cancelled']);
});

test('indisponible : demande close, rien à payer, une seule réponse possible', function () {
    $order = ask($this);
    $this->actingAs($this->seller)->patch(route('orders.availability', $order), ['available' => false]);
    expect($order->fresh()->availability)->toBe('refused')->and($order->fresh()->isRecoverable())->toBeFalse();
    (new AvailabilityAnswerMail($order->fresh()))->assertSeeInHtml('Vous n’avez rien payé');

    $this->patch(route('orders.availability', $order), ['available' => true])->assertSessionHasErrors('status');
    expect($order->fresh()->availability)->toBe('refused');
});

test('un autre vendeur ne peut pas répondre, et sans réponse la demande expire après 48 h', function () {
    $order = ask($this);
    $other = User::factory()->create(['role' => 'seller', 'phone_whatsapp' => '+237690000001']);
    Store::create(['user_id' => $other->id, 'name' => 'Autre', 'slug' => 'autre-boutique']);
    $this->actingAs($other)->patch(route('orders.availability', $order), ['available' => true])->assertForbidden();

    $this->travel(30)->hours();
    $this->artisan('orders:expire-unpaid');
    expect($order->fresh()->availability)->toBe('requested');
    $this->travel(20)->hours();
    $this->artisan('orders:expire-unpaid');
    expect($order->fresh()->availability)->toBe('expired');
});

test('un article en stock se paie toujours directement', function () {
    $this->product->update(['fulfillment' => 'stock', 'stock' => 3]);
    $res = $this->postJson(route('checkout.process'), ['store_id' => $this->store->id, 'customer_name' => 'Jean', 'customer_phone' => '690123456', 'delivery_address' => 'Akwa', 'delivery_city' => 'Douala',
        'defer_payment' => true, 'items' => [['product_id' => $this->product->id, 'quantity' => 1]]])->assertOk();
    expect($res->json('availability_requested'))->toBeNull()->and(Order::sole()->availability)->toBeNull();
});

test('le vendeur enregistre un produit à confirmer, sans stock', function () {
    $this->actingAs($this->seller)->post(route('products.store'), ['title' => 'Montre', 'price_vendor' => 20000, 'stock' => 0, 'min_order_quantity' => 1, 'fulfillment' => 'to_confirm', 'is_active' => true])->assertSessionHasNoErrors();
    expect(Product::where('title', 'Montre')->sole()->needsConfirmation())->toBeTrue();
});
