import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { Repository } from 'typeorm';
import { BusinessEntity } from 'src/bussiness/entities/bussiness.entity';
import { InvoiceItemsService } from 'src/invoice_items/invoice_items.service';
import { PaymentMethod } from 'src/payments/entities/invoicePayments.entity';
import { SyncOfflineInvoiceDto } from './dto/sync-offline-invoice.dto';
import { OfflineDeviceEntity } from './entities/offline-device.entity';

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(',')}]`;
  }

  if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>;

    return `{${Object.keys(object)
      .filter((key) => object[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(object[key])}`)
      .join(',')}}`;
  }

  return JSON.stringify(value);
}

@Injectable()
export class OfflineSalesService {
  constructor(
    @InjectRepository(OfflineDeviceEntity)
    private readonly devices: Repository<OfflineDeviceEntity>,

    @InjectRepository(BusinessEntity)
    private readonly businesses: Repository<BusinessEntity>,

    private readonly invoices: InvoiceItemsService,
  ) {}

  private async assertOwner(businessId: string, userId: number) {
    const business = await this.businesses.findOne({
      where: { business_id: businessId },
      relations: { owner: true },
    });

    if (!business || business.owner?.id !== userId) {
      throw new ForbiddenException('Business is not accessible');
    }
  }

  async registerDevice(businessId: string, userId: number) {
    await this.assertOwner(businessId, userId);

    const device = await this.devices.save(
      this.devices.create({
        businessId,
        registeredBy: userId,
        isActive: true,
      }),
    );

    return {
      deviceId: device.id,
      invoicePrefix: `D${device.code}`,
    };
  }

  async syncInvoice(
    dto: SyncOfflineInvoiceDto,
    businessId: string,
    userId: number,
  ) {
    await this.assertOwner(businessId, userId);

    const device = await this.devices.findOne({
      where: {
        id: dto.deviceId,
        businessId,
        isActive: true,
      },
    });

    if (!device) {
      throw new ForbiddenException('Offline device is not registered');
    }

    if (
      (dto.invoice.paid_amount ?? 0) > 0 &&
      dto.invoice.payment_method !== PaymentMethod.CASH
    ) {
      throw new ConflictException('Offline upfront payment must be CASH');
    }

    // The DTO field is "sequence". Store it as "offlineSequence"
    // in the invoice context/entity.
    const invoiceNumber = `D${device.code}-${dto.sequence}`;

    const payloadHash = createHash('sha256')
      .update(stableJson(dto))
      .digest('hex');

    return this.invoices.createInvoice(dto.invoice, businessId, userId, {
      clientInvoiceId: dto.clientInvoiceId,
      deviceId: dto.deviceId,
      offlineSequence: dto.sequence,
      deviceCreatedAt: new Date(dto.deviceCreatedAt),
      invoiceNumber,
      expectedTotal: dto.expectedTotal,
      expectedVat: dto.expectedVat,
      payloadHash,
    });
  }
}
