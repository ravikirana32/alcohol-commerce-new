import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../db/pool.js', () => ({ pool: { query: vi.fn() } }));

import type { Request, Response } from 'express';
import { pool } from '../db/pool.js';
import { requireOfflineOrganisationScope } from './requireOfflineOrganisationScope.js';

const tenantId = '00000000-0000-4000-8000-000000000101';
const otherTenantId = '00000000-0000-4000-8000-000000000102';

function harness(auth: Record<string, unknown>, query: Record<string, unknown>) {
  const req = { auth, query } as unknown as Request;
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
  const next = vi.fn();
  return { req, res, next };
}

describe('offline organisation scope', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps tenant users bound to their authenticated organisation', async () => {
    const { req, res, next } = harness({ organisationId: tenantId, isPlatformAdmin: false }, { organisationId: otherTenantId });

    await requireOfflineOrganisationScope(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(next).not.toHaveBeenCalled();
    expect(pool.query).not.toHaveBeenCalled();
  });

  it('uses the authenticated organisation for tenant users without a scope override', async () => {
    const { req, res, next } = harness({ organisationId: tenantId, isPlatformAdmin: false }, {});

    await requireOfflineOrganisationScope(req, res, next);

    expect((req as Request & { offlineOrganisationId?: string }).offlineOrganisationId).toBe(tenantId);
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
    expect(pool.query).not.toHaveBeenCalled();
  });

  it('requires Platform Admin to select a tenant organisation', async () => {
    const { req, res, next } = harness({ organisationId: null, isPlatformAdmin: true }, {});

    await requireOfflineOrganisationScope(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(next).not.toHaveBeenCalled();
    expect(pool.query).not.toHaveBeenCalled();
  });

  it('validates the selected tenant before setting request scope', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ id: tenantId }], rowCount: 1 } as never);
    const { req, res, next } = harness({ organisationId: null, isPlatformAdmin: true }, { organisationId: tenantId });

    await requireOfflineOrganisationScope(req, res, next);

    expect(pool.query).toHaveBeenCalledWith(
      "SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM'",
      [tenantId]
    );
    expect((req as Request & { offlineOrganisationId?: string }).offlineOrganisationId).toBe(tenantId);
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('rejects unknown or platform organisations as tenant scopes', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [], rowCount: 0 } as never);
    const { req, res, next } = harness({ organisationId: null, isPlatformAdmin: true }, { organisationId: tenantId });

    await requireOfflineOrganisationScope(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(next).not.toHaveBeenCalled();
  });
});
