<?php

use App\Jobs\SendBroadcastMail;
use App\Jobs\SendPush;
use App\Mail\BroadcastMail;
use App\Models\Broadcast;
use App\Models\PushSubscription;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\URL;

beforeEach(function () {
    config(['services.webpush.public_key' => 'a', 'services.webpush.private_key' => 'b']);
    Queue::fake();
    $this->admin = User::factory()->create(['role' => 'admin', 'email_verified_at' => now()]);
    $make = fn (string $mail, array $more = []) => User::factory()->create(['role' => 'seller', 'email' => $mail, 'email_verified_at' => now()] + $more);
    $this->a = $make('awa@boutique.cm');
    $this->b = $make('ben@boutique.cm');
    $make('banni@boutique.cm', ['is_banned' => true]);
    $this->managed = $make('provisoire@boutique.cm', ['managed_by' => $this->admin->id]);
    $e = 'https://fcm.googleapis.com/fcm/send/x';
    PushSubscription::create(['user_id' => $this->a->id, 'endpoint' => $e, 'endpoint_hash' => PushSubscription::hashOf($e), 'public_key' => 'a', 'auth_token' => 'b']);
    $this->send = fn (array $d = []) => $this->actingAs($this->admin)->from('/admin/messages')->post(route('admin.messages.store'), $d + ['kind' => 'info', 'title' => 'Bonjour', 'body' => 'Un mot', 'page' => 'commandes', 'push' => true, 'mail' => true, 'to_all' => true]);
});

it('envoie à tous les vendeurs joignables', function () {
    ($this->send)()->assertSessionHasNoErrors();
    Queue::assertPushed(SendPush::class, 1);
    Queue::assertPushed(SendPush::class, fn ($j) => $j->userId === $this->a->id && $j->message['url'] === '/seller/orders');
    Queue::assertPushed(SendBroadcastMail::class, 2); // ni banni, ni adresse provisoire
    expect(Broadcast::first()->only(['recipients', 'push_total', 'mail_total']))->toBe(['recipients' => 3, 'push_total' => 3, 'mail_total' => 2]);
});

it('envoie seulement aux vendeurs choisis, jamais à un administrateur', function () {
    ($this->send)(['to_all' => false, 'users' => [$this->b->id, $this->admin->id], 'push' => false]);
    Queue::assertPushed(SendBroadcastMail::class, 1);
    Queue::assertPushed(SendBroadcastMail::class, fn ($j) => $j->userId === $this->b->id);
});

it('refuse un envoi vide, trop long ou sans personne à joindre', function () {
    ($this->send)(['to_all' => false, 'users' => []])->assertSessionHasErrors('users');
    ($this->send)(['push' => false, 'mail' => false])->assertSessionHasErrors('mail');
    ($this->send)(['body' => str_repeat('a', 181)])->assertSessionHasErrors('body');
    ($this->send)(['to_all' => false, 'users' => [$this->managed->id], 'push' => false])->assertSessionHasErrors('limite');
    Queue::assertNothingPushed();
});

it('est réservé à l’administration', function () {
    $this->actingAs($this->a)->post(route('admin.messages.store'), [])->assertRedirect();
    expect(Broadcast::count())->toBe(0);
    $this->actingAs($this->admin)->get(route('admin.messages.index'))->assertOk()->assertInertia(fn ($p) => $p->component('Admin/Messages/Index')->has('sellers', 3));
});

it('désabonne des nouveautés par lien signé, pas des messages importants', function () {
    $url = URL::signedRoute('news.optout', ['user' => $this->a->id]);
    $this->get('/desabonnement/'.$this->a->id)->assertForbidden();
    $this->get($url)->assertOk()->assertSee('Me désabonner');
    expect($this->a->refresh()->news_opt_out_at)->toBeNull();
    $this->post($url)->assertOk()->assertSee('C’est noté', false);
    expect(Broadcast::canMail($this->a->refresh(), true))->toBeFalse()->and(Broadcast::canMail($this->a, false))->toBeTrue();
});

it('envoie l’e-mail, protège le texte et compte l’envoi', function () {
    Mail::fake();
    $b = Broadcast::create(['kind' => 'offre', 'title' => 'Offre', 'body' => "Ligne\n<script>x</script>", 'page' => 'accueil', 'mail_total' => 1]);
    (new SendBroadcastMail($b->id, $this->a->id))->handle();
    Mail::assertSent(BroadcastMail::class, 1);
    expect($b->refresh()->mail_sent)->toBe(1);
    $html = (new BroadcastMail($b, $this->a))->render();
    expect($html)->toContain('Me désabonner')->toContain('&lt;script&gt;')->not->toContain('<script>x');
    $this->actingAs($this->admin)->post(route('admin.messages.test'), ['kind' => 'info', 'title' => 'T', 'body' => 'B', 'page' => 'accueil', 'push' => false, 'mail' => true])->assertSessionHas('success');
    Mail::assertSent(BroadcastMail::class, fn ($m) => $m->hasTo($this->admin->email));
});

it('demande une inscription neuve quand celle du téléphone est morte', function () {
    $e = 'https://fcm.googleapis.com/fcm/send/morte';
    Cache::put('push-dead:'.PushSubscription::hashOf($e), true);
    $this->actingAs($this->a)->postJson(route('seller.push.store'), ['endpoint' => $e, 'keys' => ['p256dh' => 'a', 'auth' => 'b']])->assertStatus(410);
});
