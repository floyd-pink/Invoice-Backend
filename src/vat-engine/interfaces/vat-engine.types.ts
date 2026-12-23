import { PriceMode, VatStatus } from 'src/bussiness/entities/bussiness.entity';
import { DiscountType } from 'src/invoice_items/types/discount-type.enum';
import { TaxCategory } from 'src/invoice_items/entities/invoiceItems.entity';

export interface DiscountInput {
  type: DiscountType;
  value: number;
}

export interface PricingItemInput {
  name: string;
  unitPrice: number;
  quantity: number;
  taxCategory: TaxCategory;
  discount?: DiscountInput;
}

export interface PricingInput {
  items: PricingItemInput[];
  priceMode: PriceMode;
  vatStatus: VatStatus;
  discount?: DiscountInput; // Whole-sale discount
}

export interface PricedItem {
  itemName: string;
  itemQuantity: number;
  unitPrice: number;
  totalUnitPrice: number; // Before discounts and VAT
  taxCategory: TaxCategory;
  taxRate: number;
  allocatedDiscountAmount: number; // Item + allocated whole-sale discount
  taxableAmount: number;
  vatAmount: number;
  lineTotalAmount: number;
  discountType: DiscountType; // Item discount Type
  discountValue: number; // Item discount input
  itemDiscountAmount: number; // Item discount amount
}

export interface PricingResult {
  discountType: DiscountType; // Whole-sale discount input
  discountValue: number; // Whole-sale discount input
  discountAmount: number; // All item + whole-sale discounts
  subtotalAmount: number; // Before all discounts
  taxableAmount: number;
  exemptAmount: number;
  vatAmount: number;
  totalAmount: number;
  items: PricedItem[];
}
