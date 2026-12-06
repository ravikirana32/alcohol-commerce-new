#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PASSWORD="${1:-}"
[[ ${#PASSWORD} -ge 14 && ${#PASSWORD} -le 128 ]] || { echo 'Demo password must be 14-128 characters.' >&2; exit 1; }
OUT="$ROOT/.demo-credentials.txt"
umask 077
{
  echo 'ACP LOCAL DEMO LOGIN CREDENTIALS'
  echo 'Environment: disposable local development only'
  echo 'All roles below use the same generated/chosen password.'
  echo 'Do not upload, commit, email or share this file.'
  echo
  printf 'Shared password: %s\n\n' "$PASSWORD"
  printf '%-22s %s\n' 'ROLE' 'LOGIN EMAIL'
  printf '%-22s %s\n' 'PLATFORM_ADMIN' 'platform.admin@demo.acp.local'
  printf '%-22s %s\n' 'RETAIL_OWNER' 'retail.owner@demo.acp.local'
  printf '%-22s %s\n' 'RETAIL_MANAGER' 'retail.manager@demo.acp.local'
  printf '%-22s %s\n' 'CASHIER' 'cashier@demo.acp.local'
  printf '%-22s %s\n' 'OUTLET_MANAGER' 'outlet.manager@demo.acp.local'
  printf '%-22s %s\n' 'BAR_OWNER' 'bar.owner@demo.acp.local'
  printf '%-22s %s\n' 'BAR_MANAGER' 'bar.manager@demo.acp.local'
  printf '%-22s %s\n' 'BARTENDER' 'bartender@demo.acp.local'
  printf '%-22s %s\n' 'BRAND_ADMIN' 'brand.admin@demo.acp.local'
  printf '%-22s %s\n' 'BRAND_ANALYST' 'brand.analyst@demo.acp.local'
  printf '%-22s %s\n' 'DISTRIBUTOR_ADMIN' 'distributor.admin@demo.acp.local'
  printf '%-22s %s\n' 'SALES_REP' 'sales.rep@demo.acp.local'
  printf '%-22s %s\n' 'AUDITOR' 'auditor@demo.acp.local'
} > "$OUT"
chmod 600 "$OUT" 2>/dev/null || true
echo "Local demo credentials written to $OUT (permissions restricted)."
