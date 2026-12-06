import 'dotenv/config';
import { pool } from './pool.js';
const enabled = process.env.DEMO_SEED_ENABLED === 'true';
const nodeEnv = process.env.NODE_ENV ?? 'development';
const client = await pool.connect();
try {
  if (nodeEnv === 'production') throw new Error('Refusing to reset demo data in production.');
  if (!enabled) throw new Error('Set DEMO_SEED_ENABLED=true to confirm a local demo reset.');
  if ((process.env.PGDATABASE ?? '').toLowerCase().includes('prod')) throw new Error('Refusing to reset a database whose name contains "prod".');
  await client.query('BEGIN');
  const result = await client.query('SELECT COUNT(*)::int AS count FROM demo_seed_records');
  const count = Number(result.rows[0].count);
  // Revoke local demo sessions before detaching their memberships.
  await client.query(`UPDATE auth_sessions SET revoked_at=NOW() WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@demo.acp.local') AND revoked_at IS NULL`);
  const users = await client.query(`SELECT id FROM users WHERE email LIKE '%@demo.acp.local'`);
  const tracked = await client.query('SELECT table_name,primary_key FROM demo_seed_records ORDER BY id');
  const trackedRows = tracked.rows as Array<{ table_name: string; primary_key: Record<string, unknown> }>;
  const tables: string[] = [...new Set<string>(trackedRows.map((r) => String(r.table_name)))];
  const fk = await client.query(`
    SELECT child.relname AS child_table,parent.relname AS parent_table
    FROM pg_constraint c JOIN pg_class child ON child.oid=c.conrelid JOIN pg_namespace cn ON cn.oid=child.relnamespace
    JOIN pg_class parent ON parent.oid=c.confrelid JOIN pg_namespace pn ON pn.oid=parent.relnamespace
    WHERE c.contype='f' AND cn.nspname='public' AND pn.nspname='public'`);
  const set = new Set<string>(tables);
  const parents = new Map<string, Set<string>>(tables.map((t): [string, Set<string>] => [t,new Set<string>()]));
  const fkRows = fk.rows as Array<{ child_table: string; parent_table: string }>;
  for (const e of fkRows) if (set.has(String(e.child_table)) && set.has(String(e.parent_table)) && e.child_table!==e.parent_table) parents.get(String(e.child_table))!.add(String(e.parent_table));
  const degree = new Map<string, number>(tables.map((t): [string, number] => [t,0]));
  for (const deps of parents.values()) for (const parent of deps) degree.set(parent,(degree.get(parent)??0)+1);
  const queue = tables.filter((t) => degree.get(t)===0).sort(), order:string[]=[];
  while(queue.length){const t=queue.shift()!;order.push(t);for(const p of parents.get(t)??[]){const n=(degree.get(p)??1)-1;degree.set(p,n);if(n===0)queue.push(p);}}
  for(const t of tables)if(!order.includes(t))order.push(t);
  let deleted=0;
  for(const table of order){
    if(!/^[a-z_][a-z0-9_]*$/.test(table))throw new Error(`Unsafe registry table ${table}`);
    const pk=await client.query(`SELECT a.attname AS column_name FROM pg_index i JOIN pg_class t ON t.oid=i.indrelid JOIN pg_namespace n ON n.oid=t.relnamespace JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(attnum,ord) ON TRUE JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=k.attnum WHERE i.indisprimary AND n.nspname='public' AND t.relname=$1 ORDER BY k.ord`,[table]);
    const columns: string[]=pk.rows.map((r: { column_name: string })=>String(r.column_name));
    const rows=trackedRows.filter((r)=>String(r.table_name)===table);
    for(const row of rows){const key=row.primary_key as Record<string,unknown>;const where=columns.map((c,i)=>`"${c}"::text=$${i+1}`).join(' AND ');await client.query(`DELETE FROM "${table}" WHERE ${where}`,columns.map((c)=>String(key[c])));deleted++;}
  }
  await client.query('DELETE FROM demo_seed_records');
  await client.query(`UPDATE users SET status='DISABLED',is_platform_admin=FALSE,updated_at=NOW() WHERE email LIKE '%@demo.acp.local'`);
  await client.query('COMMIT');
  console.log(`Demo reset complete. Removed ${deleted} registered seed rows; ${users.rowCount??0} demo login accounts were disabled and their sessions revoked.`);
  console.log('The demo organisations/outlets are removed only if they were registered by the current seeder; manually created test records are not force-deleted.');
} catch(error) {
  await client.query('ROLLBACK').catch(()=>undefined);
  console.error('[demo-reset] aborted safely:',error instanceof Error?error.message:String(error));
  process.exitCode=1;
} finally {client.release();await pool.end();}
