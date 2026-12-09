import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';

type OfflineScopedRequest = Request & { offlineOrganisationId?: string };
const uuid = z.string().uuid();

export async function requireOfflineOrganisationScope(req: Request, res: Response, next: NextFunction) {
  if (!req.auth) return res.status(401).json({ error: { code: 'AUTH_REQUIRED' } });

  const requested = req.query.organisationId;
  if (!req.auth.isPlatformAdmin) {
    if (!req.auth.organisationId) return res.status(403).json({ error: { code: 'ORG_CONTEXT_REQUIRED' } });
    if (requested !== undefined && requested !== req.auth.organisationId) {
      return res.status(404).json({ error: { code: 'RESOURCE_NOT_FOUND' } });
    }
    (req as OfflineScopedRequest).offlineOrganisationId = req.auth.organisationId;
    return next();
  }

  const parsed = uuid.safeParse(requested);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'OFFLINE_ORGANISATION_REQUIRED', message: 'Select a valid tenant organisation for offline operations' } });
  }
  const organisation = await pool.query(
    "SELECT id FROM organisations WHERE id=$1 AND organisation_type<>'PLATFORM'",
    [parsed.data]
  );
  if (!organisation.rowCount) {
    return res.status(404).json({ error: { code: 'ORGANISATION_NOT_FOUND', message: 'Tenant organisation not found' } });
  }

  (req as OfflineScopedRequest).offlineOrganisationId = parsed.data;
  return next();
}
