<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\MassPrunable;
use Illuminate\Database\Eloquent\Model;

/** Alerte gardée dans l'onglet « Notifications » du vendeur, 90 jours. */
class SellerNotification extends Model
{
    use MassPrunable;

    protected $fillable = ['user_id', 'tag', 'title', 'body', 'url', 'read_at', 'created_at'];

    protected $casts = ['read_at' => 'datetime'];

    public function prunable(): Builder
    {
        return static::where('created_at', '<', now()->subDays(90));
    }
}
