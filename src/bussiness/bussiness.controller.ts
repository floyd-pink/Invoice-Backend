import { Controller, Post, Body, Get, Patch } from '@nestjs/common';
import {
  CreateBusinessDto,
  UpdateBusinessTaxSettingsDto,
} from './dto/bussiness.dto';
import { BusinessService } from './bussiness.service';
import { ActiveUser } from 'src/common/decorators/active-user.decorator';
import { BusinessId } from 'src/common/decorators/business-id.decorator';
import { SkipBusinessContext } from 'src/common/decorators/skip-business-context.decorator';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

@ApiTags('Business')
@ApiBearerAuth('JWT-auth')
@Controller('business')
export class BusinessController {
  constructor(private readonly businessService: BusinessService) {}

  @Post('create-business')
  @SkipBusinessContext()
  @ApiOperation({ summary: 'Create a new business' })
  @ApiResponse({ status: 201, description: 'Business created successfully' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 409, description: 'Business already exists' })
  async createBusiness(
    @Body() payload: CreateBusinessDto,
    @ActiveUser('sub') userId: string,
  ) {
    return this.businessService.createBusiness(payload, userId);
  }

  @Get('tax-settings')
  @ApiOperation({ summary: 'Get the selected business tax settings' })
  getTaxSettings(
    @BusinessId() businessId: string,
    @ActiveUser('sub') userId: string,
  ) {
    return this.businessService.getTaxSettings(businessId, Number(userId));
  }

  @Patch('tax-settings')
  @ApiOperation({ summary: 'Update the selected business tax settings' })
  updateTaxSettings(
    @BusinessId() businessId: string,
    @ActiveUser('sub') userId: string,
    @Body() payload: UpdateBusinessTaxSettingsDto,
  ) {
    return this.businessService.updateTaxSettings(
      businessId,
      Number(userId),
      payload,
    );
  }
}
