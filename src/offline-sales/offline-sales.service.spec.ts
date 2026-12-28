import { Test, TestingModule } from '@nestjs/testing';
import { OfflineSalesService } from './offline-sales.service';

describe('OfflineSalesService', () => {
  let service: OfflineSalesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [OfflineSalesService],
    }).compile();

    service = module.get<OfflineSalesService>(OfflineSalesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
