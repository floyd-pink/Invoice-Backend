import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { BusinessEntity } from 'src/bussiness/entities/bussiness.entity';
import { PlanType } from 'src/plans/enum/plan-type.enum';
import { OfflineDeviceEntity } from './offline-device.entity';

@Entity('offline_grants')
@Index('UQ_OFFLINE_GRANT_DEVICE_MONTH', ['businessId', 'deviceId', 'period'], {
  unique: true,
})
export class OfflineGrantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId: string;

  @ManyToOne(() => BusinessEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'business_id' })
  business: BusinessEntity;

  @Column({ name: 'device_id', type: 'uuid' })
  deviceId: string;

  @ManyToOne(() => OfflineDeviceEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'device_id', referencedColumnName: 'id' })
  device: OfflineDeviceEntity;

  @Column({ type: 'varchar', length: 7 })
  period: string;

  @Column({ name: 'plan_type', type: 'varchar', length: 20 })
  planType: PlanType;

  @Column({ type: 'int' })
  allocated: number;

  @Column({ type: 'int', default: 0 })
  used: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
