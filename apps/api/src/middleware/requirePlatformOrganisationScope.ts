import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';

type ScopedRequest = Request & { deviceOrganisationId?: string };
const uuid = z.string().uuid();

export function requirePlatformAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.auth?.isPlatformAdmin) {
    return res.status(403).json({ error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Platform administrator access is required' } });
  }
  return next();
}

export async function requirePlatformOrganisationScope(req: Request, res: Response, next: NextFunction) {
  if (!req.auth?.isPlatformAdmin) {
    return res.status(403).json({ error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Platform administrator access is required' } });
  }

  const parsedOrganisationId = uuid.safeParse(req.params.organisationId);
  if (!parsedOrganisationId.success) {
    return res.status(400).json({ error: { code: 'INVALID_ORGANISATION_ID', message: 'A valid tenant organisation ID is required' } });
  }
  const organisationId = parsedOrganisationId.data;

  const result = await pool.query(
    "SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM'",
    [organisationId]
  );
  if (!result.rowCount) {
    return res.status(404).json({ error: { code: 'ORGANISATION_NOT_FOUND', message: 'Tenant organisation not found' } });
  }

  (req as ScopedRequest).deviceOrganisationId = organisationId;
  return next();
}
