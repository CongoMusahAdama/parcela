import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Schema } from 'mongoose';
import { Pool } from 'pg';
import { getDatabaseUrl } from './db-driver';
import { PgModel } from './pg-model';

/** Owns the Neon/Postgres connection pool and one PgModel per Mongoose model name. */
@Injectable()
export class PgService implements OnApplicationShutdown {
  private readonly logger = new Logger(PgService.name);
  readonly pool: Pool;
  private readonly models = new Map<string, PgModel>();

  constructor() {
    const connectionString = getDatabaseUrl();
    if (!connectionString) {
      throw new Error('DATABASE_URL must be set when DB_DRIVER=postgres');
    }
    this.pool = new Pool({
      connectionString,
      max: Number(process.env.PG_POOL_MAX ?? 5),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
    });
    this.pool.on('error', (error) => this.logger.error(`Postgres pool error: ${error.message}`));
    const host = (() => {
      try {
        return new URL(connectionString).host;
      } catch {
        return 'postgres';
      }
    })();
    this.logger.log(`Using Postgres database at ${host}`);
  }

  model(name: string, schema: Schema): PgModel {
    let model = this.models.get(name);
    if (!model) {
      model = new PgModel(this.pool, name, schema);
      this.models.set(name, model);
    }
    return model;
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }
}
