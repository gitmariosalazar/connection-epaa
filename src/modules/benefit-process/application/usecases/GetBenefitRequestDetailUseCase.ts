import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  BENEFIT_PROCESS_REPOSITORY,
  IBenefitProcessRepository,
} from '../../domain/contracts/benefit-process.interface.repository';
import { BenefitDomainPolicy } from '../../domain/services/benefit-domain.policy';
import { BenefitRequestResponseDto } from '../dto/response/benefit-process.responses';
import { BenefitProcessMapper } from '../mappers/benefit-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

@Injectable()
export class GetBenefitRequestDetailUseCase {
  constructor(
    @Inject(BENEFIT_PROCESS_REPOSITORY)
    private readonly repository: IBenefitProcessRepository,
  ) {}

  async execute(requestId: string): Promise<BenefitRequestResponseDto> {
    const cleaned = requestId?.trim();
    if (!cleaned) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId es obligatorio.',
      });
    }

    const detail = await this.repository.findBenefitRequestDetail(cleaned);
    if (
      !detail ||
      !BenefitDomainPolicy.isBenefitRequestTypeId(detail.requestTypeId)
    ) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `No se encontró la solicitud de beneficio ${cleaned}.`,
      });
    }

    return BenefitProcessMapper.toRequestResponse(detail);
  }
}
