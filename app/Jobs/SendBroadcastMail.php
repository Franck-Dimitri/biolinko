<?php

namespace App\Jobs;

use App\Mail\BroadcastMail;
use App\Models\Broadcast;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Mail;

/** Un e-mail par vendeur : une adresse en erreur n'arrête pas les autres. */
class SendBroadcastMail implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    // Un seul essai : jamais deux fois le même message
    public int $tries = 1;

    public int $timeout = 50;

    public function __construct(public int $broadcastId, public int $userId) {}

    public function handle(): void
    {
        $broadcast = Broadcast::find($this->broadcastId);
        $user = User::find($this->userId);
        if (! $broadcast) {
            return;
        }
        // Désabonné ou supprimé entre l'envoi et le passage de la file
        if (! $user || ! Broadcast::canMail($user, $broadcast->isNews())) {
            $broadcast->decrement('mail_total');

            return;
        }
        Mail::to($user->email)->send(new BroadcastMail($broadcast, $user));
        $broadcast->increment('mail_sent');
    }

    public function failed(?\Throwable $e): void
    {
        Broadcast::whereKey($this->broadcastId)->increment('mail_failed');
    }
}
