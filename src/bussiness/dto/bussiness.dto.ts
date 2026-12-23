import {
  IsEnum,
  IsNotEmpty,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PriceMode, VatStatus } from '../entities/bussiness.entity';

export class CreateBusinessDto {
  @ApiProperty({ example: 'Acme Corporation', description: 'Business name' })
  @IsNotEmpty()
  @IsString()
  name: string;

  @ApiProperty({
    example: '123456789',
    description: 'PAN number (exactly 9 characters)',
  })
  @IsNotEmpty()
  @IsString()
  @Length(9, 9, { message: 'PAN number must be exactly 9 characters' })
  panNumber: string;

  @ApiPropertyOptional({ enum: VatStatus })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(VatStatus)
  vatRegistrationStatus?: VatStatus;

  @ApiPropertyOptional({ enum: PriceMode, default: PriceMode.EXCLUSIVE })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(PriceMode)
  defaultPriceMode?: PriceMode;
}

export class UpdateBusinessTaxSettingsDto {
  @ApiPropertyOptional({ enum: VatStatus })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(VatStatus)
  vatRegistrationStatus?: VatStatus;

  @ApiPropertyOptional({ enum: PriceMode })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(PriceMode)
  defaultPriceMode?: PriceMode;
}
