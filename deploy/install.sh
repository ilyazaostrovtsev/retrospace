#!/usr/bin/env bash
set -Eeuo pipefail

src=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
root=/opt/retrospace
if [[ $EUID != 0 || $(uname -m) != x86_64 ]]; then
    echo 'Запустите от root на Debian 12 x86_64.' >&2
    exit 1
fi
source /etc/os-release
[[ $ID == debian && $VERSION_ID == 12 ]]
node_bin=$(command -v node)
node_bin=$(readlink -f "$node_bin")
case "$node_bin" in /usr/*|/opt/*) ;; *) echo 'Установите Node.js 24 системно.' >&2; exit 1;; esac
[[ $("$node_bin" -p 'process.versions.node.split(".")[0]') == 24 ]]
command -v npm openssl curl flock >/dev/null

umask 022
install -d -m 0755 "$root" "$root/bin" "$root/releases"
exec 9>"$root/deploy.lock"
flock -n 9
if ! id retrospace >/dev/null 2>&1; then
    useradd --system --user-group --home-dir "$root" --shell /usr/sbin/nologin retrospace
fi
ln -sfn "$node_bin" "$root/bin/node"
install -d -o retrospace -g retrospace -m 0700 "$root/data" "$root/backups"
install -d -o root -g retrospace -m 0750 "$root/config"
if [[ ! -f $root/config/retrospace.env ]]; then
    cfg=$(mktemp "$root/config/.env.XXXXXXXX")
    {
        printf 'RETRO_ORIGIN=https://retrospace.nya.pub\n'
        printf 'RETRO_DB=%s/data/retrospace.db\n' "$root"
        printf 'RETRO_BOOTSTRAP=%s\n' "$(openssl rand -hex 32)"
    } >"$cfg"
    chgrp retrospace "$cfg"
    chmod 0640 "$cfg"
    mv -T "$cfg" "$root/config/retrospace.env"
fi

release=$(mktemp -d "$root/releases/release.XXXXXXXX")
chmod 0755 "$release"
previous=$(readlink "$root/current" || true)
activated=0
rollback() {
    local status=$?
    if (( activated )); then
        if [[ -n $previous ]]; then
            ln -sfn "$previous" "$root/.next"
            mv -Tf "$root/.next" "$root/current"
            systemctl restart retrospace.service || true
        else
            systemctl stop retrospace.service || true
            rm -f "$root/current"
        fi
    fi
    echo "Установка завершилась ошибкой. Сборка осталась в $release." >&2
    exit "$status"
}
trap rollback ERR
cp -R -- "$src/public" "$src/src" "$src/server" "$src/deploy" "$src/test" "$release/"
cp -- "$src/package.json" "$src/package-lock.json" "$src/index.html" "$src/tsconfig.json" "$src/vite.config.ts" "$release/"
(
    cd "$release"
    export NODE_OPTIONS=--max-old-space-size=320 npm_config_jobs=1
    npm ci --no-audit --no-fund
    npm test
    npm run build
    npm prune --omit=dev --no-audit --no-fund
)
if [[ -n $previous ]]; then
    systemctl start retrospace-backup.service
fi
install -m 0644 "$src/deploy/retrospace.service" "$src/deploy/retrospace-backup.service" "$src/deploy/retrospace-backup.timer" /etc/systemd/system/
ln -sfn "$release" "$root/.next"
mv -Tf "$root/.next" "$root/current"
activated=1
systemctl daemon-reload
systemctl restart retrospace.service
ready=0
for attempt in {1..20}; do
    if curl --silent --fail --max-time 2 http://127.0.0.1:3100/api/health >/dev/null && systemctl is-active --quiet retrospace.service; then
        ready=1
        break
    fi
    sleep 1
done
if (( ! ready )); then
    echo 'RetroSpace не прошёл проверку запуска.' >&2
    false
fi
systemctl enable retrospace.service
systemctl enable --now retrospace-backup.timer
trap - ERR
printf 'RetroSpace запущен. Для HTTPS используйте deploy/https.sh.\n'
