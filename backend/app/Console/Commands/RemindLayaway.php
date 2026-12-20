<?php

namespace App\Console\Commands;

use App\Models\Order;
use App\Notifications\LayawayUpdate;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;

class RemindLayaway extends Command
{
    protected $signature = 'orders:remind-layaway';

    protected $description = 'Remind deposit holders three days and one day before the deadline, then flag overdue plans';

    public function handle(): int
    {
        $orders = Order::query()->where('payment_mode', Order::PAYMENT_MODE_LAYAWAY)
            ->where('status', Order::PENDING_PAYMENT)->where('layaway_paid_amount', '>', 0)
            ->where('layaway_due_at', '<=', now()->addDays(3));

        foreach ($orders->lazyById() as $order) {
            $due = $order->layaway_due_at;
            $stage = $due->isPast() ? 'overdue' : ($due->lte(now()->addDay()) ? 'tomorrow' : 'soon');
            $key = "layaway:{$order->id}:{$due->timestamp}:{$stage}";
            if (! Cache::add($key, true, now()->addDays(90))) {
                continue;
            }
            try {
                if ($stage === 'overdue') {
                    Log::warning('Overdue deposit requires staff review; stock remains reserved.', ['order_id' => $order->id]);
                }
                Notification::route('mail', $order->contact_email)
                    ->notify(new LayawayUpdate($order, overdue: $stage === 'overdue'));
            } catch (\Throwable $e) {
                Cache::forget($key);
                report($e);
            }
        }

        return self::SUCCESS;
    }
}
