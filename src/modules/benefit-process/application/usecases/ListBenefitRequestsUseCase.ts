import { Inject, Injectable } from '@nestjs/common';
import {
  BENEFIT_PROCESS_REPOSITORY,
  IBenefitProcessRepository,
} from '../../domain/contracts/benefit-process.interface.repository';
import { ListBenefitRequestsDto } from '../dto/request/benefit-process.requests';
import { PaginatedBenefitRequestsResponseDto } from '../dto/response/benefit-process.responses';
import { BenefitProcessMapper } from '../mappers/benefit-process.mapper';

@Injectable()
export class ListBenefitRequestsUseCase {
  constructor(
    @Inject(BENEFIT_PROCESS_REPOSITORY)
    private readonly repository: IBenefitProcessRepository,
  ) {}

  async execute(
    dto: ListBenefitRequestsDto = {},
  ): Promise<PaginatedBenefitRequestsResponseDto> {
    const limit = Math.min(Math.max(Number(dto.limit) || 20, 1), 100);
    const offset = Math.max(Number(dto.offset) || 0, 0);

    const { items, total } = await this.repository.listBenefitRequests({
      status: dto.status?.trim().toUpperCase() || undefined,
      benefitType: dto.benefitType?.trim().toUpperCase() || undefined,
      connectionId: dto.connectionId?.trim() || undefined,
      clientId: dto.clientId?.trim() || undefined,
      analystId: dto.analystId?.trim() || undefined,
      limit,
      offset,
    });

    return {
      items: items.map((item) => BenefitProcessMapper.toRequestResponse(item)),
      total,
      limit,
      offset,
    };
  }
}
