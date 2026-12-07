import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  BENEFIT_PROCESS_REPOSITORY,
  IBenefitProcessRepository,
} from '../../domain/contracts/benefit-process.interface.repository';
import { BENEFIT_BASE_COST_USD } from '../../domain/constants/benefit-process.constants';
import {
  BenefitChannelEnum,
  BenefitPersonTypeEnum,
  BenefitTypeEnum,
} from '../../domain/enums/benefit-process.enums';
import { BenefitDomainPolicy } from '../../domain/services/benefit-domain.policy';
import { SubmitBenefitRequestDto } from '../dto/request/benefit-process.requests';
import { SubmitBenefitResponseDto } from '../dto/response/benefit-process.responses';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * SubmitBenefitRequestUseCase (SRP)
 * Registra atómicamente una solicitud de Beneficio Social (Trámite 5 Tercera Edad o Trámite 6 Discapacidad)
 * en estado DOCS_SUBMITTED, validando acometida, beneficiario, requisitos documentales y metadatos CONADIS.
 */
@Injectable()
export class SubmitBenefitRequestUseCase {
  private readonly logger = new Logger(SubmitBenefitRequestUseCase.name);

  constructor(
    @Inject(BENEFIT_PROCESS_REPOSITORY)
    private readonly repository: IBenefitProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: SubmitBenefitRequestDto,
  ): Promise<SubmitBenefitResponseDto> {
    const connectionId = dto.connectionId?.trim();
    const userId = dto.userId?.trim();
    const benefitTypeRaw = dto.benefitType?.toString().trim().toUpperCase();

    if (!connectionId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'connectionId (acometida) es obligatorio.',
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

    const ownershipCheck = BenefitDomainPolicy.validateRequesterOwnsConnection(
      connCtx.clientId,
      beneficiaryClientId,
      dto.requesterClientId,
    );
    if (!ownershipCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.FORBIDDEN,
        message: ownershipCheck.reason,
      });
    }

    const beneficiaryExists =
      await this.repository.clientExists(beneficiaryClientId);
    if (!beneficiaryExists) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `El beneficiario con identificación ${beneficiaryClientId} no se encuentra registrado en el padrón de clientes.`,
      });
    }

    const activeRequestNumber = await this.repository.hasActiveBenefitRequest(
      connCtx.connectionId,
    );
    if (activeRequestNumber) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: `La acometida ${connCtx.connectionId} ya tiene una solicitud de beneficio en curso (${activeRequestNumber}).`,
      });
    }

    const documentIds = Array.from(
      new Set((dto.documentIds ?? []).map((id) => id.trim()).filter(Boolean)),
    );
    const dbCodes =
      await this.repository.findDocumentTypeCodesByIds(documentIds);
    const mergedCodes = Array.from(
      new Set([
        ...dbCodes,
        ...(dto.uploadedDocumentCodes ?? [])
          .map((c) => c.trim().toUpperCase())
          .filter(Boolean),
      ]),
    );

    const docsCheck = BenefitDomainPolicy.validateRequiredDocumentsForSubmission(
      benefitType,
      mergedCodes,
    );
    if (!docsCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: docsCheck.reason,
      });
    }

    const requestTypeId = BenefitDomainPolicy.resolveRequestTypeId(benefitType);
    const personType =
      dto.personType && BenefitDomainPolicy.isValidPersonType(dto.personType)
        ? dto.personType
        : BenefitPersonTypeEnum.NATURAL;
    const channelCode =
      dto.channelCode ??
      (dto.requesterClientId
        ? BenefitChannelEnum.WEB_CLIENTES
        : BenefitChannelEnum.VENTANILLA_PRESENCIAL);

    const additionalData: Record<string, unknown> = {
      ...(dto.additionalData ?? {}),
      tipo_beneficio: benefitType,
      acometida_id: connCtx.connectionId,
      titular_acometida_id: connCtx.clientId,
      beneficiario_cliente_id: beneficiaryClientId,
      costo_formulario_usd: BENEFIT_BASE_COST_USD,
      ...(dto.observation?.trim()
        ? { observacion_solicitud: dto.observation.trim() }
        : {}),
      ...(benefitType === BenefitTypeEnum.DISCAPACIDAD
        ? {
            carnet_conadis: conadisCard,
            porcentaje_discapacidad: disabilityPercentage,
            fecha_vencimiento: expirationDate,
          }
        : {}),
    };

    const created = await this.repository.createAndSubmitBenefitRequest({
      requestTypeId,
      benefitType,
      connectionId: connCtx.connectionId,
      beneficiaryClientId,
      userId,
      personType,
      address:
        dto.address?.trim() ||
        connCtx.address ||
        `Acometida ${connCtx.connectionId}`,
      cadastralKey: dto.cadastralKey?.trim() || connCtx.cadastralKey,
      channelCode,
      observation: dto.observation?.trim() || null,
      additionalData,
      documentIds,
    });

    // Notificaciones best-effort (no bloquean el flujo principal)
    try {
      const label =
        benefitType === BenefitTypeEnum.DISCAPACIDAD
          ? 'Beneficio por Discapacidad'
          : 'Beneficio Tercera Edad';

      this.notifications.notifyDocsSubmitted(
        userId,
        created.requestId,
        created.linkedDocumentsCount,
        {
          numeroSolicitud: created.requestNumber,
          tipoAcometida: label,
          tipoPersona: personType,
          direccion:
            dto.address?.trim() ||
            connCtx.address ||
            `Acometida ${connCtx.connectionId}`,
          claveCatastral: connCtx.cadastralKey,
        },
      );

      if (created.analystId) {
        this.notifications.notifyAnalystNewSolicitud(
          created.analystId,
          created.requestId,
          created.linkedDocumentsCount,
          {
            numeroSolicitud: created.requestNumber,
            tipoAcometida: label,
            tipoPersona: personType,
            direccion:
              dto.address?.trim() ||
              connCtx.address ||
              `Acometida ${connCtx.connectionId}`,
            claveCatastral: connCtx.cadastralKey,
          },
        );
      }
    } catch (notifyErr) {
      this.logger.warn(
        `⚠️ Error no bloqueante al notificar creación de solicitud de beneficio: ${(notifyErr as Error).message}`,
      );
    }

    this.logger.log(
      `✅ Solicitud de Beneficio ${benefitType} creada: ${created.requestNumber} (acometida=${connCtx.connectionId}, docs=${created.linkedDocumentsCount})`,
    );

    return {
      requestId: created.requestId,
      requestNumber: created.requestNumber,
      requestTypeId: created.requestTypeId,
      connectionId: connCtx.connectionId,
      clientId: beneficiaryClientId,
      benefitType,
      status: created.status,
      analystId: created.analystId,
      linkedDocumentsCount: created.linkedDocumentsCount,
    };
  }
}
