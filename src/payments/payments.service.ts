import { Repository, DataSource } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { Injectable } from '@nestjs/common';
import { ReceivePaymentDto } from './dto/receive-payment.dto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  InvoiceEntity,
  InvoiceStatus,
} from 'src/invoice_items/entities/invoice.entity';
import { InvoicePaymentsEntity } from './entities/invoicePayments.entity';
import { InvoiceCalculationService } from 'src/invoice_items/services/invoice-calculation.service';
import { toPaisa } from 'src/common/utils/money.util';
@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(InvoiceEntity)
    private readonly invoiceRepository: Repository<InvoiceEntity>,
    private readonly dataSource: DataSource,
    private readonly invoiceCalculationService: InvoiceCalculationService,
  ) {}

  async receivePayment(
    payload: ReceivePaymentDto,
    invoiceId: string,
    businessId: string,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();

    try {
      await queryRunner.connect();
      await queryRunner.startTransaction();

      const invoice = await queryRunner.manager.findOne(InvoiceEntity, {
        where: {
          id: invoiceId,
          business: { business_id: businessId },
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (!invoice) {
        throw new NotFoundException('Invoice not found');
      }
      if (invoice.status === InvoiceStatus.CANCELLED) {
        throw new BadRequestException('Cant pay a cancelled invoice  ');
      }

      if (invoice.status === InvoiceStatus.PAID) {
        throw new BadRequestException('Invoice is already paid');
      }

      const amountPaisa = toPaisa(payload.payment_amount);
      const duePaisa = Math.round(invoice.dueAmount * 100);

      if (amountPaisa <= 0 || amountPaisa > duePaisa) {
        throw new BadRequestException('Invalid payment amount');
      }
      const payment = queryRunner.manager.create(InvoicePaymentsEntity, {
        invoice,
        paymentId: `PAY=${Date.now()}`,
        amountPaid: amountPaisa / 100,
        paymentMethod: payload.payment_method,
        paymentReference: payload.payment_reference,
        receivedAt: new Date(),
      });

      invoice.paidAmount =
        (Math.round(invoice.paidAmount * 100) + amountPaisa) / 100;

      this.invoiceCalculationService.updateInvoiceStatus(invoice);

      await queryRunner.manager.save(payment);
      await queryRunner.manager.save(invoice);

      await queryRunner.commitTransaction();

      return {
        message: 'Payment Received successfully',
        payment,
        paidAmount: invoice.paidAmount,
        dueAmount: invoice.dueAmount,
        invoiceStatus: invoice.status,
      };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}
