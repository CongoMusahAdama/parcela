/**
 * One-time copy: MongoDB (MONGODB_URI) → Neon Postgres (DATABASE_URL).
 * Read-only on MongoDB — nothing there is changed or deleted.
 * Safe to re-run: rows are matched by the Mongo _id and overwritten.
 *
 *   npm run db:migrate-to-pg            (from backend/)
 *   MONGODB_URI=... npm run db:migrate-to-pg   (to copy from another Mongo, e.g. production)
 */
import mongoose, { Schema } from 'mongoose';
import { Pool } from 'pg';
import { OperatorSettingsSchema } from '../admin/schemas/operator-settings.schema';
import { SystemSessionStateSchema } from '../common/schemas/system-session-state.schema';
import { ParcelSchema } from '../parcels/schemas/parcel.schema';
import { PlatformAdminSchema } from '../platform/schemas/platform-admin.schema';
import { PlatformAuditEntrySchema } from '../platform/schemas/platform-audit.schema';
import { PlatformNotificationSchema } from '../platform/schemas/platform-notification.schema';
import { TransportOperatorSchema } from '../platform/schemas/transport-operator.schema';
import { StaffAccountSchema } from '../staff/schemas/staff-account.schema';
import { StationSchema } from '../stations/schemas/station.schema';
import { getDatabaseUrl } from './db-driver';
import { PgModel } from './pg-model';

const MODELS: Array<[string, Schema]> = [
  ['TransportOperator', TransportOperatorSchema],
  ['OperatorSettings', OperatorSettingsSchema],
  ['Station', StationSchema],
  ['StaffAccount', StaffAccountSchema],
  ['Parcel', ParcelSchema],
  ['PlatformAdmin', PlatformAdminSchema],
  ['PlatformAuditEntry', PlatformAuditEntrySchema],
  ['PlatformNotification', PlatformNotificationSchema],
  ['SystemSessionState', SystemSessionStateSchema],
];

async function main() {
  const databaseUrl = getDatabaseUrl(); // also loads the .env files
  const mongoUri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/parcela';
  if (!databaseUrl) throw new Error('DATABASE_URL is not set');

  const safeMongo = mongoUri.replace(/\/\/[^@/]*@/, '//***@');
  console.log(`From MongoDB: ${safeMongo}`);
  console.log(`To Postgres:  ${new URL(databaseUrl).host}`);

  const mongo = await mongoose.createConnection(mongoUri).asPromise();
  const pool = new Pool({ connectionString: databaseUrl, max: 3 });

  try {
    for (const [name, schema] of MODELS) {
      const pg = new PgModel(pool, name, schema);
      const rows = await mongo.db!.collection(pg.collectionName).find({}).toArray();
      let inserted = 0;
      let updated = 0;
      for (const raw of rows) {
        if ((await pg.upsertRaw(raw)) === 'inserted') inserted += 1;
        else updated += 1;
      }
      console.log(
        `${pg.collectionName.padEnd(24)} ${String(rows.length).padStart(5)} found · ${inserted} new · ${updated} updated`,
      );
    }
    console.log('Done. MongoDB was not modified.');
  } finally {
    await mongo.close();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Migration failed:', error);
  process.exit(1);
});
