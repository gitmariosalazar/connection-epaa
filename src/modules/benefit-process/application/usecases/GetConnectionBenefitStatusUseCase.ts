import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  BENEFIT_PROCESS_REPOSITORY,
  IBenefitProcessRepository,
} from '../../domain/contracts/benefit-process.interface.repository';
import { BenefitConnectionStatusResponseDto } from '../dto/response/benefit-process.responses';
import { BenefitProcessMapper } from '../mappers/benefit-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

@Injectable()
export class GetConnectionBenefitStatusUseCase {
  constructor(
    @Inject(BENEFIT_PROCESS_REPOSITORY)
    private readonly repository: IBenefitProcessRepository,
  ) {}

  async execute(
    connectionId: string,
  ): Promise<BenefitConnectionStatusResponseDto> {
    const cleaned = connectionId?.trim();
    if (!cleaned) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'connectionId es obligatorio.',
      });
    }

    const status =
      await this.repository.findConnectionBenefitStatus(cleaned);
    if (!status) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `No se encontró la acometida ${cleaned} en el catastro.`,
      });
    }

    return BenefitProcessMapper.toConnectionStatusResponse(status);
  }
}
