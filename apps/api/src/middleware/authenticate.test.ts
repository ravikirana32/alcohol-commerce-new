import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pool } from '../db/pool.js';
import { authenticate, sessionIdentityMatches } from './authenticate.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('P626 authentication session identity binding', () => {
  const session = { id: 'session-1', token_id: 'session-1', user_id: 'user-1' };
  it('accepts only the session owned by the JWT subject', () => {
    expect(sessionIdentityMatches({ sub: 'user-1', sid: 'session-1' }, session)).toBe(true);
  });
  it('rejects a signed token with a different subject', () => {
    expect(sessionIdentityMatches({ sub: 'user-2', sid: 'session-1' }, session)).toBe(false);
  });
  it('rejects a mismatched session id or token id', () => {
    expect(sessionIdentityMatches({ sub: 'user-1', sid: 'other-session' }, session)).toBe(false);
    expect(sessionIdentityMatches({ sub: 'user-1', sid: '' }, session)).toBe(false);
  });
  it('rejects incomplete subject/session identity', () => {
    expect(sessionIdentityMatches({ sub: '', sid: 'session-1' }, session)).toBe(false);
  });

  it('selects the token id needed to validate a session', async () => {
    const secret = 'test-secret-with-at-least-thirty-two-characters';
    vi.stubEnv('JWT_SECRET', secret);
    const token = jwt.sign({
      sub: 'user-1',
      sid: 'session-1',
      email: 'admin@example.test',
      name: 'Test Admin',
      platformAdmin: true,
      organisationId: null,
      roleCode: null
    }, secret);
    const query = vi.spyOn(pool, 'query').mockResolvedValue({
      command: 'SELECT',
      rowCount: 1,
      oid: 0,
      fields: [],
      rows: [{
        id: 'session-1',
        token_id: 'session-1',
        user_id: 'user-1',
        revoked_at: null,
        expires_at: new Date(Date.now() + 60_000),
        status: 'ACTIVE',
        email: 'admin@example.test',
        display_name: 'Test Admin',
        is_platform_admin: true
      }]
    });
    const req = { header: () => `Bearer ${token}` } as Request;
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis()
    } as Response;
    const next = vi.fn() as NextFunction;

    await authenticate(req, res, next);

    expect(query).toHaveBeenCalledWith(expect.stringContaining('s.token_id'), ['session-1', 'session-1']);
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });
});
