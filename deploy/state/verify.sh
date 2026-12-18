#!/usr/bin/env bash
# Run as root on the AetherHost node. Compare output from both sides of a deploy.
set -euo pipefail
cd /srv/aetherhost/state/gadgetsgarden
dc(){ docker compose -p gg-state "$@"; }
dc exec -T -u postgres db psql -At -v ON_ERROR_STOP=1 -d gadgetsgarden <<'SQL'
SELECT format('SELECT %L, count(*) FROM %I', tablename, tablename)
FROM pg_tables WHERE schemaname = 'public'
AND tablename NOT IN ('cache', 'cache_locks', 'sessions')
ORDER BY tablename \gexec
SQL
dc exec -T media sh -ec 'cd /data; find products -type f -exec sha256sum {} \;' | sort
dc exec -T -u postgres db psql -At -v ON_ERROR_STOP=1 -d gadgetsgarden \
    -c "SELECT DISTINCT path FROM product_images WHERE path LIKE 'products/%'" |
    dc exec -T media sh -ec 'while read -r path; do test -s "/data/$path" || exit 1; done'
