#!/usr/bin/env bash
# Disposable database, credential and encrypted dump. Only the isolated test cluster.
set -euo pipefail
umask 077
d=$(mktemp -d)
export GNUPGHOME="$d/keyring"
mkdir "$GNUPGHOME"
openssl rand -hex 32 > "$d/passphrase"
name="restore_$(date +%s)_$$"
dc=(env -u DOCKER_HOST -u DOCKER_CONTEXT -u DOCKER_TLS -u DOCKER_TLS_VERIFY -u DOCKER_CERT_PATH docker --host=unix:///var/run/docker.sock compose -p piik_test --env-file .env.test exec -T db)
"${dc[@]}" createdb -U postgres "$name"
cleanup(){
 "${dc[@]}" dropdb -U postgres "$name"
 gpgconf --kill gpg-agent || true
 python3 -c "import shutil, sys;shutil.rmtree(sys.argv[1])" "$d"
}
trap cleanup EXIT
"${dc[@]}" pg_dump -Fc -U postgres -d postgres -n auth -n piik -n piik_history |
 gpg --batch --symmetric --cipher-algo AES256 --pinentry-mode loopback --passphrase-file "$d/passphrase" -o "$d/db.gpg"
gpg --batch --decrypt --pinentry-mode loopback --passphrase-file "$d/passphrase" "$d/db.gpg" |
 "${dc[@]}" pg_restore -U postgres --exit-on-error -d "$name"
check(){
 "${dc[@]}" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d "$1" -c "select (select count(*) from auth.users),(select count(*) from piik.accounts),(select count(*) from piik.posts),(select count(*) from piik.leads),(select count(*) from piik.messages),(select count(*) from piik_history.migrations),(select sum(octet_length(data)) from piik.photos),(select count(*) from pg_policies where schemaname='piik')"
}
before=$(check postgres)
after=$(check "$name")
test "$before" = "$after"
echo "Restore matched (auth, accounts, posts, leads, messages, migrations, photo bytes, policies) $after"
