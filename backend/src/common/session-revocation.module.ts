import { Global, Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import {
  SystemSessionState,
  SystemSessionStateSchema,
} from './schemas/system-session-state.schema';
import { SessionRevocationService } from './services/session-revocation.service';

@Global()
@Module({
  imports: [
    DatabaseModule.forFeature([
      { name: SystemSessionState.name, schema: SystemSessionStateSchema },
    ]),
  ],
  providers: [SessionRevocationService],
  exports: [SessionRevocationService],
})
export class SessionRevocationModule {}
