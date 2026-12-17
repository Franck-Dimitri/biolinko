<?php

namespace Database\Seeders;

use App\Models\Customer;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\PageVisit;
use App\Models\Product;
use App\Models\PromoCode;
use App\Models\SmartLink;
use App\Models\StoreReview;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Données de démonstration (local uniquement) pour la boutique d'un vendeur :
 * produits, clients, commandes sur 30 jours, avis, codes promo, pack, visites et portefeuille.
 * Relançable : les données « demo » précédentes sont remplacées.
 *   DEMO_EMAIL=vendeur@exemple.com php artisan db:seed --class=DemoStoreSeeder
 */
class DemoStoreSeeder extends Seeder
{
    public function run(): void
    {
        if (app()->isProduction()) {
            $this->command?->error('Données de démonstration refusées en production.');

            return;
        }
        $user = User::where('email', env('DEMO_EMAIL'))->first();
        $store = $user?->store;
        if (! $store) {
            $this->command?->error('Vendeur ou boutique introuvable.');

            return;
        }

        DB::transaction(function () use ($store) {
            $this->clean($store);

            $catalog = [
                ['Robe wax évasée', 'Robes', 18000, null, 12, 'Coton wax 100 %, coupe évasée, longueur genou. Tailles S à XL.'],
                ['Ensemble pagne deux pièces', 'Ensembles', 25000, 21000, 6, 'Haut ajusté et jupe portefeuille en pagne. Fait main à Douala.'],
                ['Chemise homme bazin', 'Hommes', 15000, null, 9, 'Bazin riche, col mao, manches longues.'],
                ['Jupe crayon kente', 'Jupes', 12000, null, 2, 'Kente tissé, fermeture éclair au dos.'],
                ['Sac en raphia', 'Accessoires', 9500, null, 15, 'Raphia tressé main, doublure coton, anses en cuir.'],
                ['Boucles d’oreilles perles', 'Accessoires', 4500, 3500, 30, 'Perles de verre et fermoir doré. Légères.'],
                ['Kaba brodé', 'Robes', 22000, null, 4, 'Kaba ample, broderie au col, coton léger.'],
                ['Foulard satin imprimé', 'Accessoires', 6000, null, 0, 'Satin 90 × 90 cm, motif géométrique.'],
            ];
            $products = collect($catalog)->map(fn ($p) => Product::create([
                'store_id' => $store->id, 'title' => $p[0], 'slug' => 'demo-'.Str::slug($p[0]), 'category' => $p[1],
                'price_vendor' => $p[2], 'is_promo' => (bool) $p[3], 'promo_price' => $p[3], 'stock' => $p[4], 'description' => $p[5],
                'min_order_quantity' => 1, 'is_active' => true, 'fulfillment' => 'stock', 'images' => [],
            ]));

            $people = [['Awa Ngono', 'Douala'], ['Jean Mbarga', 'Yaoundé'], ['Mireille Fotso', 'Douala'], ['Serge Ekotto', 'Yaoundé'], ['Grace Nana', 'Bafoussam'],
                ['Ibrahim Moussa', 'Garoua'], ['Linda Tchamba', 'Douala'], ['Paul Ndongo', 'Kribi'], ['Carine Essomba', 'Yaoundé'], ['Yannick Kamga', 'Douala'],
                ['Sandrine Abena', 'Limbé'], ['Arnaud Tsafack', 'Douala']];
            $customers = collect($people)->map(fn ($c, $i) => Customer::create([
                'name' => $c[0], 'city' => $c[1], 'phone' => '+2376900000'.str_pad((string) $i, 2, '0', STR_PAD_LEFT),
                'email' => 'demo.client'.$i.'@example.test', 'delivery_address' => 'Quartier '.['Akwa', 'Bastos', 'Bonapriso', 'Mvan', 'Ndokoti'][$i % 5],
            ]));

            // 26 commandes sur 30 jours : livrées, payées en attente, en livraison, impayées, annulées
            $statuses = ['delivered', 'delivered', 'delivered', 'paid', 'in_delivery', 'delivered', 'pending', 'delivered', 'paid', 'cancelled'];
            for ($n = 0; $n < 26; $n++) {
                $customer = $customers[$n % $customers->count()];
                $status = $statuses[$n % count($statuses)];
                $date = now()->subDays(29 - (int) floor($n * 29 / 25))->setTime(9 + $n % 10, ($n * 7) % 60);
                $lines = $products->shuffle()->take(1 + $n % 3);
                $subtotal = 0;
                $items = [];
                foreach ($lines as $p) {
                    $qty = 1 + ($n + $p->id) % 2;
                    $unit = (float) ($p->is_promo ? $p->promo_price : $p->price_vendor);
                    $subtotal += $unit * $qty;
                    $items[] = [$p, $qty, $unit];
                }
                $delivery = $customer->city === 'Douala' ? 1500 : 3000;
                $vendor = $subtotal + $delivery;
                $fee = round($vendor * 0.035);
                $paid = $status !== 'pending' && $status !== 'cancelled';
                $order = Order::create([
                    'store_id' => $store->id, 'customer_id' => $customer->id, 'tracking_code' => 'BLK-DEMO-'.str_pad((string) ($n + 1), 4, '0', STR_PAD_LEFT),
                    'customer_name' => $customer->name, 'customer_phone' => $customer->phone, 'customer_email' => $customer->email,
                    'city' => $customer->city, 'address_details' => $customer->delivery_address,
                    'subtotal' => $subtotal, 'delivery_fee' => $delivery, 'price_vendor' => $vendor, 'saas_margin' => 0, 'api_fee' => $fee,
                    'total_client' => $vendor + $fee, 'payment_operator' => $n % 2 ? 'ORANGE' : 'MTN', 'payment_status' => $paid ? 'paid' : ($status === 'cancelled' ? 'failed' : 'pending'),
                    'status' => $status, 'paid_at' => $paid ? $date : null, 'commission_rate' => 10,
                    'commission_amount' => $paid ? round($subtotal * 0.10) : 0,
                    'delivered_at' => $status === 'delivered' ? $date->copy()->addDays(2) : null,
                    'received_confirmed_at' => $status === 'delivered' && $n % 2 ? $date->copy()->addDays(2) : null,
                    'funds_release_at' => $paid ? $date->copy()->addDays(7) : null,
                    'funds_released_at' => $status === 'delivered' ? $date->copy()->addDays(3) : null,
                ]);
                $order->forceFill(['created_at' => $date, 'updated_at' => $date])->save();
                foreach ($items as [$p, $qty, $unit]) {
                    OrderItem::create(['order_id' => $order->id, 'product_id' => $p->id, 'product_title' => $p->title, 'quantity' => $qty,
                        'unit_price_vendor' => $unit, 'total_price_vendor' => $unit * $qty]);
                }
            }

            // Fichier client : commandes et dépenses par client
            foreach ($customers as $c) {
                $paidOrders = Order::where('store_id', $store->id)->where('customer_id', $c->id)->where('payment_status', 'paid');
                DB::table('store_customer')->insert(['store_id' => $store->id, 'customer_id' => $c->id, 'total_orders_count' => $paidOrders->count(),
                    'total_spent' => $paidOrders->sum('total_client'), 'last_order_at' => $paidOrders->max('paid_at'), 'created_at' => now(), 'updated_at' => now()]);
            }

            foreach ([[5, 'Robe magnifique, tissu de qualité. Livrée en 2 jours.', 0], [5, 'Très bon service, vendeuse réactive sur WhatsApp.', null], [4, 'Le sac est joli, un peu plus petit que prévu.', 4],
                [5, 'Deuxième commande, toujours parfait.', 1], [4, 'Bonne qualité, livraison un peu longue à Bafoussam.', null], [5, 'Les boucles d’oreilles sont superbes !', 5]] as $i => $r) {
                StoreReview::create(['store_id' => $store->id, 'product_id' => $r[2] !== null ? $products[$r[2]]->id : null, 'customer_name' => 'Démo · '.$customers[$i]->name,
                    'customer_city' => $customers[$i]->city, 'rating' => $r[0], 'comment' => $r[1], 'is_verified' => true, 'is_featured' => true]);
            }

            PromoCode::create(['store_id' => $store->id, 'code' => 'DEMO10', 'type' => 'percent', 'value' => 10, 'min_subtotal' => 10000, 'used_count' => 3, 'is_active' => true]);
            PromoCode::create(['store_id' => $store->id, 'code' => 'DEMOFETES', 'type' => 'fixed', 'value' => 2000, 'max_uses' => 50, 'used_count' => 0, 'is_active' => true, 'ends_at' => now()->addDays(20)]);

            $pack = $products->take(2);
            $packSubtotal = $pack->sum('price_vendor');
            SmartLink::create(['store_id' => $store->id, 'title' => 'Pack robe + sac (démo)', 'code' => 'DEMOPACK'.$store->id, 'discount_type' => 'percent', 'discount_value' => 10,
                'subtotal_amount' => $packSubtotal, 'total_amount' => round($packSubtotal * 0.9), 'views_count' => 48, 'sales_count' => 3, 'is_active' => true,
                'items' => $pack->map(fn ($p) => ['product_id' => $p->id, 'product_name' => $p->title, 'image_url' => null, 'unit_price' => (float) $p->price_vendor, 'quantity' => 1, 'line_total' => (float) $p->price_vendor])->values()->all()]);

            // Visites des 30 derniers jours (pays, sources, appareils)
            $sources = ['whatsapp', 'whatsapp', 'whatsapp', 'instagram', 'tiktok', 'facebook', 'direct', 'google'];
            $countries = ['CM', 'CM', 'CM', 'CM', 'CM', 'GA', 'FR', 'CI'];
            for ($d = 29; $d >= 0; $d--) {
                foreach (range(1, 6 + (29 - $d) % 9) as $v) {
                    $visitor = substr(md5($store->id.'-'.$d.'-'.$v), 0, 16);
                    PageVisit::create(['store_id' => $store->id, 'day' => now()->subDays($d)->toDateString(), 'page' => $v % 3 ? 'home' : 'product',
                        'path' => '/demo', 'country' => $countries[($d + $v) % 8], 'device' => $v % 5 ? 'mobile' : 'desktop',
                        'source' => $sources[($d * 3 + $v) % 8], 'visitor' => $visitor]);
                }
            }

            // Portefeuille recalculé depuis les commandes payées
            $orders = Order::where('store_id', $store->id)->where('payment_status', 'paid')->get();
            $available = $orders->whereNotNull('funds_released_at')->sum(fn ($o) => $o->sellerNet());
            $held = $orders->whereNull('funds_released_at')->sum(fn ($o) => $o->sellerNet());
            Wallet::updateOrCreate(['store_id' => $store->id], ['balance_available' => $available, 'balance_held' => $held, 'balance_pending' => 0]);
        });

        $this->command?->info("Boutique « {$store->name} » remplie avec des données de démonstration.");
    }

    private function clean($store): void
    {
        $orders = Order::where('store_id', $store->id)->where('tracking_code', 'like', 'BLK-DEMO-%')->pluck('id');
        OrderItem::whereIn('order_id', $orders)->delete();
        Order::whereIn('id', $orders)->delete();
        $customerIds = Customer::where('email', 'like', 'demo.client%@example.test')->pluck('id');
        DB::table('store_customer')->where('store_id', $store->id)->whereIn('customer_id', $customerIds)->delete();
        Customer::whereIn('id', $customerIds)->delete();
        Product::where('store_id', $store->id)->where('slug', 'like', 'demo-%')->delete();
        StoreReview::where('store_id', $store->id)->where('customer_name', 'like', 'Démo · %')->delete();
        PromoCode::where('store_id', $store->id)->where('code', 'like', 'DEMO%')->delete();
        SmartLink::where('store_id', $store->id)->where('code', 'like', 'DEMOPACK%')->delete();
        PageVisit::where('store_id', $store->id)->where('path', '/demo')->delete();
    }
}
