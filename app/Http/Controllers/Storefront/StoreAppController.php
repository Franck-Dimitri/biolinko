<?php

namespace App\Http\Controllers\Storefront;

use App\Http\Controllers\Controller;
use App\Models\Store;
use App\Support\InvoiceLogo;
use App\Support\MailTheme;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Boutique installable par ses clients (<nom>.biolinko.store) : son nom, sa couleur et son logo en icône. */
class StoreAppController extends Controller
{
    public function manifest(Request $request): JsonResponse
    {
        $store = Store::where('slug', (string) $request->attributes->get('store_host'))->where('is_published', true)->firstOrFail();
        $theme = MailTheme::for($store);
        $version = substr(md5($store->logo_url.$theme['accent'].$store->name), 0, 8);
        $icon = fn (int $size) => ['src' => "/app-icone-{$size}.png?v={$version}", 'sizes' => "{$size}x{$size}", 'type' => 'image/png', 'purpose' => 'any'];

        return response()->json([
            'id' => '/', 'name' => $store->name, 'short_name' => mb_substr($store->name, 0, 18), 'lang' => 'fr',
            'start_url' => '/?source=app', 'scope' => '/', 'display' => 'standalone',
            'background_color' => '#FFFFFF', 'theme_color' => '#FFFFFF', 'icons' => [$icon(192), $icon(512)],
        ], 200, ['Cache-Control' => 'public, max-age=3600'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }

    public function icon(Request $request, int $size)
    {
        abort_unless(in_array($size, [192, 512], true), 404);
        $store = Store::where('slug', (string) $request->attributes->get('store_host'))->where('is_published', true)->firstOrFail();

        return response(InvoiceLogo::appIcon($store, $size), 200, ['Content-Type' => 'image/png', 'Cache-Control' => 'public, max-age=86400']);
    }
}
