<?php

use App\Http\Controllers\Seller\PushSubscriptionController;
use App\Jobs\SendPush;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\PushSubscription;
use App\Models\SellerVerification;
use App\Models\Store;
use App\Models\User;
use App\Models\Wallet;
use App\Models\Withdrawal;
use App\Support\ManagedAccount;
use App\Support\Push;
use GuzzleHttp\Client;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Middleware;
use GuzzleHttp\Psr7\Request;
use GuzzleHttp\Psr7\Response;
use Illuminate\Support\Facades\Queue;
use Minishlink\WebPush\MessageSentReport;
use Minishlink\WebPush\VAPID;
use Minishlink\WebPush\WebPush;

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/appareil-1';

beforeEach(function () {
    config(['services.webpush.public_key' => 'cle-publique', 'services.webpush.private_key' => 'cle-privee']);
    Queue::fake([SendPush::class]);
    $this->seller = User::factory()->create(['role' => 'seller', 'phone_whatsapp' => '+237690000000']);
    $this->store = Store::create(['user_id' => $this->seller->id, 'name' => 'Chez Awa', 'slug' => 'chez-awa', 'is_published' => true]);
    $this->wallet = Wallet::create(['store_id' => $this->store->id]);
    $this->body = ['endpoint' => ENDPOINT, 'keys' => ['p256dh' => 'abc', 'auth' => 'def']];
    $this->device = fn (User $u, string $endpoint = ENDPOINT) => PushSubscription::create(['user_id' => $u->id, 'endpoint' => $endpoint, 'endpoint_hash' => PushSubscription::hashOf($endpoint), 'public_key' => 'a', 'auth_token' => 'b']);
});

function paidOrder($test, int $stock, int $qty): Order
{
    $product = Product::create(['store_id' => $test->store->id, 'title' => 'Robe wax', 'slug' => 'robe', 'price_vendor' => 5000, 'stock' => $stock, 'is_active' => true]);
    $order = Order::create(['store_id' => $test->store->id, 'tracking_code' => 'BLK-PUSH-1', 'customer_name' => 'Jean', 'customer_phone' => '690123456', 'city' => 'Douala', 'price_vendor' => 5000 * $qty,
        'total_client' => 5000 * $qty, 'saas_margin' => 0, 'api_fee' => 0, 'payment_status' => 'pending', 'status' => 'pending']);
    OrderItem::create(['order_id' => $order->id, 'product_id' => $product->id, 'product_title' => 'Robe wax', 'quantity' => $qty, 'unit_price_vendor' => 5000, 'total_price_vendor' => 5000 * $qty]);
    $order->markAsPaid();

    return $order;
}

$tags = fn () => Queue::pushed(SendPush::class)->map(fn ($j) => $j->message['tag'])->all();

test('un vendeur inscrit son téléphone ; s’il change de compte, l’ancien ne reçoit plus rien dessus', function () {
    $this->actingAs($this->seller)->postJson(route('seller.push.store'), $this->body)->assertNoContent();
    expect(PushSubscription::sole()->user_id)->toBe($this->seller->id);

    $other = User::factory()->create(['role' => 'seller', 'phone_whatsapp' => '+237690000001']);
    $this->actingAs($other)->postJson(route('seller.push.store'), $this->body)->assertNoContent();
    expect(PushSubscription::sole()->user_id)->toBe($other->id);

    // Un autre vendeur ne peut pas retirer cet appareil
    $this->actingAs($this->seller)->deleteJson(route('seller.push.destroy'), ['endpoint' => ENDPOINT]);
    expect(PushSubscription::count())->toBe(1);
});

test('seules les adresses des services de notification sont acceptées', function () {
    foreach (['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.pirate.com/x', 'https://pirate.com/push.apple.com/'] as $url) {
        $this->actingAs($this->seller)->postJson(route('seller.push.store'), ['endpoint' => $url] + $this->body)->assertUnprocessable();
    }
    foreach (['https://web.push.apple.com/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc'] as $url) {
        $this->actingAs($this->seller)->postJson(route('seller.push.store'), ['endpoint' => $url] + $this->body)->assertNoContent();
    }
});

test('la déconnexion coupe les notifications de cet appareil seulement', function () {
    ($this->device)($this->seller);
    ($this->device)($this->seller, 'https://fcm.googleapis.com/fcm/send/appareil-2');

    $this->actingAs($this->seller)->withCookie(PushSubscriptionController::COOKIE, PushSubscription::hashOf(ENDPOINT))->post(route('logout'));
    expect(PushSubscription::pluck('endpoint')->all())->toBe(['https://fcm.googleapis.com/fcm/send/appareil-2']);
});

