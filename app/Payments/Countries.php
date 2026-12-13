<?php

namespace App\Payments;

use App\Models\User;
use Illuminate\Contracts\Database\Query\Expression;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Pays couverts (config/payments.php) : format des numéros, opérateurs, devise.
 */
class Countries
{
    public static function get(string $code): array
    {
        $country = config('payments.countries.'.strtoupper($code));
        if (! $country) {
            throw new InvalidArgumentException("Pays non pris en charge : {$code}");
        }

        return $country + ['code' => strtoupper($code)];
    }

    /** @return array<string, array> pays ouverts aux boutiques et aux paiements */
    public static function enabled(): array
    {
        return collect(config('payments.countries'))->filter(fn ($c) => $c['enabled'])->map(fn ($c, $code) => $c + ['code' => $code])->all();
    }

    public static function isEnabled(string $code): bool
    {
        return (bool) config('payments.countries.'.strtoupper($code).'.enabled');
    }

    /**
     * Numéro au format international sans « + » (ex. 237699887766), ou exception si invalide pour ce pays.
     */
    public static function formatPhone(string $code, string $raw): string
    {
        $c = self::get($code);
        $lengths = (array) $c['digits'];
        $digits = preg_replace('/\D/', '', $raw);
        if (str_starts_with($digits, '00')) {
            $digits = substr($digits, 2);
        }
        if (str_starts_with($digits, $c['dial']) && in_array(strlen($digits) - strlen($c['dial']), $lengths, true)) {
            $digits = substr($digits, strlen($c['dial']));
        }
        // Un 0 de tête en trop (ex. 0699…) est retiré ; quand le 0 fait partie du numéro (Côte d'Ivoire), il est gardé
        if (! in_array(strlen($digits), $lengths, true) && str_starts_with($digits, '0') && in_array(strlen($digits) - 1, $lengths, true)) {
            $digits = substr($digits, 1);
        }

        if (! in_array(strlen($digits), $lengths, true)) {
            throw new InvalidArgumentException("Numéro invalide pour le {$c['name']} : ".implode(' ou ', $lengths)." chiffres attendus après +{$c['dial']}.");
        }
        if ($code === 'CM' && ! str_starts_with($digits, '6')) {
            throw new InvalidArgumentException('Seuls les numéros Mobile Money du Cameroun (+237 6XX XXX XXX) sont acceptés.');
        }

        return $c['dial'].$digits;
    }

    /** Opérateur probable d'un numéro (code court : MTN, ORANGE…), à défaut le premier du pays. */
    public static function detectOperator(string $code, string $formattedPhone): string
    {
        $c = self::get($code);
        $local = substr($formattedPhone, strlen($c['dial']));
        foreach ($c['prefixes'] ?? [] as $operator => $prefixes) {
            foreach ($prefixes as $prefix) {
                if (str_starts_with($local, $prefix)) {
                    return $operator;
                }
            }
        }

        return array_key_first($c['operators']);
    }

    /** Minimum de commande dans la devise du pays. */
    public static function minOrder(string $code): int
    {
        return (int) (config('payments.countries.'.strtoupper($code).'.min_order') ?? config('payments.min_order'));
    }

    /** Retrait minimum dans la devise du pays. */
    public static function minWithdrawal(string $code): int
    {
        return (int) (config('payments.countries.'.strtoupper($code).'.min_withdrawal') ?? config('payments.min_withdrawal'));
    }

    /** Prix mensuel d'une formule dans la devise du pays (prix FCFA de User::PLAN_PRICES à défaut). */
    public static function planPrice(string $code, string $plan): int
    {
        $plan = strtolower($plan);
        if ($plan === 'starter') {
            return 0;
        }

        return (int) (config('payments.countries.'.strtoupper($code).'.plan_prices.'.$plan) ?? User::PLAN_PRICES[$plan] ?? 0);
    }

    /** @return array<string, int> prix mensuels de toutes les formules dans la devise du pays */
    public static function planPrices(string $code): array
    {
        return collect(array_keys(User::PLAN_PRICES))->mapWithKeys(fn ($p) => [$p => static::planPrice($code, $p)])->all();
    }

    /** Fuseau horaire du pays (horaires d'ouverture des boutiques). */
    public static function timezone(?string $code): string
    {
        return config('payments.countries.'.strtoupper((string) $code).'.timezone') ?: 'Africa/Douala';
    }

