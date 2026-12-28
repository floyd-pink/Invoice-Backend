import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  BeforeInsert,
} from 'typeorm';
import {
  BusinessEntity,
  PriceMode,
  VatStatus,
} from 'src/bussiness/entities/bussiness.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import { InvoiceItemsEntity } from './invoiceItems.entity';
import { InvoicePaymentsEntity } from '../../payments/entities/invoicePayments.entity';
import { DecimalTransformer } from 'src/common/transformers/decimal.transformer';
import { OfflineGrantEntity } from 'src/offline-sales/entities/offline-grant.entity';
export enum InvoiceStatus {
  DRAFT = 'DRAFT',
  SENT = 'SENT',
  UNPAID = 'UNPAID',
  PARTIALLY_PAID = 'PARTIALLY_PAID',
  PAID = 'PAID',
  OVERDUE = 'OVERDUE',
  CANCELLED = 'CANCELLED',
}
import { DiscountType } from '../types/discount-type.enum';
@Entity('invoices')
@Index('UQ_BUSINESS_INVOICE_NUMBER', ['businessId', 'invoiceNumber'], {
  unique: true,
})
@Index('UQ_BUSINESS_CLIENT_INVOICE', ['businessId', 'clientInvoiceId'], {
  unique: true,
})
@Index(
  'UQ_BUSINESS_DEVICE_SEQUENCE',
  ['businessId', 'offlineDeviceId', 'offlineSequence'],
  { unique: true },
)
@Index('IDX_INVOICE_BUSINESS_CREATED', ['businessId', 'createdAt'])
export class InvoiceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'invoice_number', type: 'varchar', length: 50 })
  invoiceNumber: string;

  @Index('IDX_INVOICE_BUSINESS')
  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @Index('IDX_INVOICE_CUSTOMER')
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @Column({ type: 'enum', enum: InvoiceStatus, default: InvoiceStatus.DRAFT })
  status: InvoiceStatus;

  @Column({
    name: 'total_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0.0,
    transformer: new DecimalTransformer(),
  })
  totalAmount: number;

  @Column({
    name: 'paid_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0.0,
    transformer: new DecimalTransformer(),
  })
  paidAmount: number;

  @Column({
    name: 'due_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0.0,
    transformer: new DecimalTransformer(),
  })
  dueAmount: number;

  @Column({
    name: 'price_mode',
    type: 'enum',
    enum: PriceMode,
    nullable: true,
  })
  priceMode: PriceMode | null;

  @Column({
    name: 'vat_registration_status',
    type: 'enum',
    enum: VatStatus,
    nullable: true,
  })
  vatRegistrationStatus: VatStatus | null;

  @Column({
    name: 'discount_type',
    type: 'enum',
    enum: DiscountType,
    default: DiscountType.NONE,
  })
  discountType: DiscountType;

  @Column({
    name: 'discount_value',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: new DecimalTransformer(),
  })
  discountValue: number;

  @Column({
    name: 'discount_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: new DecimalTransformer(),
  })
  discountAmount: number;

  @Column({
    name: 'subtotal_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: new DecimalTransformer(),
  })
  subtotalAmount: number | null;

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
    name: 'exempt_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: new DecimalTransformer(),
  })
  exemptAmount: number | null;

  @Column({
    name: 'vat_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: new DecimalTransformer(),
  })
  vatAmount: number | null;

  @Column({ name: 'client_invoice_id', type: 'uuid', nullable: true })
  clientInvoiceId: string | null;

  @Column({ name: 'offline_device_id', type: 'uuid', nullable: true })
  offlineDeviceId: string | null;

  @Column({ name: 'offline_grant_id', type: 'uuid', nullable: true })
  offlineGrantId: string | null;

  @ManyToOne(() => OfflineGrantEntity, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'offline_grant_id' })
  offlineGrant: OfflineGrantEntity | null;

  @Column({ name: 'offline_sequence', type: 'int', nullable: true })
  offlineSequence: number | null;

  @Column({
    name: 'offline_payload_hash',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  offlinePayloadHash: string | null;

  @Column({ name: 'device_created_at', type: 'timestamptz', nullable: true })
  deviceCreatedAt: Date | null;

  @Column({ name: 'invoice_date', type: 'date', default: () => 'CURRENT_DATE' })
  invoiceDate: Date | string;

  @Column({ name: 'due_date', type: 'date' })
  dueDate: Date | string;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string;

  @ManyToOne(() => BusinessEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'business_id' })
  business: BusinessEntity;

  @ManyToOne(() => Customer, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @OneToMany(() => InvoiceItemsEntity, (invoiceItem) => invoiceItem.invoice, {
    cascade: ['insert', 'update'],
  })
  invoiceItems: InvoiceItemsEntity[];
  @OneToMany(
    () => InvoicePaymentsEntity,
    (invoicePayment) => invoicePayment.invoice,
  )
  invoicePayments: InvoicePaymentsEntity[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @BeforeInsert()
  generateInvoiceNumber() {
    if (!this.invoiceNumber && this.business) {
      const prefix = this.business.business_name
        .replace(/[^a-zA-Z]/g, '')
        .substring(0, 2)
        .toUpperCase();
      const timestamp = Date.now().toString(36).toUpperCase();
      const random = Math.random().toString(36).substring(2, 6).toUpperCase();
      this.invoiceNumber = `${prefix}-${timestamp}${random}`;
    }

    if (!this.invoiceDate) {
      this.invoiceDate = new Date();
    }

    if (!this.dueDate) {
      const due = new Date();
      due.setDate(due.getDate() + 30);
      this.dueDate = due;
    }
  }
}
