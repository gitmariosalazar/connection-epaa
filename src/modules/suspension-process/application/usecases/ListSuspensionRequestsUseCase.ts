import { Inject, Injectable } from '@nestjs/common';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import { ListSuspensionRequestsDto } from '../dto/request/suspension-process.requests';
import { PaginatedSuspensionRequestsResponseDto } from '../dto/response/suspension-process.responses';
import { SuspensionProcessMapper } from '../mappers/suspension-process.mapper';

@Injectable()
export class ListSuspensionRequestsUseCase {
  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
  ) {}

  async execute(
    dto: ListSuspensionRequestsDto = {},
  ): Promise<PaginatedSuspensionRequestsResponseDto> {
    const limit = Math.min(Math.max(Number(dto.limit) || 20, 1), 100);
    const offset = Math.max(Number(dto.offset) || 0, 0);

    const { items, total } = await this.repository.listSuspensionRequests({
      status: dto.status?.trim().toUpperCase() || undefined,
      suspensionType: dto.suspensionType?.trim().toUpperCase() || undefined,
      connectionId: dto.connectionId?.trim() || undefined,
      clientId: dto.clientId?.trim() || undefined,
      analystId: dto.analystId?.trim() || undefined,
      limit,
      offset,
    });

    return {
      items: items.map((item) =>
        SuspensionProcessMapper.toRequestResponse(item),
      ),
      total,
      limit,
      offset,
    };
  }
}
