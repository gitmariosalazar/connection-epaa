import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  IOwnerProcessRepository,
  OWNER_PROCESS_REPOSITORY,
} from '../../domain/contracts/owner-process.interface.repository';
import { PaginatedOwnerHistoryResponseDto } from '../dto/response/owner-history.response';
import { OwnerProcessMapper } from '../mappers/owner-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

@Injectable()
export class GetOwnerHistoryByClientUseCase {
  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
  ) {}

  async execute(
    clientId: string,
    limit?: number,
    offset?: number,
  ): Promise<PaginatedOwnerHistoryResponseDto> {
    const normalized = clientId?.trim();
    if (!normalized) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'clientId es obligatorio.',
      });
    }

    const safeLimit = Math.min(
      Math.max(Number(limit) || DEFAULT_LIMIT, 1),
      MAX_LIMIT,
    );
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const { items, total } = await this.repository.findOwnerHistoryByClientId(
      normalized,
      safeLimit,
      safeOffset,
    );

    return {
      items: items.map((entry) =>
        OwnerProcessMapper.toHistoryEntryResponse(entry),
      ),
      total,
      limit: safeLimit,
      offset: safeOffset,
    };
  }
}
