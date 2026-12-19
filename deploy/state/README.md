# Gadgets Garden on AetherHost

Push reviewed commits to the default branch `main`. AetherHost syncs the checkout,
builds the root Dockerfile and replaces the web container on port 3000. The
generated Compose file supersedes the repository copy. The existing GitHub
webhook and revision poller handle deployment. There is no second deploy job.

## State boundary

The separate `gg-state` project lives in `/srv/aetherhost/state/gadgetsgarden`
on the same Docker host. It stays up across web releases. Never place this
directory inside the checkout. PostgreSQL 15 uses `gadgetsgarden_pg15`
and the media service uses the original `gadgetsgarden_gg_storage`. Both
volumes are external. The database entrypoint cannot initialize a blank cluster.
The first cutover used a verified logical restore into a new volume. The original
`gadgetsgarden_gg_pgdata` remains a historical snapshot only.

The AetherHost environment holds APP_KEY, APP_URL, DB_HOST (gg-db), DB_DATABASE
(gadgetsgarden), DB_USERNAME (gadget_user), DB_PASSWORD, GG_STATE_CERT
(base64 of state.crt) and GG_MEDIA_TOKEN alongside the crawler and AI settings.
Only authenticated TLS is accepted for database connections from the web app
and for image writes. The media service serves public images on port 8080
and forwards the legacy .com.ng hostname to the web container. No database
or private media port is published. Keep the application name and Docker runtime
stable because the alias points to aetherhost-gadgetsgarden-app-1.

## Operating the store

- Use backward-compatible migrations. Boot runs pending migrations only. A
  destructive migration can still remove data. Back up before schema changes.
  Avoid fresh installs, resets, forced seeds and volume pruning.
- From the state directory as root, use `docker compose ps`, `./verify.sh`
  and `./backup.sh`. The daily systemd timer runs at 02:15 UTC and retains
  roughly two weeks under /srv/aetherhost/backups/gadgetsgarden-daily.
  Check `systemctl status gg-backup.timer` and `journalctl -u gg-backup.service`.
  On success, systemd starts `gg-offsite.service`. It sends an encrypted
  archive to the dedicated Google Drive folder, downloads it for a SHA-256
  comparison, then expires matching archives older than 90 days. Failed
  transfers retry twice at ten minute intervals. Check both units separately
  with `journalctl -u gg-backup.service -u gg-offsite.service`. A successful
  local dump alone does not confirm the remote upload.
- Check the deployed revision against GitHub and probe /health, /shop,
  /admin/login and a stored product image on both hostnames. The Docker runtime
  may briefly interrupt requests as the web container is replaced.
- Roll back web changes with a reviewed revert on main. Keep the state stack.
  Use a compatible web revision after the state split. If the agent is down,
  the repository docker-compose.yml is a web-only recovery definition that
  expects the complete AetherHost .env and the same project name
  `aetherhost-gadgetsgarden`.
- Changes to this directory require a separate, deliberate host update. Copy
  tracked files without replacing local keys or environment files. Keep the
  directory root-only. Inspect the diff before running `docker compose up -d`.

## Encrypted offsite copies

Install GnuPG and rclone on the host. Configure the existing Google Drive
remote in a root-only rclone config. In /etc/aetherhost/gg-backup.env set
RCLONE_CONFIG to its absolute path and GG_DRIVE to
`gdrive:gadgetsgarden-encrypted` (replace gdrive with the configured remote).
Use a separate randomly generated passphrase in
/etc/aetherhost/gg-backup-password. Keep both files root-owned, mode 0600.
Keep another copy of the passphrase away from the server and the Drive account.
Do not regenerate it during deployments. Previous archives require the original
passphrase.

Install gg-offsite.service together with gg-backup.service and gg-backup.timer.
Run `systemctl daemon-reload`, then `systemctl start gg-backup.service` and check
the offsite journal for the verified archive name. To retry only the most
recent local backup, run `systemctl start gg-offsite.service`. A retry reuses
the original ciphertext and refuses to replace a different remote file.

For recovery, download the chosen garden-YYYYMMDDTHHMMSSZ.tar.gpg file
from the dedicated Drive folder into a private, empty directory on the
recovery node. Set `archive` to its filename. With the saved passphrase
available through the GnuPG prompt, run the following commands in Bash.

```bash
set -euo pipefail
umask 077
gpg --output snapshot.tar --decrypt "$archive"
tar xf snapshot.tar store.dump uploads.tgz app-key.env SHA256SUMS
sha256sum --check --strict SHA256SUMS
```

Continue only if decryption and all three checks succeed.

## Recovery on an isolated node

1. Verify the backup with `sha256sum -c SHA256SUMS`. Copy the tracked state
   files to the root-only state directory and create the aetherhost-net network.
2. Restore APP_KEY from app-key.env. Generate separate 32-byte random hex
   values for DB_PASSWORD and GG_MEDIA_TOKEN. Put the eight web variables in
   web.env, mode 0600, and the media token in .env, also mode 0600.
   Use GG_ROUTE_ENABLED=false until validation. Keep secrets out of Git.
3. Provision a TLS certificate with SANs gg-db and gg-media. Install state.crt
   readable by both services, and the private key as db.key owned by UID 999
   and media.key owned by UID 33, mode 0600. Set GG_STATE_CERT to the one-line
   base64 of the certificate in the web environment. Rotate before expiry.
4. Run `./restore-new.sh gadgetsgarden_restored /path/to/store.dump`. It
   rejects existing volumes. Set GG_DB_VOLUME=gadgetsgarden_restored in .env.
   Extract uploads.tgz into a new empty external Docker volume, with products/
   at its root and ownership 33:33. Set GG_IMAGE_VOLUME to that volume.
5. Start the state project, check `./verify.sh`, then test the web image with
   web.env on the isolated network. Reapply the verified credentials in the
   AetherHost vault, preserving other variables. Enable the legacy route with
   GG_ROUTE_ENABLED=true only at cutover. Install gg-backup.service,
   gg-offsite.service and gg-backup.timer in /etc/systemd/system and
   enable the timer after restoring the offsite configuration.
