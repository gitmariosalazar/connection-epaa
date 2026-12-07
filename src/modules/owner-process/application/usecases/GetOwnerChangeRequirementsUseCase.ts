import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  IOwnerProcessRepository,
  OWNER_PROCESS_REPOSITORY,
} from '../../domain/contracts/owner-process.interface.repository';
import { OwnerPersonTypeEnum } from '../../domain/enums/owner-process.enums';
import { OwnerChangeDomainPolicy } from '../../domain/services/owner-change-domain.policy';
import { OwnerRequirementResponseDto } from '../dto/response/owner-requirement.response';
import { OwnerProcessMapper } from '../mappers/owner-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

@Injectable()
export class GetOwnerChangeRequirementsUseCase {
  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
  ) {}

  async execute(personType?: string): Promise<OwnerRequirementResponseDto[]> {
    let resolvedPersonType: OwnerPersonTypeEnum | undefined;
    if (personType?.trim()) {
      const normalized = personType.trim().toUpperCase();
      if (!OwnerChangeDomainPolicy.isValidPersonType(normalized)) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: `Tipo de persona inválido: ${personType}. Valores permitidos: NATURAL, JURIDICA.`,
        });
      }
      resolvedPersonType = normalized;
    }

    const requirements = await this.repository.getRequirements();
    return requirements
      .filter((req) =>
        OwnerChangeDomainPolicy.appliesToPersonType(
          req.documentTypeCode,
          resolvedPersonType,
        ),
      )
      .map((req) => {
        const dto = OwnerProcessMapper.toRequirementResponse(req);
        return {
          ...dto,
          isMandatory:
            OwnerChangeDomainPolicy.isRequirementMandatoryForPersonType(
              req.documentTypeCode,
              resolvedPersonType,
              req.isMandatory,
            ),
        };
      });
  }
}
