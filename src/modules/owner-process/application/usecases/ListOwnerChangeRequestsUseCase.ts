import { Inject, Injectable } from '@nestjs/common';
import {
  IOwnerProcessRepository,
  OWNER_PROCESS_REPOSITORY,
} from '../../domain/contracts/owner-process.interface.repository';
import { ListOwnerChangeRequestsDto } from '../dto/request/list-owner-change-requests.request';
import { PaginatedOwnerChangeRequestsResponseDto } from '../dto/response/owner-change-request.response';
import { OwnerProcessMapper } from '../mappers/owner-process.mapper';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

@Injectable()
export class ListOwnerChangeRequestsUseCase {
  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
  ) {}

  async execute(
    dto: ListOwnerChangeRequestsDto,
  ): Promise<PaginatedOwnerChangeRequestsResponseDto> {
    const safeLimit = Math.min(
      Math.max(Number(dto.limit) || DEFAULT_LIMIT, 1),
      MAX_LIMIT,
    );
    const safeOffset = Math.max(Number(dto.offset) || 0, 0);

    const { items, total } = await this.repository.listOwnerChangeRequests({
      status: dto.status?.trim() || undefined,
      connectionId: dto.connectionId?.trim() || undefined,
      clientId: dto.clientId?.trim() || undefined,
      analystId: dto.analystId?.trim() || undefined,
      limit: safeLimit,
      offset: safeOffset,
    });

    return {
      items: items.map((item) => OwnerProcessMapper.toRequestResponse(item)),
      total,
      limit: safeLimit,
      offset: safeOffset,
    };
  }
}
