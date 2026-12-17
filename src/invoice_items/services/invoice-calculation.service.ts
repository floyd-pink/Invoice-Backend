import { BadRequestException, Injectable } from '@nestjs/common';
import { InvoiceEntity, InvoiceStatus } from '../entities/invoice.entity';
@Injectable()
export class InvoiceCalculationService {
  updateInvoiceStatus(invoice: InvoiceEntity) {
    const totalPaisa = Math.round(invoice.totalAmount * 100);
    const paidPaisa = Math.round(invoice.paidAmount * 100);

    if (paidPaisa < 0 || paidPaisa > totalPaisa) {
      throw new BadRequestException('Invalid Paid Amount');
    }
    const duePaisa = totalPaisa - paidPaisa;
    invoice.dueAmount = duePaisa / 100;
    invoice.status =
      duePaisa === 0
        ? InvoiceStatus.PAID
        : paidPaisa === 0
          ? InvoiceStatus.UNPAID
          : InvoiceStatus.PARTIALLY_PAID;
  }
}
