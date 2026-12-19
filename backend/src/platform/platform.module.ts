import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { SmsModule } from '../sms/sms.module';
import { StaffModule } from '../staff/staff.module';
import { StationsModule } from '../stations/stations.module';
import { OperatorSettings, OperatorSettingsSchema } from '../admin/schemas/operator-settings.schema';
import { Parcel, ParcelSchema } from '../parcels/schemas/parcel.schema';
import {
  IncomingOrdersController,
  ShopLinkController,
  StoreOrdersController,
  PlatformBusinessesController,
  PlatformDeliveriesController,
  PlatformRidersController,
  PublicDeliveriesController,
  PublicRidersController,
} from '../deliveries/deliveries.controller';
import { BusinessesService } from '../deliveries/businesses.service';
import { DeliveryRider, DeliveryRiderSchema } from '../deliveries/delivery-rider.schema';
import { RidersService } from '../deliveries/riders.service';
import { RiderAppService } from '../deliveries/rider-app.service';
import { RiderAuthController, RiderAuthGuard, RiderMeController } from '../deliveries/rider-app.controller';
import {
  RiderDocumentRecord,
  RiderDocumentSchema,
  RiderOtp,
  RiderOtpSchema,
  RiderSession,
  RiderSessionSchema,
} from '../deliveries/rider-account.schema';
import { DeliveryBusiness, DeliveryBusinessSchema } from '../deliveries/delivery-business.schema';
import { DeliverySettings, DeliverySettingsSchema } from '../deliveries/delivery-settings.schema';
import { DeliveriesService } from '../deliveries/deliveries.service';
import { DeliveryOrder, DeliveryOrderSchema } from '../deliveries/delivery-order.schema';
import {
  PushSubscriptionRecord,
  PushSubscriptionSchema,
} from '../deliveries/push-subscription.schema';
import { PushService } from '../deliveries/push.service';
import { WalletService } from '../deliveries/wallet.service';
import { PaystackService } from '../deliveries/paystack.service';
import { BusinessPayoutCronController, PaystackWebhookController } from '../deliveries/payments.controller';
import { BusinessPayoutsService } from '../deliveries/business-payouts.service';
import { RiderWalletEntry, RiderWalletEntrySchema } from '../deliveries/wallet.schema';
import { DeliveryClaim, DeliveryClaimSchema } from '../deliveries/delivery-claim.schema';
import { PortalUpdatesModule } from './portal-updates.module';
import { PlatformAuthController } from './controllers/platform-auth.controller';
import { PlatformNotificationsController } from './controllers/platform-notifications.controller';
import { PlatformOperatorsController } from './controllers/platform-operators.controller';
import { PlatformPeopleController } from './controllers/platform-people.controller';
import { PublicOperatorsController } from './controllers/public-operators.controller';
import { PlatformAuthGuard } from './guards/platform-auth.guard';
import { PlatformAdmin, PlatformAdminSchema } from './schemas/platform-admin.schema';
import { PlatformAuditEntry, PlatformAuditEntrySchema } from './schemas/platform-audit.schema';
import {
  TransportOperator,
  TransportOperatorSchema,
} from './schemas/transport-operator.schema';
import { PlatformAuditService } from './services/platform-audit.service';
import { PlatformAuthService } from './services/platform-auth.service';
import { PlatformNotificationsService } from './services/platform-notifications.service';
import { PlatformOperatorsService } from './services/platform-operators.service';
import { PlatformPeopleService } from './services/platform-people.service';
import { PlatformWorkspaceService } from './services/platform-workspace.service';

@Module({
  imports: [
    DatabaseModule.forFeature([
      { name: PlatformAdmin.name, schema: PlatformAdminSchema },
      { name: TransportOperator.name, schema: TransportOperatorSchema },
      { name: PlatformAuditEntry.name, schema: PlatformAuditEntrySchema },
      { name: OperatorSettings.name, schema: OperatorSettingsSchema },
      { name: Parcel.name, schema: ParcelSchema },
      { name: DeliveryOrder.name, schema: DeliveryOrderSchema },
      { name: DeliverySettings.name, schema: DeliverySettingsSchema },
      { name: DeliveryBusiness.name, schema: DeliveryBusinessSchema },
      { name: DeliveryRider.name, schema: DeliveryRiderSchema },
      { name: RiderDocumentRecord.name, schema: RiderDocumentSchema },
      { name: RiderOtp.name, schema: RiderOtpSchema },
      { name: RiderSession.name, schema: RiderSessionSchema },
      { name: PushSubscriptionRecord.name, schema: PushSubscriptionSchema },
      { name: RiderWalletEntry.name, schema: RiderWalletEntrySchema },
      { name: DeliveryClaim.name, schema: DeliveryClaimSchema },
    ]),
    PortalUpdatesModule,
    StaffModule,
    SmsModule,
    StationsModule,
  ],
  controllers: [
    PlatformAuthController,
    PlatformOperatorsController,
    PlatformPeopleController,
    PlatformNotificationsController,
    PublicOperatorsController,
    PublicDeliveriesController,
    PlatformDeliveriesController,
    PlatformBusinessesController,
    PublicRidersController,
    PlatformRidersController,
    RiderAuthController,
    RiderMeController,
    IncomingOrdersController,
    StoreOrdersController,
    ShopLinkController,
    PaystackWebhookController,
    BusinessPayoutCronController,
  ],
  providers: [
    PlatformAuthService,
    PlatformAuthGuard,
    PlatformOperatorsService,
    PlatformPeopleService,
    PlatformNotificationsService,
    PlatformAuditService,
    PlatformWorkspaceService,
    DeliveriesService,
    BusinessesService,
    RidersService,
    RiderAppService,
    RiderAuthGuard,
    PushService,
    WalletService,
    PaystackService,
    BusinessPayoutsService,
  ],
  exports: [PlatformOperatorsService, PlatformAuditService],
})
export class PlatformModule {}
