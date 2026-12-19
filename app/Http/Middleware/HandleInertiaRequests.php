<?php

namespace App\Http\Middleware;

use App\Models\SellerNotification;
use App\Models\User;
use App\Payments\Countries;
use App\Services\Whatsapp\WhatsappGatewayService;
use App\Support\ManagedAccount;
use App\Support\Push;
use App\Support\StoreUrl;
use App\Support\TemplatesRollout;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Middleware;
use Tighten\Ziggy\Ziggy;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that is loaded on the first page visit.
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determine the current asset version.
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Sur le domaine d'une boutique, l'adresse a été réécrite avant le routage (/ → /<nom>) :
     * le navigateur doit garder l'adresse d'origine.
     */
    public function urlResolver()
    {
        return function (Request $request) {
            if ($original = $request->attributes->get('store_original_uri')) {
                return $original;
            }
            $url = Str::start(Str::after($request->fullUrl(), $request->getSchemeAndHttpHost()), '/');
            $raw = Str::before($request->getRequestUri(), '?');
            if (Str::endsWith($raw, '/') && $raw !== '/') {
                $q = Str::after($url, '?');

                return Str::finish(Str::before($url, '?'), '/').(str_contains($url, '?') ? '?'.$q : '');
            }

            return $url;
        };
    }

    /**
     * Define the props that are shared by default.
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'auth' => [
                'user' => $request->user(),
            ],
            // L'équipe configure la boutique de ce vendeur : bandeau de retour à l'administration
            'managing' => fn () => $request->hasSession() && $request->session()->has(ManagedAccount::SESSION_KEY)
                ? ['name' => $request->user()?->name, 'store' => $request->user()?->store?->name, 'mode' => ManagedAccount::mode($request), 'idle_minutes' => ManagedAccount::IDLE_MINUTES] : null,
            'appUrl' => $request->getSchemeAndHttpHost() ?: config('app.url'),
            // Prix des formules dans la devise du vendeur connecté (FCFA pour les visiteurs)
            'planPrices' => fn () => Countries::planPrices($request->user()?->store?->country ?: 'CM'),
            // Devise des montants du vendeur connecté ; les vitrines utilisent celle de leur boutique (store.currency)
            'currency' => fn () => $request->user()?->store?->currency ?: 'XAF',
            'storeCountry' => fn () => $request->user()?->store?->country ?: 'CM',
            // Pays ouverts : sélecteur de pays et indicatifs des numéros
            'countries' => Countries::forForms(),
            'planLimits' => User::PLAN_LIMITS,
            // Cloche du vendeur
            'unreadNotifications' => fn () => $request->user()?->role === 'seller'
                ? SellerNotification::where('user_id', $request->user()->id)->whereNull('read_at')->count() : 0,
            // Clé publique des notifications (vendeur connecté lui-même, pas l'équipe dans son espace)
            'pushKey' => fn () => $request->user()?->role === 'seller' && $request->hasSession() && ! $request->session()->has(ManagedAccount::SESSION_KEY) && Push::enabled()
                ? config('services.webpush.public_key') : null,
            'whatsappAutomatic' => WhatsappGatewayService::automatic(),
            // Templates de vitrine ouverts à ce vendeur (lancement progressif)
            'templatesOpen' => fn () => TemplatesRollout::openTo($request->user()),
            // Frais et commissions (config/payments.php) affichés sur la landing, la caisse et le tableau de bord
            // Contact et réseaux sociaux publics (config/biolinko.php)
            'site' => [
                // Boutiques sur <nom>.<domaine> en production ; vide en local (APP_URL/<nom>)
                'store_domain' => StoreUrl::domain(),
                // Adresse affichée au vendeur : toujours <nom>.biolinko.store
                'store_domain_display' => StoreUrl::displayDomain(),
                'app_url' => rtrim((string) config('app.url'), '/'),
                'contact' => config('biolinko.contact'),
                'socials' => array_filter(config('biolinko.socials', [])),
            ],
            'payments' => [
                'client_fee_percent' => config('payments.client_fee_percent'),
                // Paiements simulés (local) : la page de paiement l'indique clairement
                'test_mode' => config('payments.driver') === 'test',
                'withdrawal_fee_percent' => config('payments.withdrawal_fee_percent'),
                'commission_percent' => config('payments.commission_percent'),
                'min_withdrawal' => fn () => Countries::minWithdrawal($request->user()?->store?->country ?: 'CM'),
                // Paiement sur la page hébergée de l'agrégateur (choix de l'opérateur fait sur cette page)
                'hosted_checkout' => config('payments.driver') === 'mercypay' && config('payments.mercypay.checkout') === 'hosted',
                'min_order' => collect(config('payments.countries'))->map(fn ($c) => $c['min_order'] ?? config('payments.min_order')),
                // Moyens de paiement proposés à la caisse, par pays (clés de config/payments.php)
                'operators' => collect(config('payments.countries'))->map(fn ($c) => array_keys($c['operators'] ?? [])),
            ],
            // Messages de confirmation (->with('message', …)) affichés en notification dans le tableau de bord
            'flash' => fn () => [
                'message' => $request->session()->get('message'),
                'success' => $request->session()->get('success'),
                'warning' => $request->session()->get('warning'),
                'error' => $request->session()->get('error'),
                'pilot_sent' => $request->session()->get('pilot_sent'),
                'access_link' => $request->session()->get('access_link'),
            ],
            'ziggy' => fn () => [
                ...(new Ziggy)->toArray(),
                'location' => $request->url(),
            ],
        ];
    }
}
