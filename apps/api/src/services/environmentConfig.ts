// P598: support either a PostgreSQL URL or discrete PG* variables.
export const validateEnvironmentConfig = (env: Record<string, string | undefined>) => {
  const hasDatabaseUrl = Boolean(env.DATABASE_URL?.trim());
  const hasDiscreteDatabaseConfig = Boolean(
    env.PGHOST?.trim() && env.PGDATABASE?.trim() && env.PGUSER?.trim() && Boolean(env.PGPASSWORD?.length)
  );
  const missing = [
    ...(!hasDatabaseUrl && !hasDiscreteDatabaseConfig ? ['DATABASE_URL or PGHOST/PGDATABASE/PGUSER/PGPASSWORD'] : []),
    ...(!env.JWT_SECRET?.trim() ? ['JWT_SECRET'] : []),
    ...(!env.WEB_ORIGIN?.trim() ? ['WEB_ORIGIN'] : [])
  ];
  const secret = env.JWT_SECRET ?? '';
  return { ready: missing.length === 0 && secret.length >= 32, missing, weakSecret: secret.length > 0 && secret.length < 32 };
};
