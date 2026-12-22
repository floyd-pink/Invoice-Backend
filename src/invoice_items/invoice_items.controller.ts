import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
  ParseUUIDPipe,
  StreamableFile,
} from '@nestjs/common';
import { CreateInvoiceDto } from '../invoice_items/dto/invoice_items.dto';
import { InvoiceItemsService } from './invoice_items.service';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';
import { ActiveUser } from 'src/common/decorators/active-user.decorator';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { BusinessId } from 'src/common/decorators/business-id.decorator';
import { GetInvoicesDto } from './dto/get_invoices.dto';
import { PreviewVatBillDto } from 'src/invoice_items/dto/preview_vat_bill.dto';

@ApiTags('Invoices')
@ApiBearerAuth('JWT-auth')
@Controller('invoice-items')
export class InvoiceItemsController {
  constructor(private readonly invoiceItemsService: InvoiceItemsService) {}

  @Post('create-invoice')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Create a new invoice for a business' })
  @ApiResponse({ status: 201, description: 'Invoice created successfully' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Business not found' })
  async createInvoice(
    @ActiveUser() user: { sub: string },
    @Body() invoice_payload: CreateInvoiceDto,
    @BusinessId() businessId: string,
  ) {
    const userId = Number(user.sub);

    return this.invoiceItemsService.createInvoice(
      invoice_payload,
      businessId,
      userId,
    );
  }
  @Get('/invoices')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Retrieve a list of invoices for a business' })
  @ApiResponse({
    status: 200,
    description: 'List of invoices retrieved successfully',
  })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Unauthorized access' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async getInvoices(
    @ActiveUser() user: { sub: string },
    @BusinessId() businessId: string,
    @Query() query: GetInvoicesDto,
  ) {
    const userId = Number(user.sub);
    return this.invoiceItemsService.getInvoices(businessId, userId, query);
  }

  @ApiOperation({ summary: 'Retrieve an invoice by its ID' })
  @ApiResponse({ status: 200, description: 'Invoice retrieved successfully' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Unauthorized access' })
  @ApiResponse({ status: 404, description: 'Invoice not found' })
  @Get('/invoice/:invoiceId')
  @UseGuards(JwtAuthGuard)
  async getInvoiceById(
    @ActiveUser() user: { sub: string },
    @BusinessId() businessId: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ) {
    const userId = Number(user.sub);

    return this.invoiceItemsService.getInvoiceById(
      invoiceId,
      businessId,
      userId,
    );
  }

  @Get('/invoice/:invoiceId/pdf')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Retrieve an invoice PDF by its ID' })
  @ApiResponse({
    status: 200,
    description: 'Invoice PDF retrieved successfully',
  })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Unauthorized access' })
  @ApiResponse({ status: 404, description: 'Invoice not found' })
  async getInvoicePdf(
    @ActiveUser() user: { sub: string },
    @BusinessId() businessId: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ): Promise<StreamableFile> {
    const userId = Number(user.sub);
    const stream = await this.invoiceItemsService.getInvoicePdf(
      invoiceId,
      businessId,
      userId,
    );
    return new StreamableFile(stream, {
      type: 'application/pdf',
      disposition: `attachment; filename=Invoice-${invoiceId}.pdf`,
    });
  }

  @Post('/invoice/preview-vat')
  @UseGuards(JwtAuthGuard)
  async previewVatInvoice(
    @ActiveUser() user: { sub: string },
    @BusinessId() businessId: string,
    @Body() payload: PreviewVatBillDto,
  ) {
    const userId = Number(user.sub);
    return this.invoiceItemsService.previewVatInvoice(
      payload,
      businessId,
      userId,
    );
  }
}
