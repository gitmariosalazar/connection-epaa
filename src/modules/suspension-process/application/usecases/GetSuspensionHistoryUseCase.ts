import { Inject, Injectable } from '@nestjs/common';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import { ListSuspensionHistoryDto } from '../dto/request/suspension-process.requests';
import { PaginatedSuspensionHistoryResponseDto } from '../dto/response/suspension-process.responses';
import { SuspensionProcessMapper } from '../mappers/suspension-process.mapper';

@Injectable()
export class GetSuspensionHistoryUseCase {
  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
  ) {}

  async execute(
    dto: ListSuspensionHistoryDto = {},
  ): Promise<PaginatedSuspensionHistoryResponseDto> {
    const limit = Math.min(Math.max(Number(dto.limit) || 20, 1), 100);
    const offset = Math.max(Number(dto.offset) || 0, 0);

    const { items, total } = await this.repository.findSuspensionHistory({
      connectionId: dto.connectionId?.trim() || undefined,
      clientId: dto.clientId?.trim() || undefined,
      suspensionType: dto.suspensionType?.trim().toUpperCase() || undefined,
      limit,
      offset,
    });

    return {
      items: items.map((item) =>
        SuspensionProcessMapper.toHistoryEntryResponse(item),
      ),
      total,
      limit,
      offset,
    };
  }
}
