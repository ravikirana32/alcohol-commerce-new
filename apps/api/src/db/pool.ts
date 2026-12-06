import pg from 'pg';

const { Pool } = pg;
const connectionString = process.env.DATABASE_URL;
const discreteConfigAvailable = Boolean(
  process.env.PGHOST && process.env.PGDATABASE && process.env.PGUSER && process.env.PGPASSWORD !== undefined
);

if (!connectionString && !discreteConfigAvailable) {
  throw new Error('Database configuration is required: set DATABASE_URL or PGHOST, PGDATABASE, PGUSER and PGPASSWORD');
}

// Prefer explicit PG* variables when supplied. This avoids URI-encoding bugs
// when a local password contains characters such as @, :, /, # or %.
export const pool = new Pool({
  ...(connectionString ? { connectionString } : {
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT ?? 5432),
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD
  }),
  max: Number(process.env.DB_POOL_MAX ?? 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000
});

pool.on('error', (error) => {
  console.error('[postgres-pool-error]', error.message);
});
