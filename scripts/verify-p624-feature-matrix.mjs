import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const matrix = JSON.parse(read('docs/MASTER-FEATURE-TRACEABILITY-MATRIX.json'));
const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
const gates = JSON.parse(read('reports/P585-PRODUCTION-RELEASE-GATES.json'));
const checks = [];
const check = (name, fn) => {
  const ok = Boolean(fn());
  checks.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`);
};
const ids = matrix.rows.map((r) => r.id);
const allowed = new Set(matrix.status_vocabulary);
check('matrix retains at least the original 54 requirement rows', () => matrix.rows.length >= 54);
check('requirement IDs are unique', () => new Set(ids).size === ids.length);
check('requirement IDs are non-empty', () => ids.every((id) => typeof id === 'string' && id.trim()));
check('all statuses use approved vocabulary', () => matrix.rows.every((r) => allowed.has(r.status)));
check('every requirement has a source evidence reference', () => matrix.rows.every((r) => r.source_evidence && r.source_evidence.trim()));
check('every requirement has an assessment', () => matrix.rows.every((r) => r.assessment && r.assessment.trim()));
check('every requirement has a target phase or deferral', () => matrix.rows.every((r) => r.target_phase && r.target_phase.trim()));
check('Markdown matrix exists and has table rows', () => read('docs/MASTER-FEATURE-TRACEABILITY-MATRIX.md').split('\n').filter((l) => /^\| [A-Z]{2,3}-\d{3}(?:-\d{2})? \|/.test(l)).length === matrix.rows.length);
check('CSV matrix row count matches the authoritative JSON matrix', () => read('docs/MASTER-FEATURE-TRACEABILITY-MATRIX.csv').trim().split('\n').length === matrix.rows.length + 1);
check('product scope names all seven applications', () => {
  const s = read('docs/PRODUCT-SCOPE.md');
  return ['Platform Super Admin','Retailer Admin and Retail POS','Bar Admin and Bar POS','Brand Portal','Distributor Portal','Trade Partner App','Consumer Experience'].every((x) => s.includes(x));
});
check('matrix covers every named product application', () => [
  matrix.rows.some((r) => r.id === 'PLT-001'),
  matrix.rows.some((r) => r.id === 'RET-001'),
  matrix.rows.some((r) => r.id === 'BAR-001'),
  matrix.rows.some((r) => r.id === 'BRD-001'),
  matrix.rows.some((r) => r.id === 'DST-001'),
  matrix.rows.some((r) => r.id === 'TRD-001'),
  matrix.rows.some((r) => r.id === 'CON-001')
].every(Boolean));
check('dedicated Brand and Distributor Portals remain separate from Trade Partners', () => matrix.rows.find((r) => r.id === 'BRD-001')?.source_evidence.includes('BrandPortalWorkspace.tsx') && !matrix.rows.find((r) => r.id === 'BRD-001')?.assessment.includes('shared TradePortalWorkspace') && matrix.rows.find((r) => r.id === 'DST-001')?.source_evidence.includes('DistributorPortalWorkspace.tsx') && !matrix.rows.find((r) => r.id === 'DST-001')?.assessment.includes('shared TradePortalWorkspace'));
check('native mobile app absence is recorded', () => matrix.rows.find((r) => r.id === 'MOB-001')?.status === 'NOT_STARTED');
check('consumer legal gate remains backend-only and feature-flagged pending approval', () => matrix.rows.find((r) => r.id === 'CON-001')?.status === 'BACKEND_ONLY' && read('apps/api/src/routes/customerExperience.ts').includes("CONSUMER_DISCOVERY_ENABLED==='true'"));
check('P585 has 13 mandatory gates', () => gates.gates.length === 13);
check('P585 gates are not falsely marked passed', () => gates.gates.every((g) => g.status === 'NOT_RUN'));
check('current phase is centralized and matches the package version', () => read('docs/CURRENT-PHASE.md').includes(pkg.version));
check('package versions align', () => pkg.version === read('VERSION').trim() && lock.version === pkg.version && lock.packages[''].version === pkg.version && lock.packages['apps/api'].version === pkg.version && lock.packages['apps/web'].version === pkg.version);
check('gap register P624 section and current title exist', () => /^# Cumulative Gap Register — P513–P\d+/.test(read('docs/GAP-REGISTER.md')) && read('docs/GAP-REGISTER.md').includes('## P624 — Product requirements traceability'));
check('future roadmap links to matrix and programme', () => read('docs/FUTURE-FIX-ROADMAP.md').includes('MASTER-FEATURE-TRACEABILITY-MATRIX.md') && read('docs/FUTURE-FIX-ROADMAP.md').includes('P642'));
check('assessment points to the traceability baseline', () => read('docs/FINAL-PRODUCTION-ROADMAP.md').includes('MASTER-FEATURE-TRACEABILITY-MATRIX.md'));
check('complete delivery programme is retained in docs', () => fs.existsSync(path.join(root, 'docs/COMPLETE-DELIVERY-PROGRAMME-P624-P642.md')));
check('P624 implementation/test/status/report docs exist', () => ['docs/P624-IMPLEMENTATION.md','docs/P624-TEST-PLAN.md','docs/P624-STATUS.md','docs/P624-DELIVERY-REPORT.md','manifests/P624-CUMULATIVE-MANIFEST.json'].every((p) => fs.existsSync(path.join(root,p))));
check('no migration or runtime route change is declared', () => JSON.parse(read('manifests/P624-CUMULATIVE-MANIFEST.json')).databaseMigration === null && JSON.parse(read('manifests/P624-CUMULATIVE-MANIFEST.json')).runtimeBehaviourChanged === false);
const failed = checks.filter((c) => !c.ok);
console.log(`\nP624 static checks: ${checks.length - failed.length}/${checks.length} passed`);
if (failed.length) process.exit(1);
