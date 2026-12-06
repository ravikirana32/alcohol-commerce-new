#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
command -v docker >/dev/null 2>&1 || { echo 'Docker is required.' >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo 'Docker Compose v2 is required.' >&2; exit 1; }
ACTION="${1:-help}"
read_env() { sed -n "s/^$1=//p" .env 2>/dev/null | tail -1 | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"; }
case "$ACTION" in
  seed)
    [[ -f .env ]] || { echo 'Run ./scripts/start.sh first to create .env and start services.' >&2; exit 1; }
    STORED_PASSWORD="$(read_env DEMO_SEED_PASSWORD)"
    if [[ -n "${DEMO_SEED_PASSWORD:-}" ]]; then PASSWORD="$DEMO_SEED_PASSWORD"; elif [[ -n "$STORED_PASSWORD" ]]; then PASSWORD="$STORED_PASSWORD"; else
      read -r -s -p 'Choose shared local demo password (14-128 chars): ' PASSWORD; printf '\n'
    fi
    [[ ${#PASSWORD} -ge 14 && ${#PASSWORD} -le 128 ]] || { echo 'Password must be 14-128 characters.' >&2; exit 1; }
    docker compose exec -T -e DEMO_SEED_ENABLED=true -e DEMO_SEED_PASSWORD="$PASSWORD" api npm run db:seed:demo --workspace @acp/api
    "$ROOT/scripts/write-demo-credentials.sh" "$PASSWORD"
    unset PASSWORD
    ;;
  reset)
    [[ -f .env ]] || { echo 'No .env found.' >&2; exit 1; }
    echo 'This removes only registered demo fixture rows and disables demo logins.'
    read -r -p 'Type RESET-DEMO to continue: ' CONFIRM
    [[ "$CONFIRM" == 'RESET-DEMO' ]] || { echo 'Reset cancelled.'; exit 0; }
    docker compose exec -T -e DEMO_SEED_ENABLED=true api npm run db:seed:demo:reset --workspace @acp/api
    rm -f .demo-credentials.txt
    ;;
  status)
    docker compose exec -T postgres psql -U acp -d acp -c "SELECT COUNT(*) AS registered_seed_rows FROM demo_seed_records; SELECT display_name,status FROM organisations WHERE display_name LIKE 'ACP Local Demo%' ORDER BY display_name; SELECT COUNT(*) AS demo_users FROM users WHERE email LIKE '%@demo.acp.local';"
    ;;
  *)
    echo 'Usage: ./scripts/demo-data.sh {seed|reset|status}'
    exit 2
    ;;
esac
