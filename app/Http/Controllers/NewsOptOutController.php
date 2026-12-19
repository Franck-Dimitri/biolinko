<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\View\View;

/** Désabonnement des nouveautés par lien signé, sans connexion. Le lien affiche, le bouton agit (les messageries ouvrent les liens seules). */
class NewsOptOutController extends Controller
{
    public function show(Request $request): View
    {
        return view('news-optout', ['done' => false, 'action' => $request->fullUrl()]);
    }

    public function store(User $user): View
    {
        $user->forceFill(['news_opt_out_at' => $user->news_opt_out_at ?? now()])->save();

        return view('news-optout', ['done' => true]);
    }
}
