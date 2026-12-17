<?php

namespace App\Mail;

use App\Models\Order;
use App\Support\MailTheme;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/** Réponse de la boutique à une demande de disponibilité : payer maintenant, ou article indisponible. */
class AvailabilityAnswerMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public Order $order) {}

    public function envelope(): Envelope
    {
        $store = $this->order->store;

        return new Envelope(
            from: new Address((string) config('mail.from.address'), $store?->name ?: (string) config('mail.from.name')),
            replyTo: $store?->user?->email ? [new Address($store->user->email, $store->name)] : [],
            subject: $this->order->availability === 'confirmed' ? 'C’est disponible : vous pouvez payer votre commande' : 'Votre demande chez '.$store?->name,
        );
    }

    public function content(): Content
    {
        return new Content(view: 'emails.availability_answer', with: ['theme' => MailTheme::for($this->order->store)]);
    }
}
