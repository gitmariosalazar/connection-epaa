import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import { SuspensionRequestResponseDto } from '../dto/response/suspension-process.responses';
import { SuspensionProcessMapper } from '../mappers/suspension-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

@Injectable()
export class GetSuspensionRequestDetailUseCase {
  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
  ) {}

  async execute(requestId: string): Promise<SuspensionRequestResponseDto> {
    const cleaned = requestId?.trim();
    if (!cleaned) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId es obligatorio.',
      });
    }

    const detail = await this.repository.findSuspensionRequestDetail(cleaned);
    if (!detail) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `Solicitud de suspensión ${cleaned} no encontrada.`,
      });
    }

    return SuspensionProcessMapper.toRequestResponse(detail);
  }
}
