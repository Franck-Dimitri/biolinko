<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Payments\Countries;
use App\Payments\Orders\OrderRefunds;
use App\Payments\PaymentException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AdminTransactionController extends Controller
{
    public function index(Request $request): Response
    {
        $statusFilter = $request->query('status', 'all');
        $search = trim($request->query('search', ''));

        $query = Order::with(['store', 'items', 'refunds']);

        match ($statusFilter) {
            'paid' => $query->where('payment_status', 'paid'),
            'pending' => $query->where('payment_status', 'pending'),
            'failed' => $query->where(fn ($q) => $q->where('payment_status', 'failed')->orWhere('status', 'cancelled')),
            default => null,
        };

        if (! empty($search)) {
            $query->where(function ($q) use ($search) {
                $q->where('tracking_code', 'like', "%{$search}%")
                    ->orWhere('customer_name', 'like', "%{$search}%")
                    ->orWhere('customer_phone', 'like', "%{$search}%")
                    ->orWhere('payment_reference', 'like', "%{$search}%")
                    ->orWhereHas('store', function ($sq) use ($search) {
                        $sq->where('name', 'like', "%{$search}%");
                    });
            });
        }

        $orders = $query->latest()->paginate(15)->withQueryString();

        $metrics = [
            'total_orders' => Order::count(),
            'paid_orders' => Order::where('payment_status', 'paid')->count(),
            'pending_orders' => Order::where('payment_status', 'pending')->count(),
            'cancelled_orders' => Order::where(fn ($q) => $q->where('payment_status', 'failed')->orWhere('status', 'cancelled'))->count(),
            'total_gmv' => (float) Order::where('payment_status', 'paid')->sum(Countries::sqlToXaf('total_client')),
            'total_saas_revenue' => (float) Order::where('payment_status', 'paid')->sum(Countries::sqlToXaf('saas_margin')) + (float) Order::where('payment_status', 'paid')->sum(Countries::sqlToXaf('commission_amount')),
        ];

        return Inertia::render('Admin/Transactions/Index', [
            'orders' => $orders,
            'metrics' => $metrics,
            'filters' => [
                'status' => $statusFilter,
                'search' => $search,
            ],
        ]);
    }

    /**
     * Rembourse le client par virement Mobile Money (total ou partiel).
     */
    public function refund(Request $request, Order $order, OrderRefunds $refunds): RedirectResponse
    {
        // Admin : arbitrage d'un litige
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:1'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ], ['reason.required' => 'Indiquez la raison du remboursement.']);

        try {
            $refund = $refunds->refund($order, (float) $data['amount'], $data['reason'], $request->user());
        } catch (PaymentException $e) {
            return back()->withErrors(['refund' => $e->getMessage()]);
        }

        $amount = Countries::money($refund->amount, $order->currency);

        return back()->with('message', $refund->status === 'completed'
            ? "Remboursement de {$amount} envoyé au client."
            : "Remboursement de {$amount} en cours : le client le recevra dès la confirmation de l’opérateur.");
    }
}
