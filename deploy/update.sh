#!/usr/bin/env bash
set -Eeuo pipefail
[[ -L /opt/retrospace/current ]] || { echo 'Сначала установите RetroSpace.' >&2; exit 1; }
exec bash "$(dirname -- "${BASH_SOURCE[0]}")/install.sh"
