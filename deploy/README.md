# Deploying Gadgets Garden

Production uses [AetherHost automatic deployment from main](state/README.md).
See [release checks and outstanding dependencies](release.md) before merging.
The instructions below apply only to a separate, self-managed installation.

## Alternative Caddy installation

Three processes behind Caddy on one box:

| | Served by | Port |
|---|---|---|
| Storefront | `gg-next@storefront` | 3000 |
| Backoffice | `gg-next@backoffice` | 3001 |
| API | php-fpm, via Caddy's `php_fastcgi` | — |
| Queue worker | `gg-queue` | — |
| Scheduler | `gg-scheduler.timer` (every minute) | — |

## First time on a box

1. Install: Caddy, PHP 8.3 + fpm, Composer, Node 22, PostgreSQL 14+, git.
2. `sudo useradd -m -d /srv/gadgetsgarden deploy` and clone the repo into it.
3. `createdb gadgetsgarden` and create the role the app connects as.
4. Copy `deploy/env/*.example` into place and fill them in (below).
5. Install the units:
   ```
   sudo cp deploy/systemd/* /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now gg-next@storefront gg-next@backoffice
   sudo systemctl enable --now gg-queue.service gg-scheduler.timer
   ```
6. `sudo cp deploy/Caddyfile /etc/caddy/Caddyfile && sudo systemctl reload caddy`
7. `cd backend && php artisan migrate --force && php artisan db:seed --class=RolePermissionSeeder`
8. Create the first owner account by hand — `DatabaseSeeder` seeds **development**
   logins with the password `password` and must never be run here.

## Every deploy after that

```
ssh deploy@…
cd /srv/gadgetsgarden && ./deploy/deploy.sh
```

Migrations run before the apps restart, so new code never meets the old schema.
The script probes all three hosts afterwards and fails loudly if any is not 200.

## Payment activation

Leave `SHOP_PAYMENT_PROVIDER=disabled` until Bachs.io has its own tested gateway
and webhook handler. The legacy Xendify integration is not a substitute. A
`mock` gateway is for local development and testing only.

## Where things live

```
/srv/gadgetsgarden/
  backend/          Laravel — Caddy serves backend/public
  storefront/       Next, port 3000
  backoffice/       Next, port 3001
  deploy/           this directory
```

## When something is wrong

```
journalctl -u gg-next@storefront -n 100 -f
journalctl -u gg-queue -n 100 -f
systemctl list-timers gg-scheduler.timer
tail -f /srv/gadgetsgarden/backend/storage/logs/laravel.log
```

**If orders stop settling**, check the queue worker first — receipts are queued,
so a dead worker looks like "payments not working" to staff even though the money
has arrived and the order is correctly marked paid.

**If stock seems to be disappearing**, check the scheduler:
`orders:expire-unpaid` is what puts abandoned reservations back on the shelf, and
if the timer is not running every unfinished checkout silently removes a
one-of-a-kind machine from the catalogue.
