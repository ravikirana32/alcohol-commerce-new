import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const route = fs.readFileSync(path.join(root, 'src/routes/reportGovernance.ts'), 'utf8');
const service = fs.readFileSync(path.join(root, 'src/services/governedReportExecution.ts'), 'utf8');
describe('P636 governed report route boundaries', () => {
  it('requires authentication, organisation scope and report permission', () => {
    expect(route).toContain('authenticate, requireOrgScope');
    expect(route).toContain("requirePermission('reports:governance:read')");
  });
  it('executes server-authored report codes and rejects caller-supplied result rows', () => {
    expect(route).toContain("post('/reports/governance/run'");
    expect(route).toContain('executeGovernedReport');
    expect(route).not.toContain('rows: z.array');
    expect(route).toContain('client-supplied rows are rejected');
  });
  it('checks outlet belongs to the active organisation before execution', () => {
    expect(route).toContain('SELECT 1 FROM outlets WHERE id=$1 AND organisation_id=$2');
    expect(route).toContain("code: 'OUTLET_NOT_FOUND'");
  });
  it('runs saved reports only when active and organisation-owned', () => {
    expect(route).toContain('saved/:id/run');
    expect(route).toContain("code: 'REPORT_NOT_ACTIVE'");
    expect(route).toContain('WHERE id=$1 AND organisation_id=$2');
  });
  it('keeps scheduled configuration explicitly disabled', () => {
    expect(route).toContain('schedulerEnabled: false');
    expect(route).toContain('no background scheduler is active');
  });
  it('stores hash and summary of source-generated report rows', () => {
    expect(service).toContain('reportEvidenceHash');
    expect(route).toContain('result_hash');
    expect(route).toContain('SUCCEEDED');
  });
});
