-- P619: version comparison evidence and enforce idempotent fingerprint identity.
ALTER TABLE p614_reconciliation_comparison_evidence
  ADD COLUMN IF NOT EXISTS policy_version varchar(16),
  ADD COLUMN IF NOT EXISTS fingerprint_algorithm varchar(40);

-- P614/P615/P618 historical rows intentionally remain NULL and are reported as
-- LEGACY_UNVERSIONED by the replay endpoint; do not invent a version retroactively.
CREATE UNIQUE INDEX IF NOT EXISTS uq_p614_comparison_org_fingerprint
  ON p614_reconciliation_comparison_evidence(organisation_id, comparison_fingerprint)
  WHERE comparison_fingerprint IS NOT NULL;

ALTER TABLE p614_reconciliation_comparison_evidence
  ADD CONSTRAINT p619_comparison_policy_version_check
  CHECK (policy_version IS NULL OR policy_version IN ('P619'));

ALTER TABLE p614_reconciliation_comparison_evidence
  ADD CONSTRAINT p619_comparison_fingerprint_algorithm_check
  CHECK (fingerprint_algorithm IS NULL OR fingerprint_algorithm IN ('P619_CANONICAL_JSON_V1'));
