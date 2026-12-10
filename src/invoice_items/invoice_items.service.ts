import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { BusinessEntity } from 'src/bussiness/entities/bussiness.entity';
import { BusinessCustomer } from 'src/business-customer/entities/business-customer.entity';
import { CreateInvoiceDto } from './dto/invoice_items.dto';
import { InvoiceEntity } from './entities/invoice.entity';
import { InvoiceItemsEntity } from './entities/invoiceItems.entity';
import { InvoicePaymentsEntity } from 'src/payments/entities/invoicePayments.entity';
import { InvoiceCalculationService } from './services/invoice-calculation.service';
import { PaymentMethod } from 'src/payments/entities/invoicePayments.entity';
import { PlanEnforcementService } from 'src/plans/plan-enforcement.service';
import { PlanFeature } from 'src/plans/enum/plan-feature.enum';
import { GetInvoicesDto } from './dto/get_invoices.dto';
import * as PDFDocument from 'pdfkit';
import { PassThrough } from 'node:stream';
@Injectable()
export class InvoiceItemsService {
  constructor(
    @InjectRepository(InvoiceEntity)
    private readonly invoiceRepository: Repository<InvoiceEntity>,
    @InjectRepository(BusinessEntity)
    private readonly businessRepository: Repository<BusinessEntity>,

    @InjectRepository(BusinessCustomer)
    private readonly businessCustomerRepository: Repository<BusinessCustomer>,

    private readonly dataSource: DataSource,

    private readonly invoiceCalculationService: InvoiceCalculationService,

    private readonly planEnforcementService: PlanEnforcementService,
  ) {}
  private async getBusinessAndValidateOwner(
    businessId: string,
    userId: number,
  ): Promise<BusinessEntity> {
    const business = await this.businessRepository.findOne({
      where: {
        business_id: businessId,
      },
      relations: {
        owner: true,
      },
    });
    if (!business) {
      throw new NotFoundException('Business not found');
    }
    if (!business.owner || business.owner.id !== userId) {
      throw new ForbiddenException(
        'You are not allowed to create invoice for this business',
      );
    }
    return business;
  }
  async createInvoice(
    payload: CreateInvoiceDto,
    businessId: string,
    userId: number,
  ) {
    const business = await this.businessRepository.findOne({
      where: {
        business_id: businessId,
      },
      relations: {
        owner: true,
      },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    if (business.owner.id !== userId) {
      throw new ForbiddenException(
        'You are not allowed to create invoice for this business',
      );
    }

    await this.planEnforcementService.checkPlanLimit(
      businessId,
      PlanFeature.Create_Invoice,
    );

    const businessCustomer = await this.businessCustomerRepository.findOne({
      where: {
        businessId,
        customerId: payload.customer_id,
      },
      relations: {
        customer: true,
      },
    });
    if (!businessCustomer) {
      throw new NotFoundException(
        'This customer does not belong to your business',
      );
    }
    const items = payload.items.map((item) => ({
      ...item,
      totalUnitPrice: item.item_price * item.item_quantity,
    }));
    const totalAmount = items.reduce(
      (sum, item) => sum + item.totalUnitPrice,
      0,
    );
    const paidAmount = payload.paid_amount ?? 0;

    if (paidAmount > totalAmount) {
      throw new BadRequestException('Paid amount cannot exceed invoice total.');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const invoice = queryRunner.manager.create(InvoiceEntity, {
        business,
        customer: businessCustomer.customer,
        totalAmount,
        paidAmount,
        notes: payload.notes,
      });

      this.invoiceCalculationService.updateInvoiceStatus(invoice);

      await queryRunner.manager.save(invoice);

      const invoiceItems = items.map((item) =>
        queryRunner.manager.create(InvoiceItemsEntity, {
          invoice,
          itemName: item.item_name,
          itemQuantity: item.item_quantity,
          unitPrice: item.item_price,
          totalUnitPrice: item.totalUnitPrice,
        }),
      );

      await queryRunner.manager.save(invoiceItems);

      if (paidAmount > 0) {
        const payment = queryRunner.manager.create(InvoicePaymentsEntity, {
          invoice,
          paymentId: `PAY-${Date.now()}`,
          amountPaid: paidAmount,
          paymentMethod:
            PaymentMethod[payload.payment_method as keyof typeof PaymentMethod], // Converts string from the payload to enum type of PaymentMethod
          paymentReference: payload.payment_reference,
          receivedAt: new Date(),
        });

        await queryRunner.manager.save(payment);
      }

      await queryRunner.commitTransaction();

      return {
        message: 'Invoice created successfully',
        invoice,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getInvoices(businessId: string, userId: number, query: GetInvoicesDto) {
    const business = await this.getBusinessAndValidateOwner(businessId, userId);

    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.max(1, Number(query.limit || 20));
    const skip = (page - 1) * limit;

    const invoices = await this.invoiceRepository.find({
      where: {
        businessId: business.business_id,
        ...(query.customerId ? { customerId: query.customerId } : {}),
      },
      relations: { customer: true },
      order: { invoiceDate: 'DESC', id: 'DESC' },
      skip,
      take: limit + 1,
    });
    if (!invoices || invoices.length === 0) {
      return {
        data: [],
        page,
        limit,
        hasNextPage: false,
      };
    }
    const hasNextPage = invoices.length > limit;
    const pageInvoices = hasNextPage ? invoices.slice(0, limit) : invoices;

    const data = pageInvoices.map((invoice) => ({
      invoiceNumber: invoice.invoiceNumber,
      totalPaidAmount: invoice.paidAmount,
      dueAmount: invoice.dueAmount,
      invoiceDetails: {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        status: invoice.status,
        invoiceDate: invoice.invoiceDate,
        dueDate: invoice.dueDate,
        totalAmount: invoice.totalAmount,
      },
      customerDetails: {
        id: invoice.customer?.customer_id ?? invoice.customerId,
        name: invoice.customer?.customer_name ?? null,
        email: invoice.customer?.customer_email ?? null,
        phone: invoice.customer?.customer_phone ?? null,
      },
    }));
    return {
      data,
      page,
      limit,
      hasNextPage,
    };
  }
  async getInvoiceById(invoiceId: string, businessId: string, userId: number) {
    const business = await this.getBusinessAndValidateOwner(businessId, userId);
    const invoice = await this.invoiceRepository.findOne({
      where: {
        id: invoiceId,
        businessId: business.business_id,
      },
      relations: {
        customer: true,
        invoiceItems: true,
        invoicePayments: true,
      },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    const data = {
      BusinessName: business.business_name,
      invoiceDetails: {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        status: invoice.status,
        invoiceDate: invoice.invoiceDate,
        dueDate: invoice.dueDate,
        totalAmount: invoice.totalAmount,
        paidAmount: invoice.paidAmount,
        dueAmount: invoice.dueAmount,
      },
      customerDetails: {
        id: invoice.customer.customer_id,
        name: invoice.customer.customer_name,
        email: invoice.customer.customer_email,
        phone: invoice.customer.customer_phone,
      },
      InvoiceItems: {
        data: invoice.invoiceItems.map((item) => ({
          id: item.id,
          itemName: item.itemName,
          itemQuantity: item.itemQuantity,
          unitPrice: item.unitPrice,
          totalUnitPrice: item.totalUnitPrice,
        })),
      },
      InvoicePayments: {
        paymentHistory: invoice.invoicePayments.map((payment) => ({
          paymentId: payment.paymentId,
          amountPaid: payment.amountPaid,
          paymentMethod: payment.paymentMethod,
          paymentReference: payment.paymentReference,
          receivedAt: payment.receivedAt,
        })),
      },
    };
    return {
      message: 'Invoice retrieved successfully',
      data,
    };
  }

  async getInvoicePdf(invoiceId: string, businessId: string, userId: number) {
    const business = await this.getBusinessAndValidateOwner(businessId, userId);

    const dataReceived = await this.getInvoiceById(
      invoiceId,
      business.business_id,
      userId,
    );
    if (!dataReceived.data) {
      throw new NotFoundException('Invoice not found');
    }

    const stream = new PassThrough();
    const pdf = new PDFDocument({ size: 'A4', margin: 50 });

    pdf.on('error', (error) => stream.destroy(error));
    pdf.pipe(stream);

    pdf.fontSize(20).text('Invoice');
    pdf.moveDown();
    pdf
      .fontSize(11)
      .text(
        `Invoice number: ${dataReceived.data.invoiceDetails.invoiceNumber}`,
      );
    pdf.text(`Business: ${dataReceived.data.BusinessName}`);
    pdf.text(`Customer: ${dataReceived.data.customerDetails.name}`);
    pdf.text(`Customer Phone: ${dataReceived.data.customerDetails.phone}`);
    pdf.text(`Invoice date: ${dataReceived.data.invoiceDetails.invoiceDate}`);
    pdf.text(`Due date: ${dataReceived.data.invoiceDetails.dueDate}`);
    pdf.text(`Status: ${dataReceived.data.invoiceDetails.status}`);
    pdf.moveDown().fontSize(14).text('Items');
    pdf.fontSize(11);

    for (const item of dataReceived.data.InvoiceItems.data) {
      pdf.text(
        `${item.itemName} — ${item.itemQuantity} × ${item.unitPrice} = ${item.totalUnitPrice}`,
      );
    }

    pdf.moveDown();
    pdf.text(`Total: ${dataReceived.data.invoiceDetails.totalAmount}`);
    pdf.text(`Paid: ${dataReceived.data.invoiceDetails.paidAmount}`);
    pdf.text(`Due: ${dataReceived.data.invoiceDetails.dueAmount}`);

    pdf.end();
    return stream;
  }
}
