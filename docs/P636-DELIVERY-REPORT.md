# P636 delivery report — 0.636.0-dev

Baseline: P513–P635 cumulative `0.635.0-dev`.

P636 extended the existing reporting subsystem rather than creating a parallel one. Server-side governed execution now supports Sales Overview, Sales Trend, Top Products, Inventory Movements and Finance P&L. Both ad-hoc and saved-report execution validate range and organisation-owned outlet; saved reports must be ACTIVE and organisation-owned. Evidence is generated from server-side source queries and stores row count, source-basis metadata and a deterministic SHA-256 result hash. Caller-supplied rows are no longer accepted for export evidence.

The Reports workspace now includes inventory movement and posted-journal P&L panels plus evidence-backed CSV export. Caveats remain visible: gross POS sales are not accounting revenue, inventory movement quantities are not valuation, and P&L is based only on posted journals.

Saved schedule metadata is not an active scheduler. No background execution, delivery, retries, DST handling, XLSX/PDF rendering or regulator filing is claimed.

See [implementation](P636-IMPLEMENTATION.md), [test plan](P636-TEST-PLAN.md), [status](P636-STATUS.md), `../reports/P636-*`, and the [master open-gaps register](MASTER-OPEN-GAPS-REGISTER.md).

Production status: NO-GO; all P585 release gates remain NOT_RUN.
