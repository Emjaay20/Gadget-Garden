# Gadgets Garden release checks

## Before merging

- Open a PR and wait for **Store checks**. Require that check on main in GitHub
  branch rules. The workflow does not deploy: the AetherHost hook can start
  immediately on a direct push to main, without waiting for CI.
- On the state host run `sudo bash deploy/state/check-backups.sh` from the
  reviewed checkout, outside the 02:15 UTC backup window. This matches the
  latest local snapshot (maximum age 36 hours) to its verified offsite upload
  in the systemd journal. It is not a remote listing or a restore test.
  Follow [the state runbook](state/README.md) for an isolated restore drill.
- Check the existing web environment. Keep `SHOP_PAYMENT_PROVIDER=disabled`
  and `MAIL_MAILER=log` until ready. Inspect outstanding orders first:
  `php artisan orders:expire-unpaid --dry-run` in the backend. The new scheduler
  releases expired unpaid reservations hourly. Deposits need staff review.
  The new migration adds a customer reset-token table, separate from staff.
  Never seed or reset production.

## Local regression

Use Node 22, PHP 8.4 and an isolated PostgreSQL database. The disposable CI
setup and exact commands are in [checks.yml](../.github/workflows/checks.yml).
For the HTTP check, use CatalogueSeeder, the Laravel API at 127.0.0.1:8109
with payments disabled, and the built storefront at 127.0.0.1:3109 with
API_URL=http://127.0.0.1:8109/api. From the repo root:

```
node deploy/check-store.mjs
node deploy/check-store.mjs --burst 100
node deploy/check-store.mjs --burst 500
node deploy/check-store.mjs --burst 1000
```

Bursts are loopback-only GETs across the homepage and three catalogue grids.
They measure HTML responses with fixture products, not distinct sessions,
media, checkout throughput or the hosted server. Public grids and product
reads may be five seconds old. The cart and order path recheck inventory.
Before a campaign, test separate sessions, unique searches, image delivery,
competing orders for the same unit, payment polls and queue latency on
isolated staging. Verify proxy client attribution before tuning checkout
and account limits: the Next proxy can make unrelated buyers share an IP.

## After release

- Run `node deploy/check-store.mjs --live` from the repo root. This only
  reads the public health, catalogue and staff login pages. The availability
  workflow schedules it twice hourly once on the default branch. Enable
  Actions notifications for failures and assign an owner; it is not paging.
- Verify scheduler and queue-worker in supervisor, check `php artisan schedule:list`
  and `php artisan queue:failed` in the backend. Inspect AetherHost logs for
  errors. Do not copy order links or credentials into incident reports.
- Review the delivery rates and free thresholds on /buying against store
  settings. Have the owners approve warranty, return, privacy, late-payment
  and refund terms before accepting deposits.

## External dependencies

- Bachs.io: implement and test a dedicated adapter with the confirmed merchant
  API, amount units, webhook authentication and reconciliation. Forward the
  required signature headers through the storefront webhook route. Confirm
  the 10% device commission basis, treatment of delivery, discounts, fees,
  instalments and reversals before enabling payments. Test duplicate, late,
  partial and failed transfers, then a controlled end-to-end purchase.
- Domain: configure DNS, HTTPS, origin and redirect rules; bypass CDN caching
  for private routes and APIs. Set APP_URL and STOREFRONT_URL to the public
  shop origin. Set NEXT_PUBLIC_SITE_URL at **build time** and update the
  live probe URL if the hosted address starts redirecting.
- Resend: verify the sender domain and DNS records. Use the existing SMTP
  transport with the provider's host, port, credentials and verified From
  address in host secrets. Restart queue workers after config changes.
  Verify signup, password reset, receipts, reminder links and status updates
  with an actual test inbox. Log mail is not delivery.
