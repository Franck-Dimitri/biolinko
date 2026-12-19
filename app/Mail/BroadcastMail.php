<?php

namespace App\Mail;

use App\Models\Broadcast;
use App\Models\User;
use App\Support\MailTheme;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Mail\Mailables\Headers;
use Illuminate\Support\Facades\URL;

class BroadcastMail extends Mailable
{
    public ?string $optOutUrl = null;

    public function __construct(public Broadcast $broadcast, public User $user)
    {
        if ($broadcast->isNews()) {
            $this->optOutUrl = URL::signedRoute('news.optout', ['user' => $user->id]);
        }
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: $this->broadcast->title);
    }

    public function headers(): Headers
    {
        return new Headers(text: $this->optOutUrl
            ? ['List-Unsubscribe' => "<{$this->optOutUrl}>", 'List-Unsubscribe-Post' => 'List-Unsubscribe=One-Click'] : []);
    }

    public function content(): Content
    {
        return new Content(view: 'emails.broadcast', with: ['theme' => MailTheme::for(null), 'heading' => $this->broadcast->title,
            'actionUrl' => url($this->broadcast->path())]);
    }
}
