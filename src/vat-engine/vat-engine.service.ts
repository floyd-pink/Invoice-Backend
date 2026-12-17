import { BadRequestException, Injectable } from '@nestjs/common';
import {
  PricingInput,
  PricingResult,
  type DiscountInput,
} from './interfaces/vat-engine.types';
import { PriceMode, VatStatus } from 'src/bussiness/entities/bussiness.entity';
import { TaxCategory } from 'src/invoice_items/entities/invoiceItems.entity';
import { DiscountType } from 'src/invoice_items/types/discount-type.enum';
import { ConfigService } from '@nestjs/config';

const MAX_INVOICE_PAISA = 99_999_999_999_999n; // decimal(12, 2)
const MAX_ITEM_SUBTOTAL_PAISA = 9_999_999_999n; // total_price decimal(10, 2)

function toPaisa(value: number, field: string): bigint {
  if (
    !Number.isFinite(value) ||
    value < 0 ||
    !/^\d+(\.\d{1,2})?$/.test(value.toString())
  ) {
    throw new BadRequestException(
      `${field} must be non-negative with at most two decimals`,
    );
  }

  const [rupees, fraction = ''] = value.toString().split('.');
  return BigInt(rupees) * 100n + BigInt(fraction.padEnd(2, '0'));
}
function fromPaisa(value: bigint): number {
  if (value < 0n || value > MAX_INVOICE_PAISA) {
    throw new BadRequestException('Amount exceeds the supported limit');
  }
  return Number(value) / 100;
}

function roundDivide(value: bigint, divisor: bigint): bigint {
  // Values used by this engine are non-negative.
  return (value + divisor / 2n) / divisor;
}

function discountPaisa(base: bigint, discount?: DiscountInput): bigint {
  if (!discount) return 0n;

  if (!Object.values(DiscountType).includes(discount.type)) {
    throw new BadRequestException('Invalid discount type');
  }

  const value = toPaisa(discount.value, 'Discount value');

  if (discount.type === DiscountType.NONE) {
    if (value !== 0n) {
      throw new BadRequestException('NONE discount must have value zero');
    }
    return 0n;
  }

  if (discount.type === DiscountType.PERCENTAGE) {
    // A percentage with two decimal places: 10.50% becomes 1050.
    if (value > 10_000n) {
      throw new BadRequestException('Percentage discount cannot exceed 100%');
    }
    return roundDivide(base * value, 10_000n);
  }

  if (value > base) {
    throw new BadRequestException('Fixed discount cannot exceed its amount');
  }
  return value;
}

@Injectable()
export class VatEngineService {
  private readonly standardRate: bigint;
  constructor(private readonly config: ConfigService) {
    const raw = this.config.get<string>('VAT_RATE') ?? '13';

    if (!/^\d+$/.test(raw)) {
      throw new Error('VAT_RATE must be a whole number, such as 13');
    }

    this.standardRate = BigInt(raw);

    if (this.standardRate <= 0n || this.standardRate > 100n) {
      throw new Error('VAT_RATE is out of range');
    }
  }
  calculateVat(input: PricingInput): PricingResult {
    if (!input.items?.length) {
      throw new BadRequestException('No items provided for VAT calculation');
    }
    if (!Object.values(PriceMode).includes(input.priceMode)) {
      throw new BadRequestException('Invalid price mode provided');
    }
    if (!Object.values(VatStatus).includes(input.vatStatus)) {
      throw new BadRequestException('Invalid VAT status provided');
    }

    const lines = input.items.map((item) => {
      if (!Object.values(TaxCategory).includes(item.taxCategory)) {
        throw new BadRequestException('Invalid item tax category');
      }

      if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) {
        throw new BadRequestException('Quantity must be a positive integer');
      }

      const subtotal =
        toPaisa(item.unitPrice, 'Unit price') * BigInt(item.quantity);

      if (subtotal > MAX_ITEM_SUBTOTAL_PAISA) {
        throw new BadRequestException(
          'Item subtotal exceeds the supported limit',
        );
      }

      const itemDiscount = discountPaisa(subtotal, item.discount);
      return {
        item,
        subtotal,
        itemDiscount,
        afterItemDiscount: subtotal - itemDiscount,
        invoiceDiscount: 0n,
      };
    });
    const subtotal = lines.reduce((sum, line) => sum + line.subtotal, 0n);

