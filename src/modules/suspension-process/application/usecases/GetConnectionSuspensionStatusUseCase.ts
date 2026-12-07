import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import { SuspensionConnectionStatusResponseDto } from '../dto/response/suspension-process.responses';
import { SuspensionProcessMapper } from '../mappers/suspension-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

@Injectable()
export class GetConnectionSuspensionStatusUseCase {
  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
  ) {}

  async execute(
    connectionId: string,
  ): Promise<SuspensionConnectionStatusResponseDto> {
    const cleaned = connectionId?.trim();
    if (!cleaned) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'connectionId es obligatorio.',
      });
    }

    const statusModel =
      await this.repository.findConnectionSuspensionStatus(cleaned);
    if (!statusModel) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `No se encontró la acometida ${cleaned} en catastro.`,
      });
    }

    return SuspensionProcessMapper.toConnectionStatusResponse(statusModel);
  }
}
