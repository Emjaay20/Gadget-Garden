<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Order;
use App\Notifications\CustomerPasswordReset;
use App\Notifications\LayawayUpdate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class LaunchReadinessTest extends TestCase
{
    use RefreshDatabase;

    public function test_payment_polling_has_a_separate_limit_for_each_order_behind_the_storefront(): void
    {
        $first = Order::factory()->create();
        $second = Order::factory()->create();
        $path = '/api/shop/payments/verify';
        for ($i = 0; $i < 30; $i++) {
            $this->postJson($path, ['reference' => $first->reference])->assertOk();
        }
        $this->postJson($path, ['reference' => strtolower($first->reference)])->assertStatus(429);
        $this->postJson($path, ['reference' => $second->reference])->assertOk();
    }

    public function test_log_mail_never_receives_reset_links(): void
    {
        Notification::fake();
        config(['mail.default' => 'log']);
        $customer = Customer::factory()->create(['password' => 'old-password']);
        $this->postJson('/api/shop/auth/forgot-password', ['email' => $customer->email])->assertStatus(503);
        Notification::assertNothingSent();
        $this->assertDatabaseCount('customer_password_reset_tokens', 0);
    }

    public function test_only_registered_customers_receive_single_use_links_and_sessions_are_revoked(): void
    {
        Notification::fake();
        config(['shop.storefront_url' => 'https://shop.example.test', 'mail.default' => 'smtp']);
        $customer = Customer::factory()->create(['password' => 'old-password']);
        $customer->createToken('browser');
        $guest = Customer::factory()->create(['password' => null]);
        $endpoint = '/api/shop/auth/forgot-password';
        $expected = $this->postJson($endpoint, ['email' => 'unknown@example.test'])->assertOk()->json();
        foreach ([$guest, $customer, $customer] as $recipient) {
            $this->postJson($endpoint, ['email' => $recipient->email])->assertOk()->assertExactJson($expected);
        }
        Notification::assertSentTimes(CustomerPasswordReset::class, 1);
        $link = Notification::sent($customer, CustomerPasswordReset::class)->first()->toMail($customer)->actionUrl;
        $this->assertStringStartsWith('https://shop.example.test/account/recover#', $link);
        parse_str(parse_url($link, PHP_URL_FRAGMENT), $credentials);
        $credentials += ['password' => 'replacement-password', 'password_confirmation' => 'replacement-password'];
        $reset = '/api/shop/auth/reset-password';
        $this->postJson($reset, ['token' => 'invalid'] + $credentials)->assertUnprocessable();
        $this->assertSame(1, $customer->tokens()->count());
        $this->postJson($reset, $credentials)->assertOk();
        $this->assertTrue(Hash::check('replacement-password', $customer->refresh()->password));
        $this->assertSame(0, $customer->tokens()->count());
        $this->postJson($reset, $credentials)->assertUnprocessable();
    }

    public function test_reset_expires(): void
    {
        Notification::fake();
        config(['mail.default' => 'smtp']);
        $customer = Customer::factory()->create(['password' => 'old-password']);
        $this->postJson('/api/shop/auth/forgot-password', ['email' => $customer->email])->assertOk();
        $token = Notification::sent($customer, CustomerPasswordReset::class)->first()->token;
        $this->travel(31)->minutes();
        $this->postJson('/api/shop/auth/reset-password', [
            'token' => $token, 'email' => $customer->email,
            'password' => 'changed-password', 'password_confirmation' => 'changed-password',
        ])->assertUnprocessable();
    }

    public function test_paid_deposits_get_reminders_and_are_not_auto_cancelled(): void
    {
        Notification::fake();
        $order = Order::factory()->create([
            'payment_mode' => 'layaway', 'layaway_paid_amount' => 120000, 'subtotal' => 123000, 'total' => 128000,
            'layaway_due_at' => now()->addDays(2), 'reserved_until' => now()->addDays(2),
        ]);
        $this->assertSame(8000, $order->nextPaymentMinimum());
        foreach ([0, 0, 25, 24] as $hours) {
            $this->travel($hours)->hours();
            $this->artisan('orders:remind-layaway')->assertSuccessful();
        }
        Notification::assertSentTimes(LayawayUpdate::class, 3);
        $this->artisan('orders:expire-unpaid')->assertSuccessful();
        $this->assertTrue($order->refresh()->isOpen());
        $this->postJson('/api/shop/payments/initialize', ['reference' => $order->reference])->assertUnprocessable();
        $this->actingAs($this->sales())->getJson('/api/orders/'.$order->reference)
            ->assertOk()->assertJsonPath('data.needs_deposit_review', true)
            ->assertJsonPath('data.layaway_balance', 8000);
    }
}
