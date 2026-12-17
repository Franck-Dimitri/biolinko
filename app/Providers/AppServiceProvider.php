<?php

namespace App\Providers;

use App\Models\User;
use App\Support\ManagedAccount;
use GuzzleHttp\Client;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\ServiceProvider;
use Minishlink\WebPush\WebPush;
use Symfony\Component\EventDispatcher\EventDispatcher;
use Symfony\Component\Mailer\EventListener\DkimSignedMessageListener;
use Symfony\Component\Mailer\Transport\Dsn;
use Symfony\Component\Mailer\Transport\Smtp\EsmtpTransportFactory;
use Symfony\Component\Mime\Crypto\DkimSigner;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->app->bind(WebPush::class, fn () => new WebPush(['VAPID' => [
            'subject' => 'mailto:'.config('biolinko.contact.email', 'contact@biolinko.app'),
            'publicKey' => config('services.webpush.public_key'),
            'privateKey' => config('services.webpush.private_key'),
        ]], ['TTL' => 86400, 'urgency' => 'high'], new Client(['timeout' => 8, 'connect_timeout' => 4])));

        $this->signOutgoingMail();

        // Boutique gérée par l'équipe : un vendeur qui choisit son mot de passe par « Mot de passe oublié » prend la main
        Event::listen(PasswordReset::class, function ($event) {
            if ($event->user instanceof User && $event->user->isManaged()) {
                ManagedAccount::markClaimed($event->user);
            }
        });
    }

    /**
     * Le serveur SMTP ne signe pas les mails : sans DKIM, Gmail les classe en spam.
     * On signe donc nous-mêmes avec notre clé (sélecteur publié dans le DNS du domaine d'envoi).
     */
    private function signOutgoingMail(): void
    {
        $dkim = config('mail.dkim');
        if (! ($dkim['domain'] ?? null) || ! is_readable((string) ($dkim['key'] ?? ''))) {
            return;
        }

        Mail::extend('smtp', function (array $config) use ($dkim) {
            $events = new EventDispatcher;
            $events->addSubscriber(new DkimSignedMessageListener(
                new DkimSigner('file://'.$dkim['key'], $dkim['domain'], $dkim['selector'])
            ));

            $transport = (new EsmtpTransportFactory($events))->create(new Dsn(
                $config['scheme'] ?? (($config['port'] ?? null) == 465 ? 'smtps' : 'smtp'),
                $config['host'],
                $config['username'] ?? null,
                $config['password'] ?? null,
                $config['port'] ?? null,
                $config,
            ));

            if (isset($config['timeout'])) {
                $transport->getStream()->setTimeout($config['timeout']);
            }
            if (isset($config['local_domain'])) {
                $transport->setLocalDomain($config['local_domain']);
            }

            return $transport;
        });
    }
}
