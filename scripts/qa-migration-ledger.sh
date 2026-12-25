#!/usr/bin/env bash
# CI-only disposable resources; no host DB, application network or real credentials.
set -Eeuo pipefail
image="${1:?baseline image required}"
root=$(cd "$(dirname "$0")/.." && pwd)
suffix="$(date +%s)-$$"
net="reklaio-ledger-qa-$suffix"; db="reklaio-ledger-db-$suffix"; vol="reklaio-ledger-uploads-$suffix"
cleanup(){
  docker rm -f "$db" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
  docker volume rm "$vol" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker network create --internal "$net" >/dev/null
docker run -d --name "$db" --network "$net" --network-alias ledger-db --tmpfs /var/lib/postgresql/data:rw --memory=768m --cpus=1 -e POSTGRES_USER=ledgerqa -e POSTGRES_PASSWORD=synthetic-only -e POSTGRES_DB=reklaio_ledger_scratch postgres:17-bookworm >/dev/null
ready=0
for i in {1..30}; do
  if docker exec "$db" sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -c "SELECT 1"' 2>/dev/null | grep -qx 1; then ready=1; break; fi
  sleep 1
done
test "$ready" = 1
docker run --rm --network "$net" --memory=1g --cpus=1 \
 -e REKLAIO_LEDGER_TEST_DATABASE_URL=postgresql://ledgerqa:synthetic-only@ledger-db:5432/reklaio_ledger_scratch \
 --mount "type=bind,source=$root/tests,target=/app/tests,readonly" \
 --mount "type=bind,source=$root/portainer-stack.yml,target=/app/portainer-stack.yml,readonly" \
 --entrypoint node "$image" --test --test-concurrency=1 tests/migration-baseline-pg.test.mjs tests/migration-ledger-pg.test.mjs tests/migration-ledger.test.mjs tests/upload-init.test.mjs
docker volume create "$vol" >/dev/null
runvol(){ docker run --rm --network none --mount "type=volume,source=$vol,target=/uploads" alpine:3.22 sh -ec "$1"; }
runvol 'mkdir -p /uploads && chown 1001:1001 /uploads && chmod 700 /uploads; test "$(stat -c "%u:%g %a" /uploads)" = "1001:1001 700"; mkdir -p /uploads/nested; printf synthetic >/uploads/nested/evidence; chown 1234:2345 /uploads/nested/evidence; chmod 640 /uploads/nested/evidence'
runvol 'before="$(stat -c "%u:%g %a" /uploads/nested/evidence) $(sha256sum /uploads/nested/evidence)"; mkdir -p /uploads && chown 1001:1001 /uploads && chmod 700 /uploads; after="$(stat -c "%u:%g %a" /uploads/nested/evidence) $(sha256sum /uploads/nested/evidence)"; test "$before" = "$after"; test "$(stat -c "%u:%g %a" /uploads)" = "1001:1001 700"; echo upload_repeat_preserves_child=PASS'
