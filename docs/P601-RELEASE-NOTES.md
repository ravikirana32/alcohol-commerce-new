# P601 Release Notes — 0.601.0-dev

Adds a maker-checker reversal workflow for posted accounting journals. The original journal remains immutable; approval creates a separately posted journal with debit and credit values inverted. Reversal request and decision evidence is tenant-scoped and append-only. No automatic provider, refund, chargeback or bank actions are enabled.
