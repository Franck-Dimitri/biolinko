<?php

namespace App\Support;

use App\Jobs\SendPush;
use App\Models\Order;
use App\Models\Product;
use App\Models\PushSubscription;
use App\Models\SellerNotification;
use App\Models\SellerVerification;
use App\Models\User;
use App\Models\Withdrawal;
use App\Payments\Countries;

/**
 * Notifications de l'application vendeur. Envoyées par la file d'attente : un envoi raté ne bloque
 * jamais un paiement ou un retrait. Le texte s'affiche sur un écran verrouillé : ni numéro, ni adresse.
 */
class Push
{
    public const LOW_STOCK = 3;

    public static function enabled(): bool
    {
        return filled(config('services.webpush.public_key')) && filled(config('services.webpush.private_key'));
    }

    /** @param  string  $path  page ouverte au toucher ; $tag : une alerte plus récente remplace la précédente */
    public static function to(?User $user, string $title, string $body, string $path, string $tag): void
    {
        try {
            // Gardée dans l'onglet « Notifications », même sans téléphone inscrit (l'essai, lui, ne l'est pas)
            if ($user && $tag !== 'test') {
                SellerNotification::updateOrCreate(['user_id' => $user->id, 'tag' => $tag],
                    ['title' => $title, 'body' => $body, 'url' => $path, 'read_at' => null, 'created_at' => now()]);
            }
            if ($user && static::enabled() && PushSubscription::where('user_id', $user->id)->exists()) {
                SendPush::dispatch($user->id, ['title' => $title, 'body' => $body, 'url' => $path, 'tag' => $tag])->afterCommit();
            }
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private static function money(float $amount, ?string $currency): string
    {
        return Countries::money($amount, $currency ?: 'XAF');
    }

    public static function availabilityRequested(Order $order): void
    {
        $order->loadMissing('items', 'store.user');
        static::to($order->store?->user, 'Est-ce disponible ?', $order->items->pluck('product_title')->join(', ').' · '.static::money((float) $order->total_client, $order->currency),
            '/seller/orders?status=to_confirm', 'availability-'.$order->id);
    }

    public static function orderPaid(Order $order): void
    {
        $order->loadMissing('items', 'store.user');
        $first = $order->items->first()?->product_title ?? 'Commande';
        $more = $order->items->count() - 1;
        static::to($order->store?->user, 'Nouvelle commande : '.static::money((float) $order->total_client, $order->currency),
            $first.($more > 0 ? " et {$more} autre".($more > 1 ? 's' : '') : ''), '/seller/orders', 'order-'.$order->id);

        static::lowStock($order);
    }

    /** Articles de la vente passés sous le seuil avec cette commande (pas à chaque vente suivante). */
    private static function lowStock(Order $order): void
    {
        foreach ($order->items->groupBy('product_id') as $id => $items) {
            $product = $id ? Product::find($id) : null;
            $left = (int) $product?->stock;
            if (! $product || $product->fulfillment !== 'stock' || $left > self::LOW_STOCK || $left + (int) $items->sum('quantity') <= self::LOW_STOCK) {
                continue;
            }
            static::to($order->store?->user, $left === 0 ? 'Produit épuisé' : "Plus que {$left} en stock", $product->title, '/seller/products', 'stock-'.$product->id);
        }
    }

    public static function fundsReleased(Order $order): void
    {
        static::to($order->store?->user, 'Argent disponible : '.static::money($order->sellerNet(), $order->currency),
            "La commande {$order->tracking_code} est terminée. Vous pouvez retirer.", '/seller/wallet', 'funds-'.$order->id);
    }

    public static function withdrawalSettled(Withdrawal $w, bool $success): void
    {
        $amount = static::money((float) ($success ? ($w->net_amount ?: $w->amount) : $w->amount), $w->currency);
        static::to($w->wallet?->store?->user, $success ? "Retrait envoyé : {$amount}" : 'Retrait non abouti',
            $success ? 'L’argent est sur votre compte Mobile Money.' : "{$amount} sont de retour sur votre solde.", '/seller/wallet', 'withdrawal-'.$w->id);
    }

    public static function problemReported(Order $order): void
    {
        static::to($order->store?->user, 'Un client signale un problème', "Commande {$order->tracking_code}. Répondez-lui vite.", '/seller/orders', 'report-'.$order->id);
    }

    public static function identityReviewed(SellerVerification $v): void
    {
        $ok = $v->status === 'approved';
        static::to(User::find($v->user_id), $ok ? 'Identité validée' : 'Vérification à refaire',
            $ok ? 'Vous pouvez maintenant retirer votre argent.' : 'Ouvrez Biolinko pour voir le motif.', '/seller/verification', 'identity');
    }
}
