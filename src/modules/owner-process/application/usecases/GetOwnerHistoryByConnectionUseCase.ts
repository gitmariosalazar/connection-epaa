import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  IOwnerProcessRepository,
  OWNER_PROCESS_REPOSITORY,
} from '../../domain/contracts/owner-process.interface.repository';
import { OwnerHistoryEntryResponseDto } from '../dto/response/owner-history.response';
import { OwnerProcessMapper } from '../mappers/owner-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

@Injectable()
export class GetOwnerHistoryByConnectionUseCase {
  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
  ) {}

  async execute(connectionId: string): Promise<OwnerHistoryEntryResponseDto[]> {
    const normalized = connectionId?.trim();
    if (!normalized) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'connectionId es obligatorio.',
      });
    }

    const history =
      await this.repository.findOwnerHistoryByConnectionId(normalized);
    return history.map((entry) =>
      OwnerProcessMapper.toHistoryEntryResponse(entry),
    );
  }
}
