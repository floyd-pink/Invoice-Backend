import { PickType } from '@nestjs/swagger';
import { CreateInvoiceDto } from 'src/invoice_items/dto/invoice_items.dto';

export class PreviewVatBillDto extends PickType(CreateInvoiceDto, [
  'items',
  'discount_type',
  'discount_value',
] as const) {}
