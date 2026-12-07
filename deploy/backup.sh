#!/usr/bin/env bash
set -Eeuo pipefail
root=/opt/retrospace
: "${RETRO_DB:?RETRO_DB отсутствует}"
test -f "$RETRO_DB"
umask 077
exec 8>"$root/backups/.lock"
flock 8
output=$(mktemp "$root/backups/retrospace-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXXXX.db")
if ! "$root/bin/node" "$root/current/server/backup.mjs" "$output"; then
    rm -f "$output"
    exit 1
fi
find "$root/backups" -maxdepth 1 -type f -name 'retrospace-*.db' -mtime +30 -delete
printf '%s\n' "$output"
