import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserEntity } from '../../auth/entities/auth.entity';
import { Customer } from 'src/customers/entities/customer.entity';
export enum VatStatus {
  VAT_REGISTERED = 'VAT_REGISTERED',
  PAN_ONLY = 'PAN_ONLY',
}
export enum PriceMode {
  INCLUSIVE = 'INCLUSIVE',
  EXCLUSIVE = 'EXCLUSIVE',
}

@Entity('business')
export class BusinessEntity {
  @PrimaryGeneratedColumn('uuid')
  business_id: string;

  @Column({ name: 'business_name' })
  business_name: string;

  @Column({ name: 'pan_number' })
  @Index('IDX_BUSINESS_PAN', { unique: true })
  panNumber: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({
    name: 'requires_paid_subscription',
    type: 'boolean',
    default: false,
  })
  requiresPaidSubscription: boolean;

  @Column({
    name: 'vat_registration_status',
    type: 'enum',
    enum: VatStatus,
    nullable: true,
  })
  vatRegistrationStatus: VatStatus | null;

  @Column({
    name: 'default_price_mode',
    type: 'enum',
    enum: PriceMode,
    default: PriceMode.EXCLUSIVE,
  })
  defaultPriceMode: PriceMode;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    name: 'business_wallet_balance',
    default: 0,
  })
  walletBalance: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => UserEntity, (user) => user.businesses, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'business_owner_id' })
  owner: UserEntity;
}
