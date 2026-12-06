# P598 Release Notes — 0.598.0-dev

- Establishes the uploaded P586–P597 codebase as the P598 baseline.
- Aligns application version metadata to `0.598.0-dev`.
- Removes PostgreSQL password URI interpolation from Docker Compose; API and migration containers use private-network PG variables.
- Adds migration advisory locking and actionable failure diagnostics.
- Adds API contract/environment configuration tests and browser session/RBAC tests.
- Adds unified test commands and updates the current phase/runbook.

This is a development release. Docker startup, PostgreSQL migration execution, API/browser test execution and production gates remain pending.
