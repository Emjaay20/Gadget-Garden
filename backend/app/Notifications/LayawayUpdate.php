<?php

namespace App\Notifications;

use App\Models\Order;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class LayawayUpdate extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public Order $order, public ?int $receipt = null, public bool $overdue = false) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function shouldSend(object $notifiable, string $channel): bool
    {
        return $this->receipt !== null || ($this->order->isOpen() && $this->order->layaway_due_at?->isPast() === $this->overdue);
    }

    public function toMail(object $notifiable): MailMessage
    {
        $title = $this->receipt !== null ? 'Instalment received' : ($this->overdue ? 'Reservation needs review' : 'Reservation payment reminder');
        $message = (new MailMessage)->subject($title.' — '.$this->order->reference);
        if ($this->receipt !== null) {
            $message->line('We received ₦'.number_format($this->receipt).' towards your order.');
        }
        $message->line('Remaining balance: ₦'.number_format($this->order->layawayBalance()).'.');
        if ($this->overdue) {
            $message->line('Your payment deadline has passed. Please contact us with your order reference before making another payment.');
        } elseif ($this->order->isOpen()) {
            $message->line('Payment deadline: '.$this->order->layaway_due_at->timezone('Africa/Lagos')->format('j M Y, g:i a').' WAT.');
        }

        return $message->action('View order', rtrim(config('shop.storefront_url'), '/').'/order/'.$this->order->reference);
    }
}
