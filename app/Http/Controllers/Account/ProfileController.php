<?php

namespace App\Http\Controllers\Account;

use App\Http\Controllers\Controller;
use App\Http\Requests\ProfileUpdateRequest;
use App\Payments\Countries;
use App\Support\AccountDeletion;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Redirect;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    /**
     * Display the user's profile form.
     */
    public function edit(Request $request): Response
    {
        return Inertia::render('Profile/Edit', [
            'mustVerifyEmail' => $request->user() instanceof MustVerifyEmail,
            'status' => session('status'),
            'account' => [
                'plan' => $request->user()->effectivePlan(),
                'expires_at' => $request->user()->subscription_expires_at?->toIso8601String(),
                'member_since' => $request->user()->created_at?->toIso8601String(),
                'store' => $request->user()->store?->only(['name', 'slug', 'logo_url', 'is_published']),
            ],
        ]);
    }

    /**
     * Update the user's profile information.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        $request->user()->fill($request->validated());

        if ($request->user()->isDirty('email')) {
            $request->user()->email_verified_at = null;
        }

        $request->user()->save();

        return Redirect::route('profile.edit')->with('message', 'Profil mis à jour.');
    }

    /**
     * Delete the user's account.
     */
    public function destroy(Request $request): RedirectResponse
    {
        $request->validate([
            'password' => ['required', 'current_password'],
        ]);

        $user = $request->user();

        // L'argent des acheteurs et du vendeur passe avant : on ne supprime pas un portefeuille non vide
        if (($balance = AccountDeletion::blockingBalance($user)) > 0) {
            return back()->withErrors(['password' => 'Votre portefeuille contient encore '.Countries::money($balance, $user->currency()).'. Retirez votre solde et attendez la fin des commandes en cours avant de supprimer votre compte.']);
        }

        AccountDeletion::delete($user);
        Auth::logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return Redirect::to('/');
    }
}
