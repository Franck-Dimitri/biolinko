<?php

namespace App\Http\Controllers\Seller;

use App\Http\Controllers\Controller;
use App\Models\SellerNotification;
use App\Support\ManagedAccount;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class NotificationController extends Controller
{
    public function index(Request $request): Response
    {
        return Inertia::render('Seller/Notifications/Index', [
            'notifications' => SellerNotification::where('user_id', $request->user()->id)->latest()->latest('id')
                ->paginate(20, ['id', 'tag', 'title', 'body', 'read_at', 'created_at']),
        ]);
    }

    /** Ouvre la page concernée et marque l'alerte comme lue. */
    public function open(Request $request, int $notification): RedirectResponse
    {
        $n = SellerNotification::where('user_id', $request->user()->id)->findOrFail($notification);
        if (! $n->read_at && ! $this->managed($request)) {
            $n->update(['read_at' => now()]);
        }

        return redirect($n->url);
    }

    public function readAll(Request $request): RedirectResponse
    {
        if (! $this->managed($request)) {
            SellerNotification::where('user_id', $request->user()->id)->whereNull('read_at')->update(['read_at' => now()]);
        }

        return back();
    }

    /** L'équipe dans l'espace du vendeur ne lit pas les alertes à sa place. */
    private function managed(Request $request): bool
    {
        return $request->session()->has(ManagedAccount::SESSION_KEY);
    }
}
