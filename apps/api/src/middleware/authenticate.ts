import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../db/pool.js';
import type { AuthPrincipal } from '../auth/types.js';

type TokenClaims = {
  sub: string;
  sid: string;
  email: string;
  name: string;
  platformAdmin: boolean;
  organisationId: string | null;
  roleCode: string | null;
};

/** Reject a validly signed token whose subject does not own the referenced session. */
export function sessionIdentityMatches(claims: Pick<TokenClaims, 'sub' | 'sid'>, session: { user_id: string; id: string; token_id: string }) {
  return Boolean(claims.sub && claims.sid && claims.sub === session.user_id && claims.sid === session.id && claims.sid === session.token_id);
}


export async function authenticate(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.header('authorization');
    if (!header?.startsWith('Bearer ')) {
      return res.status(401).json({ error: { code: 'AUTH_REQUIRED', message: 'Authentication required' } });
    }
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
      return res.status(503).json({ error: { code: 'AUTH_NOT_CONFIGURED', message: 'Authentication is not configured' } });
    }

    const token = header.slice(7);
    const verified = jwt.verify(token, secret);
    if (!verified || typeof verified !== 'object' || Array.isArray(verified)) {
      return res.status(401).json({ error: { code: 'INVALID_TOKEN', message: 'Authentication token is invalid or expired' } });
    }
    const claims = verified as TokenClaims;
    if (typeof claims.sub !== 'string' || typeof claims.sid !== 'string' || !claims.sub || !claims.sid ||
        typeof claims.platformAdmin !== 'boolean' || !(claims.organisationId === null || typeof claims.organisationId === 'string') ||
        !(claims.roleCode === null || typeof claims.roleCode === 'string')) {
      return res.status(401).json({ error: { code: 'INVALID_TOKEN', message: 'Authentication token is invalid or expired' } });
    }
    const session = await pool.query(
      `SELECT s.id, s.token_id, s.user_id, s.revoked_at, s.expires_at, u.status,
              u.email, u.display_name, u.is_platform_admin
         FROM auth_sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.id = $1 AND s.token_id = $2`,
      [claims.sid, claims.sid]
    );

    const row = session.rows[0];
    if (!row || !sessionIdentityMatches(claims, row) || row.revoked_at || new Date(row.expires_at).getTime() <= Date.now() || row.status !== 'ACTIVE') {
      return res.status(401).json({ error: { code: 'SESSION_INVALID', message: 'Session is invalid or expired' } });
    }

    // Privilege is always sourced from the current database user record, never a stale JWT flag.
    const isPlatformAdmin = row.is_platform_admin === true;
    if (claims.platformAdmin !== isPlatformAdmin ||
        (isPlatformAdmin && (claims.organisationId !== null || claims.roleCode !== null))) {
      return res.status(401).json({ error: { code: 'SESSION_CONTEXT_STALE', message: 'Sign in again to refresh account access' } });
    }

    let permissions: string[] = [];
    if (!isPlatformAdmin && claims.organisationId && claims.roleCode) {
      const membership = await pool.query(
        `SELECT o.status AS organisation_status
           FROM organisation_memberships m
           JOIN organisations o ON o.id = m.organisation_id
          WHERE m.user_id = $1 AND m.organisation_id = $2 AND m.role_code = $3 AND m.status = 'ACTIVE'`,
        [claims.sub, claims.organisationId, claims.roleCode]
      );
      if (!membership.rowCount) {
        return res.status(403).json({ error: { code: 'MEMBERSHIP_REVOKED', message: 'Organisation access is no longer active' } });
      }
      if (membership.rows[0].organisation_status !== 'ACTIVE') {
        return res.status(403).json({ error: { code: 'TENANT_NOT_ACTIVE', message: 'This organisation is not currently active. Contact the platform administrator.' } });
      }
      const result = await pool.query(
        'SELECT permission_code FROM role_permissions WHERE role_code = $1',
        [claims.roleCode]
      );
      permissions = result.rows.map((item) => item.permission_code);
    } else if (isPlatformAdmin && claims.organisationId === null && claims.roleCode === null) {
      const result = await pool.query(
        'SELECT permission_code FROM role_permissions WHERE role_code = $1',
        ['PLATFORM_ADMIN']
      );
      permissions = result.rows.map((item) => item.permission_code);
    }

    if (!isPlatformAdmin && (!claims.organisationId || !claims.roleCode)) {
      return res.status(401).json({ error: { code: 'SESSION_CONTEXT_STALE', message: 'Sign in again to select an organisation' } });
    }

    req.auth = {
      userId: row.user_id,
      email: row.email,
      displayName: row.display_name,
      isPlatformAdmin,
      organisationId: claims.organisationId,
      roleCode: claims.roleCode,
      sessionId: claims.sid,
      permissions
    } satisfies AuthPrincipal;

    return next();
  } catch {
    return res.status(401).json({ error: { code: 'INVALID_TOKEN', message: 'Authentication token is invalid or expired' } });
  }
}
