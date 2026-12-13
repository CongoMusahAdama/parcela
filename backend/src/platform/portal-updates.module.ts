import { Module } from '@nestjs/common';
import { DatabaseFeatureModule, DatabaseModule } from '../database/database.module';
import {
  PlatformNotification,
  PlatformNotificationSchema,
} from './schemas/platform-notification.schema';
import { PortalUpdatesInboxService } from './services/portal-updates-inbox.service';

/** Shared inbox for HQ / lead / staff dashboards (avoids circular Platform↔Staff imports). */
@Module({
  imports: [
    DatabaseModule.forFeature([
      { name: PlatformNotification.name, schema: PlatformNotificationSchema },
    ]),
  ],
  providers: [PortalUpdatesInboxService],
  exports: [DatabaseFeatureModule, PortalUpdatesInboxService],
})
export class PortalUpdatesModule {}
