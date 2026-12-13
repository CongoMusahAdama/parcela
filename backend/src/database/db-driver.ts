import { config as loadDotenv } from 'dotenv';
import { getEnvFilePaths } from '../config/env-paths';

export type DbDriver = 'postgres' | 'mongo';

let envLoaded = false;

/**
 * Feature modules are evaluated before ConfigModule.forRoot() reads the env files,
 * so load them here (same files, same "first file wins / real env wins" rules).
 */
function ensureEnvLoaded() {
  if (envLoaded) return;
  envLoaded = true;
  const paths = getEnvFilePaths();
  if (paths.length > 0) loadDotenv({ path: paths });
}

/**
 * Which database the API uses.
 * - DB_DRIVER=postgres | mongo  → explicit
 * - otherwise: postgres (Neon) when DATABASE_URL is set, else MongoDB.
 */
export function getDbDriver(): DbDriver {
  ensureEnvLoaded();
  const explicit = (process.env.DB_DRIVER ?? '').trim().toLowerCase();
  if (explicit === 'postgres' || explicit === 'pg' || explicit === 'neon') return 'postgres';
  if (explicit === 'mongo' || explicit === 'mongodb') return 'mongo';
  return process.env.DATABASE_URL?.trim() ? 'postgres' : 'mongo';
}

export function getDatabaseUrl(): string {
  ensureEnvLoaded();
  return process.env.DATABASE_URL?.trim() ?? '';
}
