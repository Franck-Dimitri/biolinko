<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Devise des abonnements et des retraits (boutiques hors zone FCFA) ; l'existant est camerounais : XAF. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('subscriptions', function (Blueprint $table) {
            $table->string('currency', 3)->default('XAF')->after('amount');
        });
        Schema::table('withdrawals', function (Blueprint $table) {
            $table->string('currency', 3)->default('XAF')->after('amount');
        });
    }

    public function down(): void
    {
        Schema::table('subscriptions', fn (Blueprint $table) => $table->dropColumn('currency'));
        Schema::table('withdrawals', fn (Blueprint $table) => $table->dropColumn('currency'));
    }
};
