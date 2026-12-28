import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository, EntityManager, IsNull } from 'typeorm';

import {
  BusinessSubscriptionEntity,
  SubscriptionStatus,
} from './../business-subscription/entities/business-subscription.entity';

import { InvoiceEntity } from 'src/invoice_items/entities/invoice.entity';
import { BusinessCustomer } from 'src/business-customer/entities/business-customer.entity';

import { LimitPeriod, PlanFeature } from './enum/plan-feature.enum';
import { QuickSalesEntity } from 'src/quick-sales/entities/quickSales.entity';

@Injectable()
export class PlanEnforcementService {
  constructor(
    @InjectRepository(InvoiceEntity)
    private readonly invoiceRepository: Repository<InvoiceEntity>,

    @InjectRepository(BusinessSubscriptionEntity)
    private readonly subscriptionRepository: Repository<BusinessSubscriptionEntity>,

    @InjectRepository(BusinessCustomer)
    private readonly businessCustomerRepository: Repository<BusinessCustomer>,

    @InjectRepository(QuickSalesEntity)
    private readonly quickSalesRepository: Repository<QuickSalesEntity>,
  ) {}

  async checkPlanLimit(
    businessId: string,
    feature: PlanFeature,
    manager?: EntityManager,
  ): Promise<void> {
    const subscriptions =
      manager?.getRepository(BusinessSubscriptionEntity) ??
      this.subscriptionRepository;

    const subscription = await subscriptions.findOne({
      where: {
        businessId,
        status: SubscriptionStatus.ACTIVE,
      },
      relations: { plan: { features: true } },
    });

    if (!subscription || !subscription.plan) {
      throw new ForbiddenException('No active subscription plan found.');
    }

    if (subscription.endsAt && new Date(subscription.endsAt) <= new Date()) {
      throw new ForbiddenException('Your subscription plan has expired.');
    }

    const planFeature = subscription.plan.features.find(
      (item) => item.feature === feature,
    );

    if (!planFeature || !planFeature.isEnabled) {
      throw new ForbiddenException(
        `Your plan does not include access to ${feature}.`,
      );
    }

    if (planFeature.limit === null || planFeature.limit === undefined) {
      return;
    }

    const usageCount = await this.countUsage(
      businessId,
      feature,
      planFeature.limitPeriod,
      manager,
    );

    if (usageCount >= planFeature.limit) {
      throw new ForbiddenException(
        `You have reached your limit of ${planFeature.limit} ` +
          `for ${feature} (${planFeature.limitPeriod}).`,
      );
    }
  }

  private async countUsage(
    businessId: string,
    feature: PlanFeature,
    period: LimitPeriod,
    manager?: EntityManager,
  ): Promise<number> {
    const startDate = this.getStartDateForPeriod(period);

    switch (feature) {
      case PlanFeature.Create_Invoice: {
        const invoices =
          manager?.getRepository(InvoiceEntity) ?? this.invoiceRepository;

        return invoices.count({
          where: {
            businessId,
            offlineGrantId: IsNull(),
            ...(startDate ? { createdAt: MoreThanOrEqual(startDate) } : {}),
          },
        });
      }

      case PlanFeature.Create_Customer: {
        const customers =
          manager?.getRepository(BusinessCustomer) ??
          this.businessCustomerRepository;

        return customers.count({
          where: {
            businessId,
            ...(startDate ? { associatedAt: MoreThanOrEqual(startDate) } : {}),
          },
        });
      }

      case PlanFeature.Create_Quick_Sale: {
        const quickSales =
          manager?.getRepository(QuickSalesEntity) ?? this.quickSalesRepository;

        return quickSales.count({
          where: {
            businessId,
            ...(startDate ? { createdAt: MoreThanOrEqual(startDate) } : {}),
          },
        });
      }

      default:
        return 0;
    }
  }

  private getStartDateForPeriod(period: LimitPeriod): Date | null {
    const now = new Date();

    switch (period) {
      case LimitPeriod.DAILY:
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
      case LimitPeriod.MONTHLY:
        return new Date(now.getFullYear(), now.getMonth(), 1);

      case LimitPeriod.YEARLY:
        return new Date(now.getFullYear(), 0, 1);

      case LimitPeriod.NONE:
      default:
        return null;
    }
  }
}
