import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientIpThrottlerGuard, SharedThrottlerStorage } from './common/throttler/shared-throttler.storage';
import { PgService } from './database/pg.service';
import { APP_GUARD } from '@nestjs/core';
import configuration from './config/configuration';
import { SessionRevocationModule } from './common/session-revocation.module';
import { getEnvFilePaths } from './config/env-paths';
import { AdminModule } from './admin/admin.module';
import { HealthController } from './health/health.controller';
import { ParcelsModule } from './parcels/parcels.module';
import { PlatformModule } from './platform/platform.module';
import { SeedModule } from './seed/seed.module';
import { SmsModule } from './sms/sms.module';
import { StaffModule } from './staff/staff.module';
import { StationsModule } from './stations/stations.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: getEnvFilePaths(),
    }),
    // Neon Postgres when DATABASE_URL is set (or DB_DRIVER=postgres); MongoDB otherwise.
    DatabaseModule.forRoot(),
    // Strict limits are shared through Postgres so they hold on every serverless instance.
    ThrottlerModule.forRootAsync({
      inject: [{ token: PgService, optional: true }],
      useFactory: (pg?: PgService) => ({
        throttlers: [
          { name: 'default', ttl: 60_000, limit: 120 },
          { name: 'auth', ttl: 60_000, limit: 10 },
        ],
        storage: new SharedThrottlerStorage(pg),
      }),
    }),
    SessionRevocationModule,
    SeedModule,
    StationsModule,
    ParcelsModule,
    StaffModule,
    AdminModule,
    PlatformModule,
    SmsModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ClientIpThrottlerGuard,
    },
  ],
})
export class AppModule {}
