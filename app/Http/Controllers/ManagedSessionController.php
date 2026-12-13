<?php

namespace App\Http\Controllers;

use App\Support\ManagedAccount;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/** L'admin quitte l'espace du vendeur : retour à son compte, sur la fiche du vendeur. */
class ManagedSessionController extends Controller
{
    public function stop(Request $request): RedirectResponse
    {
        return ManagedAccount::backToAdmin($request, ManagedAccount::mode($request) === 'configure'
            ? 'Configuration enregistrée. Envoyez au vendeur son lien d’accès quand la boutique est prête.'
            : 'Vous êtes revenu à l’administration.');
    }
}
