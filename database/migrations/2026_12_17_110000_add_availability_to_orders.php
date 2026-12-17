<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Produits « à confirmer » : le vendeur vérifie chez son fournisseur avant que le client paie. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            // requested, confirmed, refused, expired ; null = commande payable tout de suite
            $table->string('availability', 12)->nullable()->index();
            $table->timestamp('availability_until')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['availability']);
            $table->dropColumn(['availability', 'availability_until']);
        });
    }
};
