# P641 Implementation

P641 extends the P538 cryptographic device registry and P580 health reporting foundations. It does not replace device enrollment/attestation.

## Delivered
- Fleet endpoint lists organisation-owned devices and last reported health.
- Trusted devices can be bound to an outlet in the same organisation; previous active binding is released transactionally.
- Unique partial index prevents more than one active outlet binding per device.
- Remote operations are limited to FORCE_SYNC, CONFIG_REFRESH and LOCK_SESSION. Commands require a reason, expire within 1–1440 minutes, and are audited.
- Command status can be acknowledged by an authenticated organisation user. This is an administrative acknowledgement, not proof of device execution.
- Device audit events reject update/delete.
- Dedicated fleet workspace is added to Offline & Devices.
- Fleet workspace supports public-key registration, server challenge/signature verification, reasoned outlet binding/unbinding and revocation, limited command queueing, and per-device command/binding/audit history.
- Platform administrators receive cross-tenant fleet visibility plus explicit tenant-scoped management routes. Each selected tenant and device is revalidated by the API; platform-organisation targets are rejected, and history/mutations stay constrained by both tenant and device IDs.
- Platform administrators can register keys, issue and verify device challenges, bind/unbind trusted devices, queue allow-listed commands, revoke keys, and inspect tenant command/binding/audit history. Actions are recorded in the tenant device audit trail.
- Revocation releases the active outlet binding and cancels pending commands in the same transaction. Enrollment, challenge, attestation, revocation, unbinding, command expiry, and administrative acknowledgement are recorded in the append-only device audit.

## Explicit non-goals / controls
No remote wipe, arbitrary shell, executable payload, payment capture, sale, inventory posting or GL operation. A queued command is not proof of delivery or execution. Local encryption, platform secure enclave/keystore, device-side polling, mutual authentication and MDM remain open.
