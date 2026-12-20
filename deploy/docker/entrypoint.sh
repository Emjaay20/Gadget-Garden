#!/usr/bin/env bash
set -euo pipefail

# AetherHost replaces this container on every deploy. Never bootstrap a new store.
: "${APP_KEY:?Missing the existing Laravel key}" "${APP_URL:?}" "${DB_HOST:?}" "${DB_DATABASE:?}" "${DB_USERNAME:?}" "${DB_PASSWORD:?}"
: "${GG_MEDIA_TOKEN:?}" "${GG_STATE_CERT:?Missing pinned state certificate}"
export APP_ENV=production APP_DEBUG=false APP_NAME="Gadgets Garden"
export LOG_CHANNEL="${LOG_CHANNEL:-stderr}" LOG_LEVEL="${LOG_LEVEL:-warning}"
export DB_CONNECTION=pgsql DB_SSLMODE=verify-full DB_SSLROOTCERT=/run/gg-state.crt
export CACHE_STORE=database QUEUE_CONNECTION=database SESSION_DRIVER=database
export SHOP_PAYMENT_PROVIDER="${SHOP_PAYMENT_PROVIDER:-disabled}" MAIL_MAILER="${MAIL_MAILER:-log}"
if [[ "$SHOP_PAYMENT_PROVIDER" == mock ]]; then
    echo "Refusing to run the mock payment provider in production." >&2
    exit 1
fi
export MAIL_FROM_ADDRESS="${MAIL_FROM_ADDRESS:-hello@gadgetsgarden.ng}"
export GG_MEDIA_URL=https://gg-media:8443

printf '%s' "$GG_STATE_CERT" | base64 -d > "$DB_SSLROOTCERT"
cd /app/backend
mkdir -p storage/framework/{cache,sessions,views} storage/logs bootstrap/cache
chown -R www-data:www-data storage bootstrap/cache

# Verify the original schema and media mount before applying migrations.
php -r '
$db = new PDO("pgsql:host=".getenv("DB_HOST").";dbname=".getenv("DB_DATABASE").";sslmode=verify-full;sslrootcert=".getenv("DB_SSLROOTCERT"), getenv("DB_USERNAME"), getenv("DB_PASSWORD"));
if (!$db->query("SELECT 1 FROM migrations LIMIT 1")->fetchColumn()) {
    throw new RuntimeException("Refusing to migrate an empty store");
}'
curl -fsS --max-time 10 --cacert "$DB_SSLROOTCERT" -H "Authorization: Bearer $GG_MEDIA_TOKEN" "$GG_MEDIA_URL/ready" >/dev/null
php artisan config:cache
php artisan migrate --force --no-interaction
php artisan route:cache
php artisan event:cache
chown -R www-data:www-data storage bootstrap/cache

exec /usr/bin/supervisord -c /etc/supervisor/conf.d/supervisord.conf
