import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  IOwnerProcessRepository,
  OWNER_PROCESS_REPOSITORY,
} from '../../domain/contracts/owner-process.interface.repository';
import { CurrentOwnerResponseDto } from '../dto/response/current-owner.response';
import { OwnerProcessMapper } from '../mappers/owner-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

@Injectable()
export class GetCurrentOwnerUseCase {
  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
  ) {}

  async execute(connectionId: string): Promise<CurrentOwnerResponseDto> {
    const normalized = connectionId?.trim();
    if (!normalized) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'connectionId es obligatorio.',
      });
    }

    const currentOwner =
      await this.repository.findCurrentOwnerByConnectionId(normalized);
    if (!currentOwner) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `No se encontró titular vigente para la acometida ${normalized}.`,
      });
    }

    return OwnerProcessMapper.toCurrentOwnerResponse(currentOwner);
  }
}
