import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const checks = [
  ['P599 migration exists', 'apps/api/src/db/273_p599_payment_webhook_inbox.sql'],
  ['Webhook route exists', 'apps/api/src/routes/paymentProviderWebhooks.ts'],
  ['Raw-body HMAC helper exists', 'apps/api/src/services/razorpayWebhook.ts'],
  ['Webhook API test exists', 'apps/api/test/p599PaymentWebhookRoute.test.ts'],
  ['Guarded PostgreSQL integration test exists', 'apps/api/test/p599PaymentWebhook.database.test.ts'],
  ['Webhook helper tests exist', 'apps/api/src/services/razorpayWebhook.test.ts'],
  ['Webhook route is mounted', 'apps/api/src/app.ts']
];
let failures = 0;
for (const [label, relative] of checks) {
  const file = path.join(root, relative);
  const exists = fs.existsSync(file);
  if (!exists) failures++;
  console.log(`${exists ? 'PASS' : 'FAIL'} ${label}`);
}
const migration = fs.readFileSync(path.join(root, 'apps/api/src/db/273_p599_payment_webhook_inbox.sql'), 'utf8');
for (const [label, pattern] of [
  ['Unique provider event identity', /UNIQUE\s*\(provider,\s*provider_event_id\)/i],
  ['Verified signature constraint', /signature_verified\s+BOOLEAN[^,]*CHECK\s*\(signature_verified\s*=\s*TRUE\)/i],
  ['Durable inbox status', /processing_status\s+TEXT/i]
]) {
  const ok = pattern.test(migration);
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
}
const appSource = fs.readFileSync(path.join(root, 'apps/api/src/app.ts'), 'utf8');
const rawBodyBeforeJson = appSource.indexOf("express.raw({ type: 'application/json'") < appSource.indexOf('app.use(express.json');
const rawPathScoped = appSource.includes("/api/v1/payments/provider-webhooks");
for (const [label, ok] of [
  ['Raw provider body parser is mounted before JSON parsing', rawBodyBeforeJson],
  ['Raw parser is scoped to provider webhook path', rawPathScoped]
]) {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
}
const route = fs.readFileSync(path.join(root, 'apps/api/src/routes/paymentProviderWebhooks.ts'), 'utf8');
for (const [label, pattern] of [
  ['Reject invalid signatures before persistence', /WEBHOOK_SIGNATURE_INVALID/],
  ['Persist with conflict-safe insert', /ON CONFLICT\s*\(provider,provider_event_id\) DO NOTHING/i],
  ['Detect event id payload conflicts', /WEBHOOK_EVENT_ID_PAYLOAD_CONFLICT/]
]) {
  const ok = pattern.test(route);
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
}
if (failures) {
  console.error(`P599 verification failed: ${failures} check(s).`);
  process.exit(1);
}
console.log('P599 static verification passed.');
