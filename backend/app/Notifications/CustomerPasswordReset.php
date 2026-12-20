<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class CustomerPasswordReset extends Notification implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public function __construct(public string $token) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        // URL fragments stay out of the web server's request logs.
        $url = rtrim(config('shop.storefront_url'), '/').'/account/recover#'.http_build_query([
            'token' => $this->token,
            'email' => $notifiable->getEmailForPasswordReset(),
        ]);

        return (new MailMessage)
            ->subject('Reset your Gadgets Garden password')
            ->line('Use this link once within '.config('auth.passwords.customers.expire').' minutes to choose a new password.')
            ->action('Reset password', $url)
            ->line('If you did not request this, ignore this message. Your password has not changed.');
    }
}
