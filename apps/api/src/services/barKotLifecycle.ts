export type BarKotStatus = 'NEW' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';

const transitions: Record<BarKotStatus, readonly BarKotStatus[]> = {
  NEW: ['ACCEPTED'],
  ACCEPTED: ['PREPARING'],
  PREPARING: ['READY'],
  READY: ['SERVED'],
  SERVED: [],
  CANCELLED: []
};

export type BarKotTransition =
  | { allowed: true; unchanged: true }
  | { allowed: true; unchanged: false }
  | { allowed: false; code: 'USE_TICKET_VOID_WORKFLOW' | 'INVALID_KOT_TRANSITION' };

/** Idempotent state transition policy for preparation tickets. */
export function resolveBarKotTransition(current: BarKotStatus, requested: BarKotStatus): BarKotTransition {
  if (current === requested) return { allowed: true, unchanged: true };
  if (requested === 'CANCELLED') return { allowed: false, code: 'USE_TICKET_VOID_WORKFLOW' };
  if (transitions[current].includes(requested)) return { allowed: true, unchanged: false };
  return { allowed: false, code: 'INVALID_KOT_TRANSITION' };
}
