<?php

namespace App\Payments\Subscriptions;

use App\Models\Subscription;
use App\Payments\Countries;
use App\Payments\HostedCheckout;
use App\Payments\PaymentManager;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Paiement Mobile Money des abonnements vendeur, quel que soit l'agrégateur.
 */
class SubscriptionPayments
{
    public function __construct(private PaymentManager $payments) {}

    /** @throws PaymentException|\InvalidArgumentException */
    public function start(Subscription $subscription, string $phone, string $operator, string $country = 'CM'): array
    {
        $gateway = $this->payments->driver();
        $reference = (string) Str::uuid();
        $subscription->update(['payment_provider' => $gateway->name(), 'payment_reference' => $reference]);

        // Page de paiement hébergée aux couleurs Biolinko : retour sur la page Abonnement, qui vérifie le paiement
        if ($gateway instanceof HostedCheckout && config('payments.'.$gateway->name().'.checkout') === 'hosted') {
            $back = route('seller.subscriptions.index');
            $result = $gateway->checkout([
                'reference' => $reference,
                'amount' => (int) $subscription->amount,
                'currency' => Countries::get($country)['currency'],
                'country' => $country,
                'description' => 'Abonnement Biolinko '.ucfirst($subscription->plan),
                'payer_name' => $subscription->user?->name,
                'payer_phone' => $phone ?: null,
                'payer_email' => $subscription->user?->email,
                'success_url' => $back.'?paiement='.$subscription->id,
                'cancel_url' => $back,
                'metadata' => ['subscription' => (string) $subscription->id, 'plan' => $subscription->plan],
            ]);
            $subscription->update(['payment_reference' => $result['reference']]);

            return $result;
        }

        $result = $gateway->deposit([
            'reference' => $reference,
            'amount' => (int) $subscription->amount,
            'currency' => Countries::get($country)['currency'],
            'country' => $country,
            'phone' => $phone,
            'operator' => $operator,
            'description' => 'Abonnement Biolinko',
            'client_reference' => 'ABO-'.$subscription->id,
            'metadata' => ['subscription' => (string) $subscription->id, 'plan' => $subscription->plan],
        ]);

        if ($result['reference'] !== $reference) {
            $subscription->update(['payment_reference' => $result['reference']]);
        }

        return $result + ['reference' => $result['reference']];
    }

    /** PENDING | SUCCESS | FAILED */
    public function refresh(Subscription $subscription): string
    {
        if ($subscription->payment_status === 'paid') {
            return 'SUCCESS';
        }
        if ($subscription->payment_status === 'failed') {
            return 'FAILED';
        }
        if (! $subscription->payment_reference || ! $subscription->payment_provider) {
            return 'PENDING';
        }

        try {
            $status = $this->payments->driver($subscription->payment_provider)->depositStatus($subscription->payment_reference);
        } catch (\Throwable $e) {
            Log::warning('Subscription payment status check failed', ['subscription_id' => $subscription->id, 'err' => $e->getMessage()]);

            return 'PENDING';
        }

        if ($status['status'] === 'SUCCESS') {
            $subscription->activate();
        } elseif ($status['status'] === 'FAILED') {
            Subscription::whereKey($subscription->id)->where('payment_status', 'pending')->update(['payment_status' => 'failed']);
        }

        return $status['status'];
    }
}
