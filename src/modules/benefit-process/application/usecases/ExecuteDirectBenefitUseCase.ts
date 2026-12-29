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
import { BenefitTypeEnum } from '../../domain/enums/benefit-process.enums';
import { BenefitDomainPolicy } from '../../domain/services/benefit-domain.policy';
import { ExecuteDirectBenefitDto } from '../dto/request/benefit-process.requests';
import { BenefitRecordResponseDto } from '../dto/response/benefit-process.responses';
import { BenefitProcessMapper } from '../mappers/benefit-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * ExecuteDirectBenefitUseCase (SRP)
 * Aplicación directa de Beneficio Social (Tercera Edad o Discapacidad) desde ventanilla/administración.
 * Ejecuta directamente `public.fn_aplicar_beneficio_acometida(...)` respetando el principio de no invasión.
 */
@Injectable()
export class ExecuteDirectBenefitUseCase {
  private readonly logger = new Logger(ExecuteDirectBenefitUseCase.name);

  constructor(
    @Inject(BENEFIT_PROCESS_REPOSITORY)
    private readonly repository: IBenefitProcessRepository,
    @Optional()
    @Inject(LEGACY_CONNECTION_SYNC_PORT)
    private readonly legacyConnectionSyncPort?: ILegacyConnectionSyncPort,
  ) {}

  async execute(
    dto: ExecuteDirectBenefitDto,
  ): Promise<BenefitRecordResponseDto> {
    const connectionId = dto.connectionId?.trim();
    const userId = dto.userId?.trim();
    const benefitTypeRaw = dto.benefitType?.toString().trim().toUpperCase();

    if (!connectionId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'connectionId es obligatorio.',
      });
    }
    if (!userId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'userId autenticado es obligatorio.',
      });
    }
    if (!BenefitDomainPolicy.isValidBenefitType(benefitTypeRaw)) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `Tipo de beneficio inválido: "${dto.benefitType}". Permitidos: TERCERA_EDAD, DISCAPACIDAD.`,
      });
    }
    const benefitType: BenefitTypeEnum = benefitTypeRaw;

    const conadisCard = dto.conadisCard?.trim() || null;
    const disabilityPercentage =
      dto.disabilityPercentage !== undefined &&
      dto.disabilityPercentage !== null
        ? Number(dto.disabilityPercentage)
        : null;
    const expirationDate = dto.expirationDate?.trim() || null;

    const disabilityCheck = BenefitDomainPolicy.validateDisabilityMetadata(
      benefitType,
      conadisCard,
      disabilityPercentage,
      expirationDate,
    );
    if (!disabilityCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: disabilityCheck.reason,
      });
    }

    const connCtx = await this.repository.findConnectionContext(connectionId);
    if (!connCtx) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `La acometida ${connectionId} no existe en el catastro.`,
      });
    }

    const beneficiaryClientId =
      dto.beneficiaryClientId?.trim() || connCtx.clientId;
    const exists = await this.repository.clientExists(beneficiaryClientId);
    if (!exists) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `El beneficiario ${beneficiaryClientId} no está registrado en el padrón de clientes.`,
      });
    }

    const benefitId = await this.repository.executeDirectBenefit({
      connectionId: connCtx.connectionId,
      beneficiaryClientId,
      benefitType,
      userId,
      resolutionNumber: dto.resolutionNumber?.trim() || null,
      conadisCard:
        benefitType === BenefitTypeEnum.DISCAPACIDAD ? conadisCard : null,
      disabilityPercentage:
        benefitType === BenefitTypeEnum.DISCAPACIDAD
          ? disabilityPercentage
          : null,
      startDate: dto.startDate?.trim() || null,
      expirationDate:
        benefitType === BenefitTypeEnum.DISCAPACIDAD ? expirationDate : null,
      requestId: dto.requestId?.trim() || null,
      documentId: dto.documentId?.trim() || null,
    });

    const record = await this.repository.findBenefitRecordById(benefitId);
    if (!record) {
      throw new RpcException({
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
        message: `El beneficio fue aplicado (id=${benefitId}) pero no pudo recuperarse su registro.`,
      });
    }

    this.logger.log(
      `✅ Beneficio directo ${benefitType} aplicado a acometida ${connCtx.connectionId} (beneficiario=${beneficiaryClientId}, id=${benefitId})`,
    );

    this.legacyConnectionSyncPort?.syncConnectionById(
      connCtx.connectionId,
      userId,
    );

    return BenefitProcessMapper.toBenefitRecordResponse(record);
  }
}
