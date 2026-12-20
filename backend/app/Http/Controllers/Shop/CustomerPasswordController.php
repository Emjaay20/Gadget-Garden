<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Notifications\CustomerPasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;

class CustomerPasswordController extends Controller
{
    public function requestLink(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email', 'max:255']]);
        if (in_array(config('mail.default'), ['log', 'array'], true)) {
            return response()->json(['message' => 'Password recovery email is not available yet. Please contact the store.'], 503);
        }
        Password::broker('customers')->sendResetLink($data + [
            fn ($query) => $query->whereNotNull('password'),
        ], function (Customer $customer, string $token) {
            $customer->notify(new CustomerPasswordReset($token));
        });

        return response()->json(['message' => 'If you have an account, check your inbox for a reset link.']);
    }

    public function reset(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'token' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'min:8', 'max:128', 'confirmed'],
        ]);

        $status = DB::transaction(function () use ($data) {
            Customer::where('email', $data['email'])->lockForUpdate()->first();

            return Password::broker('customers')->reset($data + [
                fn ($query) => $query->whereNotNull('password'),
            ], function (Customer $customer, string $password) {
                $customer->forceFill(['password' => $password])->save();
                $customer->tokens()->delete();
            });
        });

        if ($status !== Password::PASSWORD_RESET) {
            return response()->json(['message' => 'This link is invalid or has expired. Request a new one.'], 422);
        }

        return response()->json(['message' => 'Password updated. Sign in with your new password.']);
    }
}
