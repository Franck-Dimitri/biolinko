<?php

use App\Models\SellerNotification;
use App\Models\Store;
use App\Models\User;
use App\Support\ManagedAccount;
use App\Support\Push;

beforeEach(function () {
    $make = function (string $slug) {
        $u = User::factory()->create(['role' => 'seller', 'email_verified_at' => now()]);
        Store::create(['user_id' => $u->id, 'name' => $slug, 'slug' => $slug, 'is_configured' => true]);

        return $u;
    };
    $this->a = $make('boutique-a');
    $this->b = $make('boutique-b');
    Push::to($this->a, 'Nouvelle commande', 'Robe', '/seller/orders', 'order-1');
});

it('garde l’alerte même sans téléphone inscrit et affiche le compteur', function () {
    $this->actingAs($this->a)->get(route('seller.notifications.index'))->assertOk()
        ->assertInertia(fn ($p) => $p->component('Seller/Notifications/Index')->has('notifications.data', 1)->where('unreadNotifications', 1));
    $this->actingAs($this->b)->get(route('seller.notifications.index'))->assertInertia(fn ($p) => $p->has('notifications.data', 0)->where('unreadNotifications', 0));
});

it('ouvre la bonne page, marque comme lue, et jamais celle d’un autre vendeur', function () {
    $n = SellerNotification::first();
    $this->actingAs($this->b)->post(route('seller.notifications.open', $n->id))->assertNotFound();
    $this->actingAs($this->b)->post(route('seller.notifications.readAll'));
    expect($n->refresh()->read_at)->toBeNull();
    $this->actingAs($this->a)->post(route('seller.notifications.open', $n->id))->assertRedirect('/seller/orders');
    expect($n->refresh()->read_at)->not->toBeNull();
});

it('marque tout comme lu, sauf quand l’équipe est dans l’espace du vendeur', function () {
    $this->actingAs($this->a)->withSession([ManagedAccount::SESSION_KEY => 1])->post(route('seller.notifications.readAll'));
    expect(SellerNotification::whereNull('read_at')->count())->toBe(1);
    $this->flushSession();
    $this->actingAs($this->a)->post(route('seller.notifications.readAll'));
    expect(SellerNotification::whereNull('read_at')->count())->toBe(0);
});

it('remplace l’alerte du même sujet, n’enregistre pas l’essai et oublie après 90 jours', function () {
    SellerNotification::query()->update(['read_at' => now()]);
    Push::to($this->a, 'Plus récent', 'Robe', '/seller/orders', 'order-1');
    Push::to($this->a, 'Essai', '', '/', 'test');
    expect(SellerNotification::count())->toBe(1)->and(SellerNotification::first()->only(['title', 'read_at']))->toBe(['title' => 'Plus récent', 'read_at' => null]);
    SellerNotification::query()->update(['created_at' => now()->subDays(91)]);
    $this->artisan('model:prune', ['--model' => [SellerNotification::class]]);
    expect(SellerNotification::count())->toBe(0);
});
