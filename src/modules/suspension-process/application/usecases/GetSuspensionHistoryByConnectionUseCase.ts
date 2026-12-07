import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import { SuspensionHistoryEntryResponseDto } from '../dto/response/suspension-process.responses';
import { SuspensionProcessMapper } from '../mappers/suspension-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

@Injectable()
export class GetSuspensionHistoryByConnectionUseCase {
  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
  ) {}

  async execute(
    connectionId: string,
  ): Promise<SuspensionHistoryEntryResponseDto[]> {
    const cleaned = connectionId?.trim();
    if (!cleaned) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'connectionId es obligatorio.',
      });
    }

    const { items } = await this.repository.findSuspensionHistory({
      connectionId: cleaned,
      limit: 100,
      offset: 0,
    });

    return items.map((item) =>
      SuspensionProcessMapper.toHistoryEntryResponse(item),
    );
  }
}
