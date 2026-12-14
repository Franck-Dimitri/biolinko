<?php

use App\Mail\SubscriptionRenewalMail;
use App\Models\User;

it('affiche le mail d’échec de renouvellement', function () {
    $user = User::factory()->create(['role' => 'seller', 'plan' => 'pro']);

    $html = (new SubscriptionRenewalMail($user, 'failed', 15000, 0, 2))->render();

    expect($html)->toContain('Nous réessaierons pendant');
});

it('donne un aperçu de partage propre à la page de connexion', function () {
    $html = $this->get('/login')->assertOk()->getContent();

    expect($html)->toContain('og:title" content="Connexion à votre espace Biolinko"')
        ->toContain('name="description" content="Gérez votre boutique')
        ->toContain('noindex');
});
