import { describe, expect, it } from 'vitest';
import { resolveBarKotTransition, type BarKotStatus } from './barKotLifecycle.js';

describe('bar KOT lifecycle', () => {
  const path: BarKotStatus[] = ['NEW', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED'];

  it('allows each forward preparation transition exactly once', () => {
    path.slice(0, -1).forEach((status, index) => {
      expect(resolveBarKotTransition(status, path[index + 1])).toEqual({ allowed: true, unchanged: false });
    });
  });

  it('treats a retry of the committed status as an idempotent success', () => {
    path.forEach((status) => expect(resolveBarKotTransition(status, status)).toEqual({ allowed: true, unchanged: true }));
  });

  it('rejects skipped and backwards transitions', () => {
    expect(resolveBarKotTransition('NEW', 'PREPARING')).toEqual({ allowed: false, code: 'INVALID_KOT_TRANSITION' });
    expect(resolveBarKotTransition('READY', 'PREPARING')).toEqual({ allowed: false, code: 'INVALID_KOT_TRANSITION' });
    expect(resolveBarKotTransition('SERVED', 'READY')).toEqual({ allowed: false, code: 'INVALID_KOT_TRANSITION' });
  });

  it('routes cancellation through the ticket void approval workflow', () => {
    for (const status of path.slice(0, -1)) {
      expect(resolveBarKotTransition(status, 'CANCELLED')).toEqual({ allowed: false, code: 'USE_TICKET_VOID_WORKFLOW' });
    }
  });
});