    /** Symbole affiché d'une devise (XAF et XOF => FCFA, GHS => GH₵…). */
    public static function symbol(?string $currency): string
    {
        $currency = strtoupper((string) ($currency ?: 'XAF'));
        foreach (config('payments.countries') as $c) {
            if ($c['currency'] === $currency) {
                return $c['symbol'] ?? $currency;
            }
        }

        return $currency;
    }

    /** Montant lisible dans une devise : « 7 000 FCFA », « 62,50 GH₵ » (décimales seulement si utiles). */
    public static function money(float|int|string|null $amount, ?string $currency = 'XAF'): string
    {
        $amount = (float) $amount;
        $decimals = (abs($amount - round($amount)) >= 0.005) ? 2 : 0;

        return number_format($amount, $decimals, ',', ' ').' '.static::symbol($currency);
    }

    /** Pays ouverts, pour les formulaires (inscription, numéros) : code, nom, indicatif, devise. */
    public static function forForms(): array
    {
        return collect(static::enabled())->map(fn ($c) => [
            'code' => $c['code'], 'name' => $c['name'], 'dial' => $c['dial'], 'digits' => (array) $c['digits'],
            'currency' => $c['currency'], 'symbol' => $c['symbol'] ?? $c['currency'],
            'operators' => array_keys($c['operators']), 'prefixes' => $c['prefixes'] ?? (object) [],
            'plan_prices' => static::planPrices($c['code']),
        ])->values()->all();
    }

    /**
     * Valeur en FCFA d'une unité de devise, pour les totaux de l'admin (toutes boutiques confondues).
     * Même équivalence que min_order (environ 1 000 FCFA dans chaque devise) : GHS => 40, RWF => 0,43.
     */
    public static function xafRate(?string $currency): float
    {
        $currency = strtoupper((string) ($currency ?: 'XAF'));
        foreach (config('payments.countries') as $c) {
            if ($c['currency'] === $currency) {
                return round(config('payments.min_order') / ($c['min_order'] ?? config('payments.min_order')), 6);
            }
        }

        return 1.0;
    }

    /** Montant converti en FCFA (totaux et comparaisons entre boutiques de pays différents). */
    public static function toXaf(float|int|string|null $amount, ?string $currency): float
    {
        return round((float) $amount * static::xafRate($currency), 2);
    }

    /**
     * Expression SQL d'un montant converti en FCFA, à passer à sum() : Order::sum(Countries::sqlToXaf('total_client')).
     * Colonnes internes uniquement (jamais de saisie utilisateur).
     */
    public static function sqlToXaf(string $column, string $currencyColumn = 'currency'): Expression
    {
        $cases = collect(config('payments.countries'))
            ->mapWithKeys(fn ($c) => [$c['currency'] => static::xafRate($c['currency'])])
            ->reject(fn ($rate) => $rate == 1.0)
            ->map(fn ($rate, $currency) => "WHEN '{$currency}' THEN {$column} * {$rate}")
            ->implode(' ');

        return DB::raw($cases ? "CASE {$currencyColumn} {$cases} ELSE {$column} END" : $column);
    }

    /** Montant en unités mineures de la devise (ex. 10 GHS => 1000). */
    public static function toMinorUnits(string $code, float $amount): int
    {
        return (int) round($amount * 10 ** (int) (config('payments.countries.'.strtoupper($code).'.decimals') ?? 0));
    }

    /** « MTN MoMo et Orange Money » : les opérateurs du pays, pour les textes des boutiques. */
    public static function operatorsText(?string $code): string
    {
        $labels = array_values(array_unique(array_map(static::operatorLabel(...), array_keys(static::get($code ?: 'CM')['operators'] ?? []))));
        if (count($labels) < 2) {
            return $labels[0] ?? 'Mobile Money';
        }

        return implode(', ', array_slice($labels, 0, -1)).' et '.end($labels);
    }

    public static function operatorLabel(string $operator): string
    {
        return [
            'MTN' => 'MTN MoMo', 'ORANGE' => 'Orange Money', 'MOOV' => 'Moov Money', 'AIRTEL' => 'Airtel Money',
            'FREE' => 'Free Money', 'MPESA' => 'M-Pesa', 'VODACOM' => 'M-Pesa', 'TELECEL' => 'Telecel Cash', 'AIRTELTIGO' => 'AirtelTigo Money',
        ][strtoupper($operator)] ?? $operator;
    }
}
