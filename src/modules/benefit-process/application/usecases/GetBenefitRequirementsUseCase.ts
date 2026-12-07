import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  BENEFIT_PROCESS_REPOSITORY,
  IBenefitProcessRepository,
} from '../../domain/contracts/benefit-process.interface.repository';
import { BenefitTypeEnum } from '../../domain/enums/benefit-process.enums';
import { BenefitDomainPolicy } from '../../domain/services/benefit-domain.policy';
import { GetBenefitRequirementsDto } from '../dto/request/benefit-process.requests';
import { BenefitRequirementResponseDto } from '../dto/response/benefit-process.responses';
import { BenefitProcessMapper } from '../mappers/benefit-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

@Injectable()
export class GetBenefitRequirementsUseCase {
  constructor(
    @Inject(BENEFIT_PROCESS_REPOSITORY)
    private readonly repository: IBenefitProcessRepository,
  ) {}

  async execute(
    dto?: GetBenefitRequirementsDto,
  ): Promise<BenefitRequirementResponseDto[]> {
    let filterType: BenefitTypeEnum | undefined;
    if (dto?.benefitType) {
      const normalized = dto.benefitType.toString().trim().toUpperCase();
      if (!BenefitDomainPolicy.isValidBenefitType(normalized)) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: `Tipo de beneficio inválido: "${dto.benefitType}". Permitidos: TERCERA_EDAD, DISCAPACIDAD.`,
        });
      }
      filterType = normalized;
    }

    const models = await this.repository.getRequirements(filterType);
    return models.map((model) =>
      BenefitProcessMapper.toRequirementResponse(model),
    );
  }
}
