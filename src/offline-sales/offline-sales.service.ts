import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';
import { BusinessEntity } from 'src/bussiness/entities/bussiness.entity';
import {
  BusinessSubscriptionEntity,
  SubscriptionStatus,
} from 'src/business-subscription/entities/business-subscription.entity';
import { InvoiceItemsService } from 'src/invoice_items/invoice_items.service';
import { PaymentMethod } from 'src/payments/entities/invoicePayments.entity';
import { PlanFeature } from 'src/plans/enum/plan-feature.enum';
import { SyncOfflineInvoiceDto } from './dto/sync-offline-invoice.dto';
import { IssueOfflineGrantDto } from './dto/issue-offline-grant.dto';
import { OfflineDeviceEntity } from './entities/offline-device.entity';
import { OfflineGrantEntity } from './entities/offline-grant.entity';
import { businessMonth, OFFLINE_GRACE_LIMITS } from './offline-grace-policy';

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

    private readonly dataSource: DataSource,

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

  async issueGrant(
    dto: IssueOfflineGrantDto,
    businessId: string,
    userId: number,
  ) {
    await this.assertOwner(businessId, userId);
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();

    try {
      // This is the same business row invoice creation locks. Two devices
      // cannot reserve the same grace slots at the same time.
      const business = await runner.manager.findOne(BusinessEntity, {
        where: { business_id: businessId, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!business) throw new ForbiddenException('Business is not active');

      const device = await runner.manager.findOne(OfflineDeviceEntity, {
        where: { id: dto.deviceId, businessId, isActive: true },
      });
      if (!device) {
        throw new ForbiddenException('Offline device is not registered');
      }

      const subscription = await runner.manager.findOne(
        BusinessSubscriptionEntity,
        {
          where: { businessId, status: SubscriptionStatus.ACTIVE },
          relations: { plan: { features: true } },
        },
      );
      if (
        !subscription?.plan ||
        (subscription.endsAt && new Date(subscription.endsAt) <= new Date())
      ) {
        throw new ForbiddenException(
          'An active plan is required for offline grants',
        );
      }
      const invoiceFeature = subscription.plan.features.find(
        (feature) => feature.feature === PlanFeature.Create_Invoice,
      );
      if (!invoiceFeature?.isEnabled) {
        throw new ForbiddenException(
          'Your plan does not allow invoice creation',
        );
      }

      const cap = OFFLINE_GRACE_LIMITS[subscription.plan.type];
      const period = businessMonth(new Date());
      const grants = await runner.manager.find(OfflineGrantEntity, {
        where: { businessId, period },
      });
      const existing = grants.find((grant) => grant.deviceId === dto.deviceId);
      const otherAllocated = grants.reduce(
        (sum, grant) =>
          sum + (grant.deviceId === dto.deviceId ? 0 : grant.allocated),
        0,
      );

      if (existing && dto.slots < existing.allocated) {
        throw new ConflictException(
          'An issued offline grant cannot be reduced',
        );
      }
      if (dto.slots + otherAllocated > cap) {
        throw new ConflictException(
          `Only ${Math.max(0, cap - otherAllocated)} offline slots are available for this device`,
        );
      }

      const grant =
        existing ??
        runner.manager.create(OfflineGrantEntity, {
          businessId,
          deviceId: dto.deviceId,
          period,
          used: 0,
        });
      grant.allocated = dto.slots;
      grant.planType = subscription.plan.type;
      await runner.manager.save(grant);
      await runner.commitTransaction();

      return {
        grantId: grant.id,
        deviceId: grant.deviceId,
        period: grant.period,
        allocated: grant.allocated,
        used: grant.used,
        businessRemaining: cap - otherAllocated - grant.allocated,
      };
    } catch (error) {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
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
      // The grant authorizes the bill but is not part of its contents.
      // Excluding it also preserves retry hashes from pre-grant syncs.
      .update(stableJson({ ...dto, grantId: undefined }))
      .digest('hex');

    return this.invoices.createInvoice(dto.invoice, businessId, userId, {
      clientInvoiceId: dto.clientInvoiceId,
      deviceId: dto.deviceId,
      grantId: dto.grantId,
      offlineSequence: dto.sequence,
      deviceCreatedAt: new Date(dto.deviceCreatedAt),
      invoiceNumber,
      expectedTotal: dto.expectedTotal,
      expectedVat: dto.expectedVat,
      payloadHash,
    });
  }
}
