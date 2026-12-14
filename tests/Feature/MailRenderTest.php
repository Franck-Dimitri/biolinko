<?php

use App\Mail\SubscriptionRenewalMail;
use App\Models\User;

it('affiche le mail d’échec de renouvellement', function () {
    $user = User::factory()->create(['role' => 'seller', 'plan' => 'pro']);

    $html = (new SubscriptionRenewalMail($user, 'failed', 15000, 0, 2))->render();

    expect($html)->toContain('Nous réessaierons pendant');
});
