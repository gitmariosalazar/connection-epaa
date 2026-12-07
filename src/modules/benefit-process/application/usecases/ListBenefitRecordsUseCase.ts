import { Inject, Injectable } from '@nestjs/common';
import {
  BENEFIT_PROCESS_REPOSITORY,
  IBenefitProcessRepository,
} from '../../domain/contracts/benefit-process.interface.repository';
import { ListBenefitRecordsDto } from '../dto/request/benefit-process.requests';
import { PaginatedBenefitRecordsResponseDto } from '../dto/response/benefit-process.responses';
import { BenefitProcessMapper } from '../mappers/benefit-process.mapper';

@Injectable()
export class ListBenefitRecordsUseCase {
  constructor(
    @Inject(BENEFIT_PROCESS_REPOSITORY)
    private readonly repository: IBenefitProcessRepository,
  ) {}

  async execute(
    dto: ListBenefitRecordsDto = {},
  ): Promise<PaginatedBenefitRecordsResponseDto> {
    const limit = Math.min(Math.max(Number(dto.limit) || 20, 1), 100);
    const offset = Math.max(Number(dto.offset) || 0, 0);

    const { items, total } = await this.repository.listBenefitRecords({
      connectionId: dto.connectionId?.trim() || undefined,
      clientId: dto.clientId?.trim() || undefined,
      benefitType: dto.benefitType?.trim().toUpperCase() || undefined,
      status: dto.status?.trim().toUpperCase() || undefined,
      limit,
      offset,
    });

    return {
      items: items.map((item) =>
        BenefitProcessMapper.toBenefitRecordResponse(item),
      ),
      total,
      limit,
      offset,
    };
  }
}
