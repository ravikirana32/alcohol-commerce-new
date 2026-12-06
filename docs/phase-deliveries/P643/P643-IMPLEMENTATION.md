# P643 Implementation — Local Demo Data and Role-wise Testing

## Startup toggle
`DEMO_SEED_ON_START=false` is the default in `.env.docker.example`. `scripts/start.sh` reads this host-side setting after API/web health checks. When true it invokes the existing API demo seed command with an explicit opt-in and password. If no password is present, it generates a 48-character hex secret and stores it in the ignored local `.env` with restrictive permissions.

## Seed/reset commands
- `./scripts/demo-data.sh seed`
- `./scripts/demo-data.sh status`
- `./scripts/demo-data.sh reset`

The API seeder requires `DEMO_SEED_ENABLED=true`, `NODE_ENV` other than production, a database name that does not contain `prod`, and a 14–128 character password. Seeded fixture ownership is tracked in `demo_seed_records` created by migration 303.

## Idempotency
If registered fixtures already exist, another seed invocation does not overwrite operational fixture rows. It refreshes demo login password hashes from the supplied password and reports existing accounts. Use the explicit reset command before rebuilding a fresh baseline.

## Reset
Reset revokes sessions and removes only registry-owned rows in dependency order. Demo user rows are disabled, not physically deleted, so identity references from app audit records are not orphaned. If an unregistered app-created child record references a seeded row, FK constraints stop the transaction safely. No database volume is dropped.

## Role test guides
See `docs/demo-testing/README.md` and `docs/demo-testing/roles/`. All tests begin NOT RUN and require actual execution evidence.