test('l’équipe dans l’espace d’un vendeur ne reçoit pas ses notifications', function () {
    $admin = User::factory()->create(['role' => 'admin']);
    $this->seller->forceFill(['managed_by' => $admin->id])->save();
    $this->actingAs($admin)->post(route('admin.users.configure', $this->seller));
    expect(session()->has(ManagedAccount::SESSION_KEY))->toBeTrue();

    $this->postJson(route('seller.push.store'), $this->body)->assertForbidden();
});

test('une vente prévient le vendeur, sans données du client, et le stock faible une seule fois', function () use ($tags) {
    ($this->device)($this->seller);
    $order = paidOrder($this, stock: 5, qty: 2);

    expect($tags())->toHaveCount(2);
    $sale = Queue::pushed(SendPush::class)->first()->message;
    expect($sale['title'])->toContain('Nouvelle commande')->and($sale['body'])->toBe('Robe wax')
        ->and(json_encode($sale))->not->toContain('690123456')->not->toContain('Jean');

    $order->markAsPaid(); // webhook reçu deux fois
    expect($tags())->toHaveCount(2);
});

test('argent disponible, retrait envoyé ou refusé et identité préviennent le vendeur', function () use ($tags) {
    ($this->device)($this->seller);
    $order = paidOrder($this, stock: 50, qty: 1);
    $order->releaseFunds();
    $order->releaseFunds();
    $w = Withdrawal::create(['wallet_id' => $this->wallet->id, 'amount' => 3000, 'net_amount' => 3000, 'operator' => 'MTN', 'phone_number' => '690', 'status' => 'pending']);
    $w->settle(false);
    $w->settle(false);
    Push::identityReviewed(new SellerVerification(['user_id' => $this->seller->id, 'status' => 'approved']));

    expect($tags())->toBe(['order-'.$order->id, 'funds-'.$order->id, 'withdrawal-'.$w->id, 'identity']);
});

test('sans appareil ou sans clés, rien n’est envoyé et la vente passe', function () use ($tags) {
    expect(paidOrder($this, stock: 5, qty: 1)->fresh()->payment_status)->toBe('paid')->and($tags())->toBe([]);
    config(['services.webpush.private_key' => null]);
    ($this->device)($this->seller);
    Push::to($this->seller, 'a', 'b', '/', 't');
    expect($tags())->toBe([]);
});

test('un appareil désinscrit est oublié à l’envoi', function () {
    ($this->device)($this->seller);
    $gone = new MessageSentReport(new Request('POST', ENDPOINT), new Response(410), false, 'Gone');
    $this->mock(WebPush::class, function ($m) use ($gone) {
        $m->shouldReceive('queueNotification')->once();
        $m->shouldReceive('flush')->andReturn((fn () => yield $gone)());
    });

    (new SendPush($this->seller->id, ['title' => 'x']))->handle();
    expect(PushSubscription::count())->toBe(0);
});

test('une boutique publiée est installable avec son nom et son icône', function () {
    config(['biolinko.store_domain' => 'biolinko.store', 'app.url' => 'https://biolinko.app']);
    $this->get('https://chez-awa.biolinko.store/')->assertOk()->assertSee('href="/app.json"', false);
    $this->get('https://chez-awa.biolinko.store/app.json')->assertOk()->assertJsonPath('name', 'Chez Awa');
    $png = $this->get('https://chez-awa.biolinko.store/app-icone-192.png')->assertOk()->getContent();
    expect(getimagesizefromstring($png)[0])->toBe(192);

    $this->store->update(['is_published' => false]);
    $this->get('https://chez-awa.biolinko.store/app.json')->assertNotFound();
    $this->get('https://biolinko.app/app.json')->assertNotFound();
});

test('le message est réellement chiffré et signé pour l’appareil', function () {
    $keys = VAPID::createVapidKeys();
    $phone = VAPID::createVapidKeys(); // même type de clé que celle d'un navigateur
    $sent = [];
    $stack = HandlerStack::create(new MockHandler([new Response(201)]));
    $stack->push(Middleware::history($sent));
    $this->app->instance(WebPush::class, new WebPush(['VAPID' => ['subject' => 'mailto:a@example.test'] + $keys], [], new Client(['handler' => $stack])));
    ($this->device)($this->seller)->update(['public_key' => $phone['publicKey'], 'auth_token' => rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '=')]);

    (new SendPush($this->seller->id, ['title' => 'Nouvelle commande', 'body' => 'Robe']))->handle();

    expect($sent)->toHaveCount(1)->and($sent[0]['request']->getHeaderLine('Authorization'))->toStartWith('vapid t=')
        ->and((string) $sent[0]['request']->getBody())->not->toBeEmpty()->not->toContain('Nouvelle commande')->and(PushSubscription::count())->toBe(1);
});
