#!/usr/bin/env bash
# Read-only check on the Linux state host. No Drive credentials or plaintext needed.
set -euo pipefail
fail() { echo "Backup check failed: $1" >&2; exit 1; }
systemctl is-active --quiet gg-backup.timer || fail "daily timer inactive"
for unit in gg-backup.service gg-offsite.service; do
    [[ "$(systemctl show "$unit" -p Result --value)" == success ]] || fail "$unit did not succeed"
done
root=/srv/aetherhost/backups/gadgetsgarden-daily
latest=$(find "$root" -mindepth 1 -maxdepth 1 -type d -name '20??????T??????Z' -printf '%f\n' | LC_ALL=C sort | tail -1)
[[ "$latest" =~ ^20[0-9]{6}T[0-9]{6}Z$ ]] || fail "no dated snapshot"
stamp=$(date -u -d "${latest:0:8} ${latest:9:2}:${latest:11:2}:${latest:13:2}" +%s)
age=$(( $(date -u +%s) - stamp ))
(( age >= 0 && age <= 36 * 3600 )) || fail "latest snapshot outside the 36-hour window"
journalctl --quiet -u gg-offsite.service --since="36 hours ago" -o cat --no-pager |
    grep -Fx "Verified encrypted offsite backup garden-$latest.tar.gpg" ||
    fail "no upload verification for $latest"
