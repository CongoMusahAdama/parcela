import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { SmsLog, SmsLogSchema } from './sms-log.schema';
import { SmsService } from './sms.service';

@Module({
  imports: [DatabaseModule.forFeature([{ name: SmsLog.name, schema: SmsLogSchema }])],
  providers: [SmsService],
  exports: [SmsService],
})
export class SmsModule {}
