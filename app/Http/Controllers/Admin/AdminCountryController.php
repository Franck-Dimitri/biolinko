<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\CountryFinances;
use Inertia\Inertia;
use Inertia\Response;

/** Portefeuille d'un pays : ses chiffres, ventes, retraits et boutiques, dans sa devise. */
class AdminCountryController extends Controller
{
    public function show(string $code): Response
    {
        $code = strtoupper($code);
        abort_unless(config("payments.countries.{$code}"), 404);

        return Inertia::render('Admin/Countries/Show', CountryFinances::detail($code));
    }
}
