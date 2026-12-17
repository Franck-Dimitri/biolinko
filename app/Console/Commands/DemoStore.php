<?php

namespace App\Console\Commands;

use App\Models\Store;
use Database\Seeders\DemoStoreSeeder;
use Illuminate\Console\Command;

/**
 * Transforme une boutique en vitrine de démonstration, ou retire la démonstration.
 * Les produits, commandes et l'argent déjà présents ne sont pas touchés.
 */
class DemoStore extends Command
{
    protected $signature = 'boutique:demo {slug : Adresse de la boutique} {--retirer : Enlever les données de démonstration}';

    protected $description = 'Remplit une boutique avec des données de démonstration (paiements coupés)';

    public function handle(DemoStoreSeeder $seeder): int
    {
        $store = Store::where('slug', $this->argument('slug'))->first();
        if (! $store) {
            $this->error('Boutique introuvable.');

            return self::FAILURE;
        }
        if ($this->option('retirer')) {
            $seeder->clean($store);
            $store->forceFill(['is_demo' => false])->save();
            $this->info('Démonstration retirée : les paiements sont de nouveau actifs.');

            return self::SUCCESS;
        }

        // Le drapeau d'abord : aucun client ne doit pouvoir payer un article fictif
        $store->forceFill(['is_demo' => true, 'is_published' => true, 'is_configured' => true])->save();
        $seeder->fill($store);
        $this->info("« {$store->name} » est prête : {$store->products()->count()} produits, {$store->orders()->count()} commandes.");

        return self::SUCCESS;
    }
}
