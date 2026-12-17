<?php

use App\Models\Store;
use App\Models\User;

test('le manifeste est valide, ses icônes existent et ses adresses sont de vraies pages', function () {
    $m = json_decode(file_get_contents(public_path('manifest.json')), true, flags: JSON_THROW_ON_ERROR);

    expect($m['display'])->toBe('standalone')->and(collect($m['icons'])->pluck('purpose'))->toContain('any')->toContain('maskable');
    foreach ($m['icons'] as $icon) {
        [$w, $h] = getimagesize(public_path($icon['src']));
        expect("{$w}x{$h}")->toBe($icon['sizes']);
    }

    $seller = User::factory()->create(['role' => 'seller', 'phone_whatsapp' => '+237690000000']);
    Store::create(['user_id' => $seller->id, 'name' => 'Chez Awa', 'slug' => 'chez-awa', 'is_configured' => true]);
    foreach ([$m['start_url'], ...collect($m['shortcuts'])->pluck('url')] as $url) {
        expect($this->actingAs($seller)->get($url)->status())->toBeIn([200, 302], $url);
    }
});

test('l’application vendeur est proposée sur le site, jamais sur une boutique', function () {
    config(['biolinko.store_domain' => 'biolinko.store', 'app.url' => 'https://biolinko.app']);
    $seller = User::factory()->create(['role' => 'seller']);
    Store::create(['user_id' => $seller->id, 'name' => 'Chez Awa', 'slug' => 'chez-awa', 'is_published' => true]);

    $this->get('https://biolinko.app/login')->assertOk()->assertSee('rel="manifest"', false);
    $this->get('https://chez-awa.biolinko.store/')->assertOk()->assertDontSee('/manifest.json', false);
});

test('le service worker ne garde que les fichiers compilés, pas les pages ni les données', function () {
    $sw = file_get_contents(public_path('sw.js'));

    expect($sw)->toContain("'GET'")->toContain('build\/assets')->and(substr_count($sw, 'cache.put('))->toBe(1);
});
