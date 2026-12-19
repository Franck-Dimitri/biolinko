<?php

namespace App\Support;

use App\Models\Order;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;

/**
 * Situation des vendeurs (boutique non publiée, sans produit, stock faible…).
 * Sert à présélectionner les destinataires d'un modèle de message.
 */
class SellerSegments
{
    public const LABELS = [
        'setup' => 'Boutique à configurer',
        'no_products' => 'Sans produit en vente',
        'unpublished' => 'Prête, mais pas en ligne',
        'no_visuals' => 'Sans logo ni bannière',
        'no_delivery' => 'Sans zone de livraison',
        'no_orders' => 'En ligne, sans vente',
        'to_deliver' => 'Commandes payées à livrer',
        'low_stock' => 'Stock faible ou épuisé',
        'no_identity' => 'Identité à envoyer',
        'identity_rejected' => 'Identité refusée',
        'no_payout' => 'Sans numéro de retrait',
        'plan_ending' => 'Formule finie dans 7 jours',
        'plan_expired' => 'Formule expirée',
    ];

    /**
     * @param  Collection<int, User>  $users
     * @return array<int, list<string>> situations de chaque vendeur, par identifiant
     */
    public static function for(Collection $users): array
    {
        $users->loadMissing([
            'verification:id,user_id,status',
            'store.products:id,store_id,is_active,example_of,stock,fulfillment',
        ]);
        $paid = Order::query()->real()->paid()->whereIn('store_id', $users->pluck('store.id')->filter())
            ->selectRaw("store_id, count(*) as total, sum(case when status = 'paid' then 1 else 0 end) as waiting")
            ->groupBy('store_id')->get()->keyBy('store_id');

        return $users->mapWithKeys(fn (User $u) => [$u->id => self::of($u, $paid->get($u->store?->id))])->all();
    }

    /** @return list<string> */
    private static function of(User $user, ?Order $paid): array
    {
        $store = $user->store;
        $products = $store ? $store->products->whereNull('example_of')->where('is_active', true) : collect();
        $online = (bool) $store?->is_published;
        $ready = $online || $store?->is_configured;
        $identity = $user->verification?->status;
        $ends = $user->subscription_expires_at;
        $paying = $user->plan && $user->plan !== 'starter' && $ends;

        return array_keys(array_filter([
            'setup' => ! $ready,
            'no_products' => $ready && $products->isEmpty(),
            'unpublished' => $ready && ! $online && $products->isNotEmpty(),
            'no_visuals' => $ready && ! $store->logo_url && ! $store->banner_url,
            'no_delivery' => $ready && ! $store->hasDelivery(),
            'no_orders' => $online && ! $paid,
            'to_deliver' => (int) $paid?->waiting > 0,
            'low_stock' => $products->contains(fn ($p) => $p->tracksStock() && (int) $p->stock <= 3),
            'no_identity' => ! $identity,
            'identity_rejected' => $identity === 'rejected',
            'no_payout' => ! $user->payout_phone,
            'plan_ending' => $paying && $ends->isFuture() && $ends->lte(now()->addDays(7)),
            'plan_expired' => $paying && $ends->isPast(),
        ]));
    }
}
