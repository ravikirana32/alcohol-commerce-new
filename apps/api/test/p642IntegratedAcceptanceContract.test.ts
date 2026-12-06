import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const matrixPath = path.resolve(process.cwd(), '../../reports/P642-INTEGRATED-ACCEPTANCE-MATRIX.json');
const matrix = JSON.parse(fs.readFileSync(matrixPath, 'utf8')) as {
  phase: string;
  scenarios: Array<{ id: string; name: string; priority: string; status: string; evidence: string }>;
};

describe('P642 integrated acceptance evidence contract', () => {
  it('defines unique end-to-end scenarios across the product domains', () => {
    expect(matrix.phase).toBe('P642');
    expect(matrix.scenarios).toHaveLength(18);
    expect(new Set(matrix.scenarios.map((scenario) => scenario.id)).size).toBe(18);
    expect(matrix.scenarios.every((scenario) => scenario.name && scenario.evidence)).toBe(true);
  });

  it('does not convert authored scenarios into runtime passes', () => {
    expect(matrix.scenarios.every((scenario) => scenario.status === 'NOT_RUN')).toBe(true);
  });

  it('includes critical controls for tenant isolation, payments, offline sync and finance', () => {
    const ids = new Set(matrix.scenarios.map((scenario) => scenario.id));
    for (const id of ['E2E-02', 'E2E-05', 'E2E-11', 'E2E-13', 'E2E-14', 'E2E-17']) {
      expect(ids.has(id)).toBe(true);
    }
  });
});
