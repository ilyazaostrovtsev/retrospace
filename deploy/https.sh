#!/usr/bin/env bash
set -Eeuo pipefail
[[ $EUID == 0 ]]
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
domain=retrospace.nya.pub
www=/var/www/retrospace
acme=/root/.acme.sh/acme.sh
cert=/root/cert/$domain
available=/etc/nginx/sites-available/$domain
enabled=/etc/nginx/sites-enabled/$domain
test -x "$acme"
curl -fsS http://127.0.0.1:3100/api/health >/dev/null

exec 9>/opt/retrospace/https.lock
flock -n 9
if [[ -e $enabled || -L $enabled ]]; then
    [[ -L $enabled && $(readlink -f "$enabled") == "$available" ]] || {
        echo "Неожиданный файл в $enabled" >&2
        exit 1
    }
fi
temp=$(mktemp -d /etc/nginx/sites-available/.retrospace.XXXXXXXX)
had_file=0
had_link=0
touched=0
if [[ -e $available ]]; then
    [[ -f $available && ! -L $available ]]
    cp -a "$available" "$temp/original"
    had_file=1
fi
if [[ -L $enabled ]]; then had_link=1; fi
restore() {
    status=$?
    if (( status != 0 && touched )); then
        if (( had_file )); then mv -Tf "$temp/original" "$available"; else rm -f "$available"; fi
        if (( ! had_link )); then rm -f "$enabled"; fi
        nginx -t && systemctl reload nginx || true
    fi
    rm -f "$temp/config" "$temp/original"
    rmdir "$temp"
}
trap restore EXIT
activate() {
    install -m 0644 "$1" "$temp/config"
    touched=1
    mv -Tf "$temp/config" "$available"
    if [[ ! -L $enabled ]]; then ln -s "$available" "$enabled"; fi
    nginx -t
    systemctl reload nginx
}
check_cert() {
    local info
    test -s "$cert/privkey.pem" && test -s "$cert/fullchain.pem" || return 1
    info=$(openssl x509 -in "$cert/fullchain.pem" -noout -checkhost "$domain" -checkend 0) || return 1
    [[ $info == *"Hostname $domain does match certificate"* ]]
}
mkdir -p "$www/.well-known/acme-challenge"
if ! check_cert; then
    activate "$here/http.conf"
    install -d -m 0700 "$cert"
    if ! "$acme" --install-cert -d "$domain" --ecc \
        --key-file "$cert/privkey.pem" --fullchain-file "$cert/fullchain.pem" \
        && check_cert; then
        "$acme" --issue --server letsencrypt -d "$domain" --webroot "$www" --keylength ec-256
    fi
fi
"$acme" --install-cert -d "$domain" --ecc \
    --key-file "$cert/privkey.pem" --fullchain-file "$cert/fullchain.pem" \
    --reloadcmd 'nginx -t && systemctl reload nginx'
check_cert
activate "$here/https.conf"
curl --fail --silent --show-error --max-time 12 --resolve "$domain:443:127.0.0.1" "https://$domain/api/health"
printf '\n'
