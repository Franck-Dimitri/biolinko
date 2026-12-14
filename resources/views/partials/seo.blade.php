@php
    $meta = $meta ?? null;
    // Par défaut (espace connecté, tunnel, suivi de commande…) : pas d'indexation
    $robots = $meta['robots'] ?? ($meta ? 'index, follow, max-image-preview:large' : 'noindex, nofollow');
    $siteName = $meta['site_name'] ?? 'Biolinko';
@endphp
<meta name="robots" content="{{ $robots }}">
@if ($meta)
    @if (! empty($meta['description']))
        <meta name="description" content="{{ $meta['description'] }}">
    @endif
    @if (! empty($meta['canonical']))
        <link rel="canonical" href="{{ $meta['canonical'] }}">
    @endif
    <meta property="og:locale" content="fr_FR">
    <meta property="og:site_name" content="{{ $siteName }}">
    <meta property="og:type" content="{{ $meta['type'] ?? 'website' }}">
    <meta property="og:title" content="{{ $meta['title'] }}">
    @if (! empty($meta['description']))
        <meta property="og:description" content="{{ $meta['description'] }}">
    @endif
    @if (! empty($meta['canonical']))
        <meta property="og:url" content="{{ $meta['canonical'] }}">
    @endif
    @if (! empty($meta['image']))
        <meta property="og:image" content="{{ $meta['image'] }}">
        <meta property="og:image:alt" content="{{ $meta['title'] }}">
        <meta name="twitter:image" content="{{ $meta['image'] }}">
    @endif
    @if (! empty($meta['price']))
        <meta property="product:price:amount" content="{{ $meta['price']['amount'] }}">
        <meta property="product:price:currency" content="{{ $meta['price']['currency'] }}">
        <meta property="product:availability" content="{{ $meta['price']['availability'] }}">
    @endif
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="{{ $meta['title'] }}">
    @if (! empty($meta['description']))
        <meta name="twitter:description" content="{{ $meta['description'] }}">
    @endif
    @foreach ($meta['jsonld'] ?? [] as $schema)
        <script type="application/ld+json">{!! json_encode($schema, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) !!}</script>
    @endforeach
@else
    {{-- Pages sans fiche SEO (connexion, espace vendeur…) : un aperçu propre quand le lien est partagé sur WhatsApp --}}
    @php
        $shareTitle = match (true) {
            request()->routeIs('login') => 'Connexion à votre espace Biolinko',
            request()->routeIs('register') => 'Créez votre boutique sur Biolinko',
            request()->routeIs('password.*') => 'Mot de passe Biolinko',
            default => 'Biolinko',
        };
        $shareText = 'Gérez votre boutique en ligne : produits, commandes et paiements Mobile Money.';
    @endphp
    <meta name="description" content="{{ $shareText }}">
    <meta property="og:locale" content="fr_FR">
    <meta property="og:site_name" content="Biolinko">
    <meta property="og:type" content="website">
    <meta property="og:title" content="{{ $shareTitle }}">
    <meta property="og:description" content="{{ $shareText }}">
    <meta property="og:url" content="{{ url()->current() }}">
    <meta property="og:image" content="{{ \App\Support\Seo::url(\App\Support\Seo::DEFAULT_IMAGE) }}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="{{ $shareTitle }}">
    <meta name="twitter:description" content="{{ $shareText }}">
@endif
@if (config('services.google.site_verification'))
    <meta name="google-site-verification" content="{{ config('services.google.site_verification') }}">
@endif
