<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/** Message de l'administration aux vendeurs : notification du téléphone, e-mail, ou les deux. */
class Broadcast extends Model
{
    protected $guarded = [];

    protected $casts = ['to_all' => 'boolean'];

    /** Natures ; « news » : le vendeur peut s'en désabonner par e-mail. */
    public const KINDS = [
        'info' => ['label' => 'Information', 'news' => false],
        'important' => ['label' => 'Important', 'news' => false],
        'nouveaute' => ['label' => 'Nouveauté', 'news' => true],
        'conseil' => ['label' => 'Conseil', 'news' => true],
        'offre' => ['label' => 'Offre', 'news' => true],
    ];

    /** Pages ouvertes au toucher : jamais d'adresse libre. */
    public const PAGES = [
        'accueil' => ['label' => 'Accueil', 'path' => '/seller/dashboard'],
        'commandes' => ['label' => 'Commandes', 'path' => '/seller/orders'],
        'produits' => ['label' => 'Produits', 'path' => '/seller/products'],
        'portefeuille' => ['label' => 'Portefeuille', 'path' => '/seller/wallet'],
        'boutique' => ['label' => 'Ma boutique', 'path' => '/seller/appearance'],
        'livraison' => ['label' => 'Livraison et promos', 'path' => '/seller/livraison-promos'],
        'clients' => ['label' => 'Clients', 'path' => '/seller/customers'],
        'smartlinks' => ['label' => 'Liens de paiement', 'path' => '/seller/smartlinks'],
        'marketing' => ['label' => 'Marketing', 'path' => '/seller/marketing'],
        'identite' => ['label' => 'Vérification d’identité', 'path' => '/seller/verification'],
        'abonnement' => ['label' => 'Abonnement', 'path' => '/seller/subscriptions'],
        'compte' => ['label' => 'Mon compte', 'path' => '/profile'],
    ];

    public function isNews(): bool
    {
        return self::KINDS[$this->kind]['news'] ?? true;
    }

    public function path(): string
    {
        return self::PAGES[$this->page]['path'] ?? '/seller/dashboard';
    }

    /** Vendeurs joignables : ni administrateurs, ni comptes suspendus. */
    public static function audience(): Builder
    {
        return User::query()->where(fn ($q) => $q->where('role', 'seller')->orWhereNull('role'))
            ->where(fn ($q) => $q->where('is_banned', false)->orWhereNull('is_banned'));
    }

    /** Adresse réelle : confirmée, et pas celle, provisoire, d'une boutique gérée non remise au vendeur. */
    public static function canMail(User $user, bool $news): bool
    {
        return $user->email && $user->email_verified_at && ! ($user->managed_by && ! $user->claimed_at)
            && ! preg_match('/\.(test|example|invalid|local)$/i', $user->email)
            && ! ($news && $user->news_opt_out_at);
    }
}
