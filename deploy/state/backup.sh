#!/usr/bin/env bash
set -euo pipefail
umask 077
cd /srv/aetherhost/state/gadgetsgarden
root=/srv/aetherhost/backups/gadgetsgarden-daily
install -d -m 700 "$root"
exec 9>"$root/backup.lock"
flock -n 9
tmp=$(mktemp -d "$root/.incoming.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
dc(){ docker compose -p gg-state "$@"; }
dc exec -T -u postgres db pg_dump -Fc gadgetsgarden >"$tmp/store.dump"
dc exec -T -u postgres db pg_restore --list <"$tmp/store.dump" >/dev/null
dc exec -T media tar czf - -C /data . >"$tmp/uploads.tgz"
tar tzf "$tmp/uploads.tgz" >/dev/null
# The encryption key is required to read existing encrypted data after a restore.
grep '^APP_KEY=base64:' web.env >"$tmp/app-key.env"
(cd "$tmp" && sha256sum store.dump uploads.tgz app-key.env >SHA256SUMS)
mv "$tmp" "$root/$(date -u +%Y%m%dT%H%M%SZ)"
trap - EXIT
find "$root" -mindepth 1 -maxdepth 1 -type d -name '20??????T??????Z' -mtime +14 -exec rm -rf -- {} +
openssl x509 -in state.crt -checkend 2592000 -noout