    const afterItemDiscountTotal = lines.reduce(
      (sum, line) => sum + line.afterItemDiscount,
      0n,
    );
    fromPaisa(subtotal);

    const invoiceDiscount = discountPaisa(
      afterItemDiscountTotal,
      input.discount,
    );

    if (afterItemDiscountTotal > 0n && invoiceDiscount > 0n) {
      const shares = lines.map((line, index) => {
        const numerator = invoiceDiscount * line.afterItemDiscount;
        return {
          index,
          amount: numerator / afterItemDiscountTotal,
          remainder: numerator % afterItemDiscountTotal,
        };
      });
      let unallocated =
        invoiceDiscount - shares.reduce((sum, share) => sum + share.amount, 0n);
      const ranked = [...shares].sort((a, b) => {
        if (a.remainder === b.remainder) {
          return a.index - b.index;
        }
        return a.remainder > b.remainder ? -1 : 1;
      });
      for (const share of ranked) {
        if (unallocated === 0n) break;
        share.amount += 1n;
        unallocated -= 1n;
      }
      for (const share of shares) {
        lines[share.index].invoiceDiscount = share.amount;
      }
    }

    let taxable = 0n;
    let exempt = 0n;
    let vat = 0n;
    let total = 0n;

    const pricedItems = lines.map((line) => {
      const { item } = line;
      const allocatedDiscount = line.itemDiscount + line.invoiceDiscount;

      const discounted = line.afterItemDiscount - line.invoiceDiscount;

      const rate =
        input.vatStatus === VatStatus.VAT_REGISTERED &&
        item.taxCategory === TaxCategory.STANDARD
          ? this.standardRate
          : 0n;

      let base: bigint;
      let lineVat: bigint;
      let lineTotal: bigint;

      if (input.priceMode === PriceMode.EXCLUSIVE) {
        base = discounted;
        lineVat = roundDivide(base * rate, 100n);
        lineTotal = base + lineVat;
      } else {
        lineTotal = discounted;
        base = roundDivide(lineTotal * 100n, 100n + rate);
        lineVat = lineTotal - base;
      }

      if (item.taxCategory === TaxCategory.EXEMPT) {
        exempt += base;
      } else {
        taxable += base;
      }

      vat += lineVat;
      total += lineTotal;

      return {
        itemName: item.name,
        itemQuantity: item.quantity,
        unitPrice: item.unitPrice,
        totalUnitPrice: fromPaisa(line.subtotal),
        taxCategory: item.taxCategory,
        taxRate: Number(rate),
        allocatedDiscountAmount: fromPaisa(allocatedDiscount),
        discountType: item.discount?.type ?? DiscountType.NONE,
        discountValue: item.discount?.value ?? 0,
        itemDiscountAmount: fromPaisa(line.itemDiscount),

        taxableAmount:
          item.taxCategory === TaxCategory.EXEMPT ? 0 : fromPaisa(base),
        vatAmount: fromPaisa(lineVat),
        lineTotalAmount: fromPaisa(lineTotal),
      };
    });

    const itemDiscountTotal = lines.reduce(
      (sum, line) => sum + line.itemDiscount,
      0n,
    );

    const allDiscounts = itemDiscountTotal + invoiceDiscount;

    // Check the amounts before converting them to JS numbers.
    const expectedTotal =
      subtotal -
      allDiscounts +
      (input.priceMode === PriceMode.EXCLUSIVE ? vat : 0n);

    if (total !== expectedTotal || total !== taxable + exempt + vat) {
      throw new Error('Pricing totals do not reconcile');
    }

    return {
      discountType: input.discount?.type ?? DiscountType.NONE,
      discountValue: input.discount?.value ?? 0,
      discountAmount: fromPaisa(allDiscounts),
      subtotalAmount: fromPaisa(subtotal),
      taxableAmount: fromPaisa(taxable),
      exemptAmount: fromPaisa(exempt),
      vatAmount: fromPaisa(vat),
      totalAmount: fromPaisa(total),
      items: pricedItems,
    };
  }
}
