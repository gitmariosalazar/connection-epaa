import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  ILegacyConnectionSyncPort,
  LEGACY_CONNECTION_SYNC_PORT,
} from '../../../../shared/legacy-sync/domain/ports/legacy-connection-sync.port';
import { RpcException } from '@nestjs/microservices';
import {
  BENEFIT_PROCESS_REPOSITORY,
  IBenefitProcessRepository,
} from '../../domain/contracts/benefit-process.interface.repository';
import { RevokeBenefitDto } from '../dto/request/benefit-process.requests';
import { BenefitRecordResponseDto } from '../dto/response/benefit-process.responses';
import { BenefitProcessMapper } from '../mappers/benefit-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

@Injectable()
export class RevokeBenefitUseCase {
  private readonly logger = new Logger(RevokeBenefitUseCase.name);

  constructor(
    @Inject(BENEFIT_PROCESS_REPOSITORY)
    private readonly repository: IBenefitProcessRepository,
    @Optional()
    @Inject(LEGACY_CONNECTION_SYNC_PORT)
    private readonly legacyConnectionSyncPort?: ILegacyConnectionSyncPort,
  ) {}

  async execute(dto: RevokeBenefitDto): Promise<BenefitRecordResponseDto> {
    const benefitId = dto.benefitId?.trim();
    const terminationReason = dto.terminationReason?.trim();
    const userId = dto.userId?.trim();

    if (!benefitId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'benefitId es obligatorio.',
      });
    }
    if (!terminationReason || terminationReason.length < 3) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message:
          'Debe especificar un motivo de finalización/revocación válido (mínimo 3 caracteres).',
      });
    }
    if (!userId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'userId autenticado es obligatorio.',
      });
    }

    const updated = await this.repository.revokeBenefit({
      benefitId,
      terminationReason: terminationReason.slice(0, 50),
      userId,
    });

    this.logger.log(
      `✅ Beneficio ${benefitId} (acometida=${updated.connectionId}) revocado por motivo: ${terminationReason}`,
    );

    if (updated.connectionId) {
      this.legacyConnectionSyncPort?.syncConnectionById(
        updated.connectionId,
        userId,
      );
    }

    return BenefitProcessMapper.toBenefitRecordResponse(updated);
  }
}
