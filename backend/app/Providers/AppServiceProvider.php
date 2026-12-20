<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Unrelated buyers can share a storefront proxy IP. Bound both the
        // aggregate load and the calls for each order (one tab polls 10/min).
        RateLimiter::for('payment-poll', function (Request $request) {
            $reference = $request->input('reference');
            $key = is_string($reference) && strlen($reference) <= 32
                ? strtoupper(trim($reference)) : 'invalid';

            return [
                Limit::perMinute(600)->by('proxy:'.$request->ip()),
                Limit::perMinute(30)->by('order:'.$key),
            ];
        });
    }
}
