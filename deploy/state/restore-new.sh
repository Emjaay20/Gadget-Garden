#!/usr/bin/env bash
# Restore to a brand-new, isolated volume only. No production database is dropped.
set -euo pipefail
umask 077
volume=${1:?new volume name}
dump=${2:?pg_dump archive}
[[ "$volume" =~ ^gadgetsgarden_[a-zA-Z0-9_-]+$ && -s "$dump" ]]
if docker volume inspect "$volume" >/dev/null 2>&1; then
    echo "Refusing to overwrite $volume" >&2
    exit 1
fi
password=$(sed -n 's/^DB_PASSWORD=//p' web.env)
[[ "$password" =~ ^[a-f0-9]{64}$ ]]
docker volume create "$volume"
name="gg-restore-$$"
docker run -d --network none --name "$name" -v "$volume:/var/lib/postgresql/data" \
    -e POSTGRES_INITDB_ARGS='--locale=C --encoding=UTF8 --auth-local=peer' \
    -e POSTGRES_DB=gadgetsgarden -e POSTGRES_PASSWORD="$(openssl rand -hex 32)" postgres:15-bookworm >/dev/null
trap 'docker stop -t 60 "$name" >/dev/null && docker rm "$name" >/dev/null' EXIT
pg(){ docker exec -i -u postgres "$name" "$@"; }
for i in {1..60}; do
    if pg pg_isready -h 127.0.0.1 -U postgres -d gadgetsgarden -q; then break; fi
    sleep 1
done
pg pg_isready -h 127.0.0.1 -U postgres -d gadgetsgarden
pg psql -v ON_ERROR_STOP=1 -d gadgetsgarden <<SQL
SET password_encryption = 'scram-sha-256';
CREATE ROLE gadget_user LOGIN PASSWORD '$password';
ALTER DATABASE gadgetsgarden OWNER TO gadget_user;
GRANT ALL ON SCHEMA public TO gadget_user;
SQL
pg pg_restore --exit-on-error --single-transaction -d gadgetsgarden < "$dump"
pg psql -v ON_ERROR_STOP=1 -d gadgetsgarden -c 'SELECT (SELECT count(*) FROM products) products, (SELECT count(*) FROM product_images) images, (SELECT count(*) FROM users) users, (SELECT count(*) FROM migrations) migrations'
