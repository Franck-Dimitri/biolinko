<?php

namespace App\Jobs;

use App\Models\PushSubscription;
use App\Support\Push;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\ContentEncoding;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;

/** Envoie une notification à tous les appareils d'un vendeur ; un appareil désinscrit est oublié. */
class SendPush implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    // Un seul essai : mieux vaut une alerte perdue (il reste l'e-mail) que reçue plusieurs fois
    public int $tries = 1;

    public int $timeout = 50;

    public function __construct(public int $userId, public array $message) {}

    public function handle(): void
    {
        $devices = PushSubscription::where('user_id', $this->userId)->get();
        if ($devices->isEmpty() || ! Push::enabled()) {
            return;
        }

        $push = app(WebPush::class);
        foreach ($devices as $d) {
            $push->queueNotification(new Subscription($d->endpoint, $d->public_key, $d->auth_token, ContentEncoding::aes128gcm), json_encode($this->message, JSON_UNESCAPED_UNICODE));
        }
        foreach ($push->flush() as $report) {
            if ($report->isSubscriptionExpired()) {
                // Retenu : si le téléphone représente cette inscription morte, il doit en créer une neuve
                Cache::put('push-dead:'.PushSubscription::hashOf($report->getEndpoint()), true, now()->addDays(90));
                PushSubscription::where('endpoint_hash', PushSubscription::hashOf($report->getEndpoint()))->delete();
            } elseif (! $report->isSuccess()) {
                Log::warning('Notification non remise', ['user_id' => $this->userId, 'err' => mb_substr($report->getReason(), 0, 200)]);
            }
        }
    }
}
