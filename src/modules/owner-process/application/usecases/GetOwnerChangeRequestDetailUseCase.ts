import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  IOwnerProcessRepository,
  OWNER_PROCESS_REPOSITORY,
} from '../../domain/contracts/owner-process.interface.repository';
import { OwnerChangeRequestResponseDto } from '../dto/response/owner-change-request.response';
import { OwnerProcessMapper } from '../mappers/owner-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

@Injectable()
export class GetOwnerChangeRequestDetailUseCase {
  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
  ) {}

  async execute(requestId: string): Promise<OwnerChangeRequestResponseDto> {
    const normalized = requestId?.trim();
    if (!normalized) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId es obligatorio.',
      });
    }

    const detail = await this.repository.findOwnerChangeRequestDetail(normalized);
    if (!detail) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `No se encontró el expediente de cambio de propietario ${normalized}.`,
      });
    }

    return OwnerProcessMapper.toRequestResponse(detail);
  }
}
