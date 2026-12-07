import { Inject, Injectable } from '@nestjs/common';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import { SuspensionRequirementResponseDto } from '../dto/response/suspension-process.responses';
import { SuspensionProcessMapper } from '../mappers/suspension-process.mapper';

@Injectable()
export class GetSuspensionRequirementsUseCase {
  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
  ) {}

  async execute(): Promise<SuspensionRequirementResponseDto[]> {
    const models = await this.repository.getRequirements();
    return models.map((m) => SuspensionProcessMapper.toRequirementResponse(m));
  }
}
