@extends('emails.layout')

@section('content')
<p style="margin: 0 0 12px;">Bonjour {{ $user->name }},</p>
<p style="margin: 0 0 12px;">{!! nl2br(e($broadcast->body)) !!}</p>
@include('emails.partials.button', ['url' => $actionUrl, 'label' => 'Ouvrir Biolinko'])
@if ($optOutUrl)
    <p style="margin: 18px 0 0; font-size: 12.5px; color: #8B8A83;">Vous ne voulez plus de nouveautés ni de conseils ? <a href="{{ $optOutUrl }}" style="color: #8B8A83;">Me désabonner</a></p>
@endif
@endsection
