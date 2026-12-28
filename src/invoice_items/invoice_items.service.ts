import { toPaisa } from 'src/common/utils/money.util';
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { BusinessEntity } from 'src/bussiness/entities/bussiness.entity';
import { BusinessCustomer } from 'src/business-customer/entities/business-customer.entity';
import { CreateInvoiceDto } from './dto/invoice_items.dto';
import { InvoiceEntity, InvoiceStatus } from './entities/invoice.entity';
import { DiscountType } from './types/discount-type.enum';
import { InvoiceItemsEntity } from './entities/invoiceItems.entity';
import { InvoicePaymentsEntity } from 'src/payments/entities/invoicePayments.entity';
import { PaymentMethod } from 'src/payments/entities/invoicePayments.entity';
import { PlanEnforcementService } from 'src/plans/plan-enforcement.service';
import { PlanFeature } from 'src/plans/enum/plan-feature.enum';
import { GetInvoicesDto } from './dto/get_invoices.dto';
import * as PDFDocument from 'pdfkit';
import { PassThrough } from 'node:stream';
import { VatEngineService } from 'src/vat-engine/vat-engine.service';
import type { PreviewVatBillDto } from 'src/invoice_items/dto/preview_vat_bill.dto';
import type { OfflineInvoiceContext } from 'src/offline-sales/types/offline-invoice-context';
import { OfflineGrantEntity } from 'src/offline-sales/entities/offline-grant.entity';
import {
  businessDay,
  businessMonth,
} from 'src/offline-sales/offline-grace-policy';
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

    private readonly planEnforcementService: PlanEnforcementService,

    private readonly vatEngineService: VatEngineService,
  ) {}
  private existingOfflineResult(
    invoice: InvoiceEntity,
    offline: OfflineInvoiceContext,
  ) {
    if (invoice.offlinePayloadHash !== offline.payloadHash) {
      throw new ConflictException(
        'This clientInvoiceId was used for different bill contents',
      );
    }

    return {
      synced: true,
      alreadyExisted: true,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
    };
  }

  private calculatePricing(
    payload: PreviewVatBillDto,
    business: BusinessEntity,
  ) {
    if (!business.vatRegistrationStatus) {
      throw new BadRequestException(
        'Set business VAT registration status before calculating VAT',
      );
    }
    return this.vatEngineService.calculateVat({
      items: payload.items.map((item) => ({
        name: item.item_name,
        unitPrice: item.item_price,
        quantity: item.item_quantity,
        taxCategory: item.tax_category,
        discount: item.discount_type
          ? {
              type: item.discount_type,
              value: item.discount_value ?? 0,
            }
          : undefined,
      })),
      priceMode: business.defaultPriceMode,
      vatStatus: business.vatRegistrationStatus,
      discount: {
        type: payload.discount_type ?? DiscountType.NONE,
        value: payload.discount_value ?? 0,
      },
    });
  }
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
    offline?: OfflineInvoiceContext,
  ) {
    await this.getBusinessAndValidateOwner(businessId, userId);

    if (offline) {
      const existing = await this.invoiceRepository.findOne({
        where: {
          businessId,
          clientInvoiceId: offline.clientInvoiceId,
        },
      });

      if (existing) {
        return this.existingOfflineResult(existing, offline);
      }
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const business = await queryRunner.manager.findOne(BusinessEntity, {
        where: { business_id: businessId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!business) {
        throw new NotFoundException('Business not found');
      }

      if (offline) {
        const existing = await queryRunner.manager.findOne(InvoiceEntity, {
          where: {
            businessId,
            clientInvoiceId: offline.clientInvoiceId,
          },
        });

        if (existing) {
          const result = this.existingOfflineResult(existing, offline);

          await queryRunner.commitTransaction();
          return result;
        }
      }

      let grant: OfflineGrantEntity | null = null;
      if (offline) {
        grant = await queryRunner.manager.findOne(OfflineGrantEntity, {
          where: {
            id: offline.grantId,
            businessId,
            deviceId: offline.deviceId,
          },
          relations: { device: true },
        });
        if (!grant || !grant.device.isActive) {
          throw new ForbiddenException(
            'Offline grant is not valid for this device',
          );
        }
        if (
          !Number.isFinite(offline.deviceCreatedAt.getTime()) ||
          grant.period !== businessMonth(offline.deviceCreatedAt) ||
          offline.deviceCreatedAt.getTime() <
            grant.createdAt.getTime() - 5 * 60_000 ||
          offline.deviceCreatedAt.getTime() > Date.now() + 5 * 60_000
        ) {
          throw new ConflictException(
            'Bill date is outside the offline grant period',
          );
        }
        if (grant.used >= grant.allocated) {
          throw new ForbiddenException('Offline grant has no remaining bills');
        }
      } else {
        await this.planEnforcementService.checkPlanLimit(
          businessId,
          PlanFeature.Create_Invoice,
          queryRunner.manager,
        );
      }

      const businessCustomer = await queryRunner.manager.findOne(
        BusinessCustomer,
        {
          where: {
            businessId,
            customerId: payload.customer_id,
          },
          relations: { customer: true },
        },
      );

      if (!businessCustomer) {
        throw new NotFoundException(
          'This customer does not belong to your business',
        );
      }

      if (!business.vatRegistrationStatus) {
        throw new BadRequestException(
          'Set business VAT registration status before creating invoices',
        );
      }

      const pricing = this.calculatePricing(payload, business);

      const totalPaisa = toPaisa(pricing.totalAmount, true);
      const paidPaisa = toPaisa(payload.paid_amount ?? 0, true);

      if (paidPaisa > totalPaisa) {
        throw new BadRequestException(
          'Paid amount cannot exceed invoice total',
        );
      }

      if (
        paidPaisa > 0 &&
        !Object.values(PaymentMethod).includes(
          payload.payment_method as PaymentMethod,
        )
      ) {
        throw new BadRequestException(
          'Valid payment method is required when an amount is paid',
        );
      }

      if (
        offline &&
        (totalPaisa !== toPaisa(offline.expectedTotal, true) ||
          toPaisa(pricing.vatAmount, true) !==
            toPaisa(offline.expectedVat, true))
      ) {
        throw new ConflictException(
          'Offline bill total differs from server calculation',
        );
      }

      const duePaisa = totalPaisa - paidPaisa;

      const offlineDates = offline
        ? (() => {
            const invoiceDate = businessDay(offline.deviceCreatedAt);
            const dueDate = new Date(
              Date.parse(`${invoiceDate}T00:00:00.000Z`) + 30 * 86_400_000,
            )
              .toISOString()
              .slice(0, 10);
            return { invoiceDate, dueDate };
          })()
        : {};

      const invoice = queryRunner.manager.create(InvoiceEntity, {
        business,
        customer: businessCustomer.customer,
        notes: payload.notes,
        ...offlineDates,

        priceMode: business.defaultPriceMode,
        vatRegistrationStatus: business.vatRegistrationStatus,
        discountType: pricing.discountType,
        discountValue: pricing.discountValue,
        discountAmount: pricing.discountAmount,
        subtotalAmount: pricing.subtotalAmount,
        taxableAmount: pricing.taxableAmount,
        exemptAmount: pricing.exemptAmount,
        vatAmount: pricing.vatAmount,
        totalAmount: pricing.totalAmount,

        paidAmount: paidPaisa / 100,
        dueAmount: duePaisa / 100,

        status:
          duePaisa === 0
            ? InvoiceStatus.PAID
            : paidPaisa === 0
              ? InvoiceStatus.UNPAID
              : InvoiceStatus.PARTIALLY_PAID,

        invoiceNumber: offline?.invoiceNumber,
        clientInvoiceId: offline?.clientInvoiceId ?? null,
        offlineDeviceId: offline?.deviceId ?? null,
        offlineGrantId: offline?.grantId ?? null,
        offlineSequence: offline?.offlineSequence ?? null,
        offlinePayloadHash: offline?.payloadHash ?? null,
        deviceCreatedAt: offline?.deviceCreatedAt ?? null,
      });

      await queryRunner.manager.save(invoice);

      const invoiceItems = pricing.items.map((item) =>
        queryRunner.manager.create(InvoiceItemsEntity, {
          invoice,
          itemName: item.itemName,
          itemQuantity: item.itemQuantity,
          unitPrice: item.unitPrice,
          totalUnitPrice: item.totalUnitPrice,
          taxCategory: item.taxCategory,
          taxRate: item.taxRate,
          discountType: item.discountType,
          discountValue: item.discountValue,
          itemDiscountAmount: item.itemDiscountAmount,
          allocatedDiscountAmount: item.allocatedDiscountAmount,
          taxableAmount: item.taxableAmount,
          vatAmount: item.vatAmount,
          lineTotalAmount: item.lineTotalAmount,
        }),
      );

      await queryRunner.manager.save(invoiceItems);

      if (paidPaisa > 0) {
        const payment = queryRunner.manager.create(InvoicePaymentsEntity, {
          invoice,
          paymentId: `PAY-${Date.now()}`,
          amountPaid: paidPaisa / 100,
          paymentMethod: payload.payment_method as PaymentMethod,
          paymentReference: payload.payment_reference,
          receivedAt: offline?.deviceCreatedAt ?? new Date(),
        });

        await queryRunner.manager.save(payment);
      }

      if (grant) {
        grant.used += 1;
        await queryRunner.manager.save(grant);
      }

      await queryRunner.commitTransaction();

      if (offline) {
        return {
          synced: true,
          alreadyExisted: false,
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
        };
      }

      return {
        message: 'Invoice created successfully',
        returnData: {
          invoiceStatus: invoice.status,
          taxDetails: {
            taxableAmount: pricing.taxableAmount,
            vatAmount: pricing.vatAmount,
            exemptAmount: pricing.exemptAmount,
          },
          totalAmount: pricing.totalAmount,
          paidAmount: invoice.paidAmount,
          dueAmount: invoice.dueAmount,
          invoice: {
            invoiceNumber: invoice.invoiceNumber,
            invoiceId: invoice.id,
            customerId: invoice.customerId,
          },
          createdAt: invoice.createdAt,
        },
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
        subtotalAmount: invoice.subtotalAmount,
        discountAmount: invoice.discountAmount,
        vatAmount: invoice.vatAmount,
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
        priceMode: invoice.priceMode,
        vatRegistrationStatus: invoice.vatRegistrationStatus,
        discountType: invoice.discountType,
        discountValue: invoice.discountValue,
        discountAmount: invoice.discountAmount,
        subtotalAmount: invoice.subtotalAmount,
        taxableAmount: invoice.taxableAmount,
        exemptAmount: invoice.exemptAmount,
        vatAmount: invoice.vatAmount,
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
          taxCategory: item.taxCategory,
          taxRate: item.taxRate,
          allocatedDiscountAmount: item.allocatedDiscountAmount,
          taxableAmount: item.taxableAmount,
          vatAmount: item.vatAmount,
          lineTotalAmount: item.lineTotalAmount,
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
    const details = dataReceived.data.invoiceDetails;
    const items = dataReceived.data.InvoiceItems.data;

    const stream = new PassThrough();
    const pdf = new PDFDocument({ size: 'A4', margin: 50 });

    pdf.on('error', (error) => stream.destroy(error));
    pdf.pipe(stream);

    pdf.fontSize(20).text('Invoice');
    pdf.moveDown();
    pdf.fontSize(11);

    pdf.text(`Invoice number: ${details.invoiceNumber}`);
    pdf.text(`Business: ${dataReceived.data.BusinessName}`);
    pdf.text(`Customer: ${dataReceived.data.customerDetails.name}`);
    pdf.text(`Customer Phone: ${dataReceived.data.customerDetails.phone}`);
    pdf.text(
      `Invoice date: ${String(dataReceived.data.invoiceDetails.invoiceDate)}`,
    );
    pdf.text(`Due date: ${String(dataReceived.data.invoiceDetails.dueDate)}`);
    pdf.text(`Status: ${details.status}`);

    pdf.moveDown().fontSize(14).text('Items');
    pdf.fontSize(11);

    for (const item of items) {
      pdf.text(
        `${item.itemName}: ${item.itemQuantity} x ${item.unitPrice} = ${item.lineTotalAmount ?? item.totalUnitPrice}`,
      );

      if (item.taxCategory !== null) {
        pdf.text(
          `  ${item.taxCategory}, discount: ${item.allocatedDiscountAmount}, VAT: ${item.vatAmount}`,
        );
      }
    }

    pdf.moveDown();

    // Historical invoices can have NULL in the newer tax columns.
    if (details.subtotalAmount !== null) {
      pdf.text(`Subtotal: ${details.subtotalAmount}`);
      pdf.text(`Discount: ${details.discountAmount}`);
      pdf.text(`Taxable: ${details.taxableAmount}`);
      pdf.text(`Exempt: ${details.exemptAmount}`);
      pdf.text(`VAT: ${details.vatAmount}`);
    }

    pdf.text(`Total: ${details.totalAmount}`);
    pdf.text(`Paid: ${details.paidAmount}`);
    pdf.text(`Due: ${details.dueAmount}`);

    pdf.end();
    return stream;
  }

  async previewVatInvoice(
    payload: PreviewVatBillDto,
    businessId: string,
    userId: number,
  ) {
    const business = await this.getBusinessAndValidateOwner(businessId, userId);
    if (!business.vatRegistrationStatus) {
      throw new BadRequestException('Business is not VAT registered');
    }

    return this.calculatePricing(payload, business);
  }
}
