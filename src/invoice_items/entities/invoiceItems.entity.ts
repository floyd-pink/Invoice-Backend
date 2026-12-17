import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { InvoiceEntity } from './invoice.entity';
import { DiscountType } from '../types/discount-type.enum';
import { DecimalTransformer } from 'src/common/transformers/decimal.transformer';
export enum TaxCategory {
  STANDARD = 'STANDARD',
  ZERO_RATED = 'ZERO_RATED',
  EXEMPT = 'EXEMPT',
}

@Entity('invoice_items')
export class InvoiceItemsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_INVOICE_ITEMS_INVOICE')
  @Column({ name: 'invoice_id', type: 'uuid' })
  invoiceId: string;

  @Column({ name: 'item_name', type: 'varchar' })
  itemName: string;

  @Column({ name: 'item_quantity', type: 'int' })
  itemQuantity: number;

  @Column({ name: 'unit_price', type: 'decimal', precision: 10, scale: 2 })
  unitPrice: number;

  @Column({ name: 'total_price', type: 'decimal', precision: 10, scale: 2 })
  totalUnitPrice: number;

  @Column({
    name: 'tax_category',
    type: 'enum',
    enum: TaxCategory,
    nullable: true,
  })
  taxCategory: TaxCategory | null;

  @Column({
    name: 'tax_rate',
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
    transformer: new DecimalTransformer(),
  })
  taxRate: number | null;

  @Column({
    name: 'discount_value',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: new DecimalTransformer(),
  })
  discountValue: number | null;

  @Column({
    name: 'discount_type',
    type: 'enum',
    enum: DiscountType,
    nullable: true,
  })
  discountType: DiscountType | null;

  @Column({
    name: 'item_discount_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: new DecimalTransformer(),
  })
  itemDiscountAmount: number | null;
  
  @Column({
    name: 'allocated_discount_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: new DecimalTransformer(),
  })
  allocatedDiscountAmount: number | null;

  @Column({
    name: 'taxable_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: new DecimalTransformer(),
  })
  taxableAmount: number | null;

  @Column({
    name: 'vat_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: new DecimalTransformer(),
  })
  vatAmount: number | null;

  @Column({
    name: 'line_total_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: new DecimalTransformer(),
  })
  lineTotalAmount: number | null;

  @ManyToOne(() => InvoiceEntity, (invoice) => invoice.invoiceItems, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'invoice_id' })
  invoice: InvoiceEntity;
}
