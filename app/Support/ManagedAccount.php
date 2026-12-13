<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

/**
 * L'admin dans l'espace d'un vendeur : configuration d'une boutique créée par l'équipe (« configure »),
 * ou connexion à n'importe quel espace vendeur pour l'assister (« support »). Lien d'accès remis au vendeur.
 */
class ManagedAccount
{
    /** Session : identifiant de l'admin qui configure la boutique d'un vendeur. */
    public const SESSION_KEY = 'managed_by_admin';

    /**
     * Actions réservées au vendeur lui-même, refusées pendant la configuration par l'équipe :
     * argent, identité, abonnement payant, mot de passe, e-mail et suppression du compte.
     */
    public const VENDOR_ONLY = [
        'wallet.withdraw', 'wallet.payout.save', 'wallet.payout.cancel', 'seller.verification.store',
        'seller.subscriptions.subscribe', 'seller.subscriptions.autoRenew',
        'profile.update', 'profile.destroy', 'password.update',
    ];

    /** Mode : « configure » (boutique gérée, jusqu'à ce que le vendeur prenne la main) ou « support ». */
    public const MODE_KEY = 'managed_mode';

    /** Fin de la session vendeur : sans activité pendant IDLE_MINUTES, retour automatique à l'admin. */
    public const UNTIL_KEY = 'managed_until';

    public const IDLE_MINUTES = 60;

    public const LINK_DAYS = 7;

    /** L'admin ouvre l'espace du vendeur ; son propre compte est gardé pour le retour. */
    public static function enter(Request $request, User $admin, User $seller, string $mode): void
    {
        Auth::login($seller);
        $request->session()->regenerate();
        $request->session()->put([self::SESSION_KEY => $admin->id, self::MODE_KEY => $mode]);
        static::touch($request);
        Log::info('Admin dans l’espace d’un vendeur', ['admin_id' => $admin->id, 'user_id' => $seller->id, 'mode' => $mode]);
    }

    public static function touch(Request $request): void
    {
        $request->session()->put(self::UNTIL_KEY, now()->addMinutes(self::IDLE_MINUTES)->getTimestamp());
    }

    public static function expired(Request $request): bool
    {
        return now()->getTimestamp() > (int) $request->session()->get(self::UNTIL_KEY, PHP_INT_MAX);
    }

    public static function mode(Request $request): string
    {
        return $request->session()->get(self::MODE_KEY, 'configure');
    }

    /** Retour au compte admin, sur la fiche du vendeur. Sans admin valide : déconnexion. */
    public static function backToAdmin(Request $request, string $message): RedirectResponse
    {
        $adminId = $request->session()->pull(self::SESSION_KEY);
        $request->session()->forget([self::MODE_KEY, self::UNTIL_KEY]);
        $seller = $request->user();
        $admin = $adminId ? User::find($adminId) : null;

        if (! $admin || ! $admin->isAdmin()) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return redirect()->route('login');
        }

        Auth::login($admin);
        $request->session()->regenerate();

        return redirect()->to($seller ? route('admin.users.show', $seller) : route('admin.dashboard'))->with('success', $message);
    }

    /** Lien signé, valable 7 jours et un seul usage : en générer un nouveau annule le précédent. */
    public static function accessLink(User $user): string
    {
        $nonce = Str::random(40);
        $user->forceFill(['claim_nonce' => hash('sha256', $nonce)])->save();

        return URL::temporarySignedRoute('account.claim', now()->addDays(static::LINK_DAYS), ['user' => $user->id, 'cle' => $nonce]);
    }

    public static function validNonce(User $user, ?string $nonce): bool
    {
        return $user->isManaged() && $nonce && $user->claim_nonce && hash_equals($user->claim_nonce, hash('sha256', $nonce));
    }

    /** Le vendeur a pris la main : l'équipe n'a plus accès à son espace. */
    public static function markClaimed(User $user): void
    {
        $user->forceFill(['claimed_at' => now(), 'claim_nonce' => null])->save();
    }
}
