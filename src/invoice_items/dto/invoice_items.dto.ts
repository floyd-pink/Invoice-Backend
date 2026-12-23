import {
  IsNotEmpty,
  IsString,
  IsNumber,
  IsInt,
  Min,
  IsOptional,
  IsArray,
  IsUUID,
  ValidateNested,
  IsEnum,
  ArrayMinSize,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TaxCategory } from '../entities/invoiceItems.entity';
import { DiscountType } from '../types/discount-type.enum';
import { PaymentMethod } from 'src/payments/entities/invoicePayments.entity';

export class CreateInvoiceItemDto {
  @ApiProperty({
    example: 'Web Development Services',
    description: 'Item name',
  })
  @IsNotEmpty()
  @IsString()
  item_name: string;

  @ApiProperty({ example: 150.0, description: 'Unit price' })
  @IsNotEmpty()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  item_price: number;

  @ApiProperty({ example: 2, description: 'Quantity' })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  item_quantity: number;

  @ApiProperty({ enum: TaxCategory, description: 'Tax category for this item' })
  @IsEnum(TaxCategory)
  tax_category: TaxCategory;

  @ApiPropertyOptional({ enum: DiscountType })
  @ValidateIf(
    (item, value) => item.discount_value !== undefined || value !== undefined,
  )
  @IsEnum(DiscountType)
  discount_type?: DiscountType;

  @ApiPropertyOptional({ example: 10 })
  @ValidateIf(
    (item, value) =>
      item.discount_type === DiscountType.FIXED ||
      item.discount_type === DiscountType.PERCENTAGE ||
      value !== undefined,
  )
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  discount_value?: number;
}

export class CreateInvoiceDto {
  @ApiProperty({ example: 'uuid-of-customer', description: 'Customer UUID' })
  @IsNotEmpty()
  @IsUUID()
  customer_id: string;

  @ApiPropertyOptional({ example: 50.0, description: 'Amount paid upfront' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  paid_amount: number;

  @ApiPropertyOptional({
    enum: PaymentMethod,
    description: 'Required when paid_amount is positive',
  })
  @ValidateIf((payload: CreateInvoiceDto) => (payload.paid_amount ?? 0) > 0)
  @IsEnum(PaymentMethod)
  payment_method?: PaymentMethod;

  @ApiPropertyOptional({ enum: DiscountType, default: DiscountType.NONE })
  @IsOptional()
  @IsEnum(DiscountType)
  discount_type?: DiscountType;

  @ApiPropertyOptional({
    example: 10,
    description: 'Percentage or fixed NPR amount, according to discount_type',
  })
  @ValidateIf(
    (payload: CreateInvoiceDto) =>
      payload.discount_type !== undefined &&
      payload.discount_type !== DiscountType.NONE,
  )
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  discount_value?: number;

  @ApiPropertyOptional({
    example: 'TXN123456',
    description: 'Payment reference',
  })
  @IsOptional()
  @IsString()
  payment_reference: string;

  @ApiPropertyOptional({
    example: 'Payment due in 30 days',
    description: 'Notes',
  })
  @IsOptional()
  @IsString()
  notes: string;

  @ApiProperty({ type: [CreateInvoiceItemDto], description: 'Invoice items' })
  @IsNotEmpty()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateInvoiceItemDto)
  items: CreateInvoiceItemDto[];
}
