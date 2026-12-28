import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessEntity } from 'src/bussiness/entities/bussiness.entity';
import { InvoiceItemsModule } from 'src/invoice_items/invoice_items.module';
import { OfflineDeviceEntity } from './entities/offline-device.entity';
import { OfflineSalesController } from './offline-sales.controller';
import { OfflineSalesService } from './offline-sales.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([OfflineDeviceEntity, BusinessEntity]),
    InvoiceItemsModule,
  ],
  providers: [OfflineSalesService],
  controllers: [OfflineSalesController],
})
export class OfflineSalesModule {}
