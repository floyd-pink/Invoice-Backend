import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsNumber,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { CreateInvoiceDto } from 'src/invoice_items/dto/invoice_items.dto';

export class SyncOfflineInvoiceDto {
  @IsUUID()
  deviceId: string;

  @IsUUID()
  grantId: string;

  @IsUUID()
  clientInvoiceId: string;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  sequence: number;

  @IsDateString()
  deviceCreatedAt: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  expectedTotal: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  expectedVat: number;

  @ValidateNested()
  @Type(() => CreateInvoiceDto)
  invoice: CreateInvoiceDto;
}
