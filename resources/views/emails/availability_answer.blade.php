@php
    $yes = $order->availability === 'confirmed';
    $first = trim(explode(' ', (string) $order->customer_name)[0]);
    $heading = $yes ? 'C’est disponible' : 'Article indisponible';
    $preheader = $yes ? 'Réglez votre commande pour la réserver.' : 'Vous n’avez rien payé.';
@endphp
@extends('emails.layout')

@section('content')
@if ($yes)
    <p style="margin: 0 0 12px;">Bonjour {{ $first }}, {{ $theme['name'] }} a vérifié : votre commande est disponible. Payez avant le {{ $order->availability_until?->timezone(config('payments.countries.'.($order->payment_country ?: 'CM').'.timezone', 'Africa/Douala'))->locale('fr')->isoFormat('dddd D MMMM [à] HH[h]mm') }} pour la réserver.</p>
    @include('emails.partials.order_items', ['order' => $order])
    @include('emails.partials.button', ['url' => \App\Support\StoreUrl::payment($order), 'label' => 'Payer ma commande'])
@else
    <p style="margin: 0 0 12px;">Bonjour {{ $first }}, {{ $theme['name'] }} a vérifié : votre demande n’est malheureusement pas disponible en ce moment. Vous n’avez rien payé.</p>
    @include('emails.partials.button', ['url' => \App\Support\StoreUrl::home($order->store), 'label' => 'Voir les autres articles'])
@endif
@endsection
