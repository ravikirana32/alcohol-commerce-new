import type { Request, Response, NextFunction } from 'express';
import { pool } from '../db/pool.js';

export function requireEntitlement(entitlementCode: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (req.auth?.isPlatformAdmin || !req.auth?.organisationId) return next();

    const result = await pool.query(
      `SELECT p.entitlements -> $2 AS entitlement
         FROM tenant_subscriptions s
         JOIN subscription_plans p ON p.id = s.plan_id
        WHERE s.organisation_id = $1
        ORDER BY s.starts_at DESC
        LIMIT 1`,
      [req.auth.organisationId, entitlementCode]
    );
    if (result.rows[0]?.entitlement === false) {
      return res.status(403).json({
        error: {
          code: 'SUBSCRIPTION_ENTITLEMENT_REQUIRED',
          message: `The current subscription does not include ${entitlementCode}.`
        }
      });
    }
    return next();
  };
}
