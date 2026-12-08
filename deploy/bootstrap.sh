#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID == 0 ]] || { echo 'Запустите от root.' >&2; exit 1; }
source /etc/os-release
[[ $ID == debian && $VERSION_ID == 12 && $(uname -m) == x86_64 ]] || { echo 'Требуется Debian 12 x86_64.' >&2; exit 1; }
for cmd in curl tar flock openssl; do command -v "$cmd" >/dev/null || { echo "Не найдена команда $cmd" >&2; exit 1; }; done
exec 8>/run/lock/retrospace-bootstrap.lock
flock -n 8
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
root=/opt/retrospace
mode=install
if [[ -L $root/current ]]; then mode=update; fi
if [[ -x $root/bin/node ]]; then
    node_real=$(readlink -f "$root/bin/node")
    export PATH="$(dirname "$node_real"):$PATH"
fi
if ! command -v node >/dev/null || ! command -v npm >/dev/null || [[ $(node -p 'process.versions.node.split(".")[0]') != 24 ]]; then
    echo 'Установите Node.js 24 LTS с npm в /usr или /opt, либо добавьте существующий каталог Node.js в PATH.' >&2
    exit 1
fi
if [[ $mode == install ]]; then
    command -v nginx >/dev/null
    test -x /root/.acme.sh/acme.sh
    nginx -t
fi
curl --proto '=https' --tlsv1.2 -fsSL --retry 3 --max-time 120 \
    https://codeload.github.com/ilyazaostrovtsev/retrospace/tar.gz/refs/heads/retrospace-studio -o "$tmp/source.tar.gz"
mkdir "$tmp/source"
tar -xzf "$tmp/source.tar.gz" --strip-components=1 -C "$tmp/source"
bash "$tmp/source/deploy/$mode.sh"
if [[ $mode == install ]]; then
    bash "$tmp/source/deploy/https.sh"
fi
curl -fsS --max-time 15 http://127.0.0.1:3100/api/health
printf '\nRetroSpace: %s завершено.\n' "$mode"
