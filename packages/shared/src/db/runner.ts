export interface MigrationFile {
  version: number;
  name: string;
  sql: string;
}

export interface SqlExecutor {
  exec(sql: string): void | Promise<void>;
  getAppliedVersions(): number[] | Promise<number[]>;
  markApplied(version: number, name: string): void | Promise<void>;
}

/**
 * Apply pending migrations. Safe to call on every app start.
 * SQLCipher/Tauri will plug the same interface later.
 */
export async function runMigrations(
  executor: SqlExecutor,
  migrations: MigrationFile[],
): Promise<{ applied: number[] }> {
  const appliedSet = new Set(await Promise.resolve(executor.getAppliedVersions()));
  const newly: number[] = [];

  for (const m of migrations) {
    if (appliedSet.has(m.version)) continue;
    await Promise.resolve(executor.exec(m.sql));
    await Promise.resolve(executor.markApplied(m.version, m.name));
    newly.push(m.version);
  }

  return { applied: newly };
}
