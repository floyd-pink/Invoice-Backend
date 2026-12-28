import { Body, Controller, Post } from '@nestjs/common';
import { ActiveUser } from 'src/common/decorators/active-user.decorator';
import { BusinessId } from 'src/common/decorators/business-id.decorator';
import { SyncOfflineInvoiceDto } from './dto/sync-offline-invoice.dto';
import { IssueOfflineGrantDto } from './dto/issue-offline-grant.dto';
import { OfflineSalesService } from './offline-sales.service';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';

@Controller('offline-sales')
export class OfflineSalesController {
  constructor(private readonly offlineSalesService: OfflineSalesService) {}
  @ApiOperation({ summary: 'Register a new offline device for the business' })
  @ApiResponse({ status: 201, description: 'Device registered successfully' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Business not found' })
  @Post('devices')
  registerDevice(
    @BusinessId() businessId: string,
    @ActiveUser() user: { sub: string },
  ) {
    return this.offlineSalesService.registerDevice(
      businessId,
      Number(user.sub),
    );
  }

  @Post('grants')
  issueGrant(
    @Body() dto: IssueOfflineGrantDto,
    @BusinessId() businessId: string,
    @ActiveUser() user: { sub: string },
  ) {
    return this.offlineSalesService.issueGrant(
      dto,
      businessId,
      Number(user.sub),
    );
  }

  @Post('invoices')
  syncInvoice(
    @Body() dto: SyncOfflineInvoiceDto,
    @BusinessId() businessId: string,
    @ActiveUser() user: { sub: string },
  ) {
    return this.offlineSalesService.syncInvoice(
      dto,
      businessId,
      Number(user.sub),
    );
  }
}
