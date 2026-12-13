<?php

namespace App\Http\Middleware;

use App\Support\ManagedAccount;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Admin dans l'espace d'un vendeur : actions sensibles refusées (argent, identité, mot de passe…),
 * retour à l'admin après une heure sans activité ou à la déconnexion, et fin de la configuration
 * d'une boutique gérée dès que le vendeur a pris la main.
 */
class GuardManagedSession
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->hasSession() || ! $request->session()->has(ManagedAccount::SESSION_KEY)) {
            return $next($request);
        }

        if (ManagedAccount::expired($request)) {
            return ManagedAccount::backToAdmin($request, 'Session vendeur expirée après une heure sans activité : vous êtes revenu à l’administration.');
        }
        // « Déconnexion » depuis l'espace du vendeur : on revient à l'admin
        if ($request->route()?->getName() === 'logout') {
            return ManagedAccount::backToAdmin($request, 'Vous avez quitté l’espace du vendeur.');
        }

        $configuring = ManagedAccount::mode($request) === 'configure';
        // Relu en base : le vendeur a pu prendre la main entre-temps
        $user = $request->user()?->fresh();
        if (! $user || ($configuring && ! $user->isManaged())) {
            return ManagedAccount::backToAdmin($request, 'Le vendeur a pris la main sur son compte : la configuration est terminée.');
        }

        if (! $request->isMethod('GET') && in_array($request->route()?->getName(), ManagedAccount::VENDOR_ONLY, true)) {
            return back()->with('error', $configuring
                ? 'Action réservée au vendeur : il la fera lui-même après avoir pris la main sur son compte.'
                : 'Action réservée au vendeur (argent, identité, mot de passe) : impossible depuis l’administration.');
        }

        ManagedAccount::touch($request);

        return $next($request);
    }
}
