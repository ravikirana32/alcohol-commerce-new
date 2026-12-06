import { randomUUID } from 'node:crypto';

export type TenantFixture = { id: string; name: string; slug: string };
export type OutletFixture = { id: string; organisationId: string; name: string; code: string };
export type UserFixture = { id: string; organisationId: string; email: string; role: string };

/** Deterministic-by-input fixture factories. Supply explicit IDs in snapshots; defaults are unique per test. */
export function tenantFixture(overrides: Partial<TenantFixture> = {}): TenantFixture {
  const id = overrides.id ?? randomUUID();
  return { id, name: 'P625 Test Organisation', slug: `p625-${id.slice(0, 8)}`, ...overrides };
}
export function outletFixture(organisationId: string, overrides: Partial<OutletFixture> = {}): OutletFixture {
  return { id: randomUUID(), organisationId, name: 'P625 Test Outlet', code: `T-${randomUUID().slice(0, 8)}`, ...overrides };
}
export function userFixture(organisationId: string, overrides: Partial<UserFixture> = {}): UserFixture {
  const id = overrides.id ?? randomUUID();
  return { id, organisationId, email: `p625-${id.slice(0, 8)}@example.test`, role: 'outlet_manager', ...overrides };
}
