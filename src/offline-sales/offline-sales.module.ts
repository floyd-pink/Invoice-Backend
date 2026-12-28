import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessEntity } from 'src/bussiness/entities/bussiness.entity';
import { InvoiceItemsModule } from 'src/invoice_items/invoice_items.module';
import { OfflineDeviceEntity } from './entities/offline-device.entity';
import { OfflineGrantEntity } from './entities/offline-grant.entity';
import { BusinessSubscriptionEntity } from 'src/business-subscription/entities/business-subscription.entity';
import { OfflineSalesController } from './offline-sales.controller';
import { OfflineSalesService } from './offline-sales.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OfflineDeviceEntity,
      OfflineGrantEntity,
      BusinessEntity,
      BusinessSubscriptionEntity,
    ]),
    InvoiceItemsModule,
  ],
  providers: [OfflineSalesService],
  controllers: [OfflineSalesController],
})
export class OfflineSalesModule {}
