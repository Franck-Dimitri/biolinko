<?php

namespace App\Http\Controllers\Seller;

use App\Http\Controllers\Controller;
use App\Models\PushSubscription;
use App\Support\ManagedAccount;
use App\Support\Push;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Validator;

/** Notifications de l'application : inscrire ou retirer cet appareil, envoyer un essai. */
class PushSubscriptionController extends Controller
{
    /** Services de notification des navigateurs : le serveur n'envoie rien à une autre adresse. */
    private const HOSTS = '/^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))\//i';

    public const COOKIE = 'push_device';

    private const MAX_DEVICES = 10;

    public function store(Request $request): Response
    {
        // L'équipe dans l'espace d'un vendeur : son propre téléphone ne doit pas recevoir les ventes du vendeur
        abort_if($request->session()->has(ManagedAccount::SESSION_KEY), 403);

        $check = Validator::make($request->all(), [
            'endpoint' => ['required', 'string', 'max:2000', 'regex:'.self::HOSTS],
            'keys.p256dh' => ['required', 'string', 'max:255'],
            'keys.auth' => ['required', 'string', 'max:255'],
        ]);
        // Réponse directe : une redirection passerait pour une réussite côté téléphone
        abort_if($check->fails(), 422);
        $data = $check->validated();

        abort_if(Cache::has('push-dead:'.PushSubscription::hashOf($data['endpoint'])), 410);

        // Téléphone déjà inscrit pour un autre compte : il suit celui qui est connecté
        PushSubscription::updateOrCreate(['endpoint_hash' => PushSubscription::hashOf($data['endpoint'])], [
            'user_id' => $request->user()->id, 'endpoint' => $data['endpoint'],
            'public_key' => $data['keys']['p256dh'], 'auth_token' => $data['keys']['auth'],
        ]);
        $keep = PushSubscription::where('user_id', $request->user()->id)->latest('updated_at')->latest('id')->take(self::MAX_DEVICES)->pluck('id');
        PushSubscription::where('user_id', $request->user()->id)->whereNotIn('id', $keep)->delete();

        // Retenu pour la déconnexion : cet appareil ne reçoit alors plus les ventes de ce compte
        return response()->noContent()->withCookie(cookie()->forever(self::COOKIE, PushSubscription::hashOf($data['endpoint'])));
    }

    public function destroy(Request $request): Response
    {
        abort_unless(is_string($request->input('endpoint')), 422);
        PushSubscription::where('user_id', $request->user()->id)->where('endpoint_hash', PushSubscription::hashOf($request->input('endpoint')))->delete();

        return response()->noContent();
    }

    public function test(Request $request): Response
    {
        Push::to($request->user(), 'Les notifications marchent', 'Vous serez prévenu ici à chaque vente.', '/seller/dashboard', 'test');

        return response()->noContent();
    }
}
