import { Test, TestingModule } from '@nestjs/testing';
import { OfflineSalesController } from './offline-sales.controller';

describe('OfflineSalesController', () => {
  let controller: OfflineSalesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OfflineSalesController],
    }).compile();

    controller = module.get<OfflineSalesController>(OfflineSalesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
