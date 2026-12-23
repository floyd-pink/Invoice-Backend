import { Module } from '@nestjs/common';
import { VatEngineService } from './vat-engine.service';
import { VatEngineController } from './vat-engine.controller';

@Module({
  providers: [VatEngineService],
  controllers: [VatEngineController],
  exports: [VatEngineService],
})
export class VatEngineModule {}
