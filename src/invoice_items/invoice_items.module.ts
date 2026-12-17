import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InvoiceItemsController } from './invoice_items.controller';
import { InvoiceItemsService } from './invoice_items.service';
import { BusinessEntity } from 'src/bussiness/entities/bussiness.entity';
import { BusinessCustomer } from 'src/business-customer/entities/business-customer.entity';
import { InvoiceEntity } from './entities/invoice.entity';
import { InvoiceItemsEntity } from './entities/invoiceItems.entity';
import { InvoicePaymentsEntity } from '../payments/entities/invoicePayments.entity';
import { PlansModule } from 'src/plans/plans.module';
import { PlanEnforcementModule } from 'src/plans/plan-enforcement.module';
import { VatEngineModule } from 'src/vat-engine/vat-engine.module';
import { InvoiceCalculationService } from './services/invoice-calculation.service';
@Module({
  imports: [
    TypeOrmModule.forFeature([
      BusinessEntity,
      BusinessCustomer,
      InvoiceEntity,
      InvoiceItemsEntity,
      InvoicePaymentsEntity,
    ]),
    PlansModule,
    PlanEnforcementModule,
    VatEngineModule,
  ],
  controllers: [InvoiceItemsController],
  providers: [InvoiceItemsService, InvoiceCalculationService],
  exports: [InvoiceItemsService, InvoiceCalculationService],
})
export class InvoiceItemsModule {}
