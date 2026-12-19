#!/usr/bin/env bash
# One encrypted archive per completed snapshot, including the Laravel key.
set -euo pipefail
umask 077
source /etc/aetherhost/gg-backup.env
[[ "$GG_DRIVE" =~ ^[a-zA-Z0-9_-]+:gadgetsgarden-encrypted$ ]]
key=/etc/aetherhost/gg-backup-password
test -s "$key"
test -s "$RCLONE_CONFIG"
root=/srv/aetherhost/backups/gadgetsgarden-daily
exec 9>"$root/offsite.lock"
flock -n 9
latest=$(find "$root" -mindepth 1 -maxdepth 1 -type d -name '20??????T??????Z' -printf '%f\n' | LC_ALL=C sort | tail -1)
[[ "$latest" =~ ^20[0-9]{6}T[0-9]{6}Z$ ]]
cd "$root/$latest"
sha256sum --check --strict SHA256SUMS
name="garden-$latest.tar.gpg"
work=$(mktemp -d "$root/.upload.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
export GNUPGHOME="$work"
drive() {
    rclone --config "$RCLONE_CONFIG" --tpslimit 2 --tpslimit-burst 1 \
        --retries 5 --low-level-retries 10 --retries-sleep 20s "$@"
}

if [[ ! -s "$name" ]]; then
    tar cf - store.dump uploads.tgz app-key.env SHA256SUMS |
        gpg --batch --pinentry-mode loopback --passphrase-file "$key" \
            --symmetric --cipher-algo AES256 --compress-algo none --output "$work/$name"
    mv "$work/$name" "$name"
fi
drive copyto --immutable --checksum "$name" "$GG_DRIVE/$name"
# Download the remote bytes and compare against the encrypted source on every run.
actual=$(drive cat "$GG_DRIVE/$name" | sha256sum)
expected=$(sha256sum "$name")
[[ "${actual%% *}" == "${expected%% *}" ]] || { echo 'Offsite checksum mismatch' >&2; exit 1; }
echo "Verified encrypted offsite backup $name"
# Restrict retention to this store's dated files, after the upload has succeeded.
drive delete "$GG_DRIVE" --max-depth 1 --min-age 90d --include '/garden-20??????T??????Z.tar.gpg'
