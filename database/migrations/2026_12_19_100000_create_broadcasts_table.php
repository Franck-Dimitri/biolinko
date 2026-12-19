<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Messages envoyés par l'administration aux vendeurs (notification et/ou e-mail)
        Schema::create('broadcasts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('admin_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('kind', 20);
            $table->string('title', 80);
            $table->text('body');
            $table->string('page', 30);
            $table->boolean('to_all')->default(false);
            $table->unsignedInteger('recipients')->default(0);
            $table->unsignedInteger('push_total')->default(0);
            $table->unsignedInteger('mail_total')->default(0);
            $table->unsignedInteger('mail_sent')->default(0);
            $table->unsignedInteger('mail_failed')->default(0);
            $table->timestamps();
        });
        // Vendeur qui ne veut plus des nouveautés, conseils et offres par e-mail
        Schema::table('users', fn (Blueprint $t) => $t->timestamp('news_opt_out_at')->nullable());
    }

    public function down(): void
    {
        Schema::dropIfExists('broadcasts');
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('news_opt_out_at'));
    }
};
