#!/usr/bin/env bash
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL to a disposable PostgreSQL test database}"
node --input-type=module <<'NODE'
const u = new URL(process.env.DATABASE_URL);
const db = decodeURIComponent(u.pathname.replace(/^\//, '')).toLowerCase();
if (!['postgres:', 'postgresql:'].includes(u.protocol) || !['localhost','127.0.0.1','::1'].includes(u.hostname) || !/(^|[_-])test([_-]|$)/.test(db)) {
  throw new Error('Refusing database operation: DATABASE_URL must target loopback PostgreSQL and a database name containing a distinct test token (e.g. acp_test).');
}
console.log(`Approved disposable test database target: ${u.hostname}/${db}`);
NODE
npm run db:migrate --workspace @acp/api
