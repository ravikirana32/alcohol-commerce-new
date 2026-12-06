import { describe, expect, it } from 'vitest';
import { sessionIdentityMatches } from './authenticate.js';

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
});
