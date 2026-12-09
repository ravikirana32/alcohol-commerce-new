import { beforeEach, describe, expect, it, vi } from 'vitest';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../db/pool.js', () => ({ pool: { query } }));

import { requirePlatformOrganisationScope } from './requirePlatformOrganisationScope.js';

const tenantId = '00000000-0000-4000-8000-000000000201';
const response = () => ({
  status: vi.fn().mockReturnThis(),
  json: vi.fn()
});

describe('platform device tenant scope', () => {
  beforeEach(() => query.mockReset());

  it('rejects non-platform users before querying tenant data', async () => {
    const res = response();
    const next = vi.fn();
    await requirePlatformOrganisationScope({
      auth: { isPlatformAdmin: false },
      params: { organisationId: tenantId }
    } as any, res as any, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(query).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects malformed tenant IDs before querying tenant data', async () => {
    const res = response();
    const next = vi.fn();
    await requirePlatformOrganisationScope({
      auth: { isPlatformAdmin: true },
      params: { organisationId: 'not-a-uuid' }
    } as any, res as any, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(query).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('allows only an existing non-platform tenant and records the validated scope', async () => {
    query.mockResolvedValue({ rowCount: 1, rows: [{ id: tenantId }] });
    const req = {
      auth: { isPlatformAdmin: true },
      params: { organisationId: tenantId }
    };
    const next = vi.fn();

    await requirePlatformOrganisationScope(req as any, response() as any, next);

    expect(query).toHaveBeenCalledWith(
      "SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM'",
      [tenantId]
    );
    expect(req).toHaveProperty('deviceOrganisationId', tenantId);
    expect(next).toHaveBeenCalledOnce();
  });

  it('rejects a missing tenant or platform organisation', async () => {
    query.mockResolvedValue({ rowCount: 0, rows: [] });
    const res = response();
    const next = vi.fn();
    await requirePlatformOrganisationScope({
      auth: { isPlatformAdmin: true },
      params: { organisationId: tenantId }
    } as any, res as any, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(next).not.toHaveBeenCalled();
  });
});
