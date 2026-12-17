<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Minishlink\WebPush\VAPID;

/** Crée les clés des notifications dans .env, une seule fois : les changer désinscrirait tous les vendeurs. */
class PushKeys extends Command
{
    protected $signature = 'push:keys';

    protected $description = 'Crée les clés des notifications de l’application (.env)';

    public function handle(): int
    {
        $path = app()->environmentFilePath();
        $env = (string) file_get_contents($path);
        if (preg_match('/^VAPID_PUBLIC_KEY=\S+/m', $env)) {
            $this->info('Les clés existent déjà : rien n’a été changé.');

            return self::SUCCESS;
        }
        $keys = VAPID::createVapidKeys();
        $env = preg_replace('/^VAPID_(PUBLIC|PRIVATE)_KEY=.*\R?/m', '', $env);
        file_put_contents($path, rtrim($env)."\n\nVAPID_PUBLIC_KEY={$keys['publicKey']}\nVAPID_PRIVATE_KEY={$keys['privateKey']}\n", LOCK_EX);
        $this->info('Clés ajoutées dans .env. En production, relancez « php artisan optimize » et « php artisan queue:restart ».');

        return self::SUCCESS;
    }
}
