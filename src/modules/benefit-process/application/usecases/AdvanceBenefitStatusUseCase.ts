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
import { BenefitStatusEnum } from '../../domain/enums/benefit-process.enums';
import { BenefitDomainPolicy } from '../../domain/services/benefit-domain.policy';
import { AdvanceBenefitStatusDto } from '../dto/request/benefit-process.requests';
import { AdvanceBenefitStatusResponseDto } from '../dto/response/benefit-process.responses';
import { BenefitProcessMapper } from '../mappers/benefit-process.mapper';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * AdvanceBenefitStatusUseCase (SRP)
 * Avanza el estado de una solicitud de Beneficio Social (Trámites 5 y 6).
 * Al pasar a `SUMINISTRO_ACTIVO`, el trigger PostgreSQL `trg_tramite_beneficio_completado`
 * ejecuta automáticamente `public.fn_aplicar_beneficio_acometida(...)`, inserta el registro
 * activo en `public.acometida_beneficio` y replica el expediente a `documents.relacion_acometida`.
 */
@Injectable()
export class AdvanceBenefitStatusUseCase {
  private readonly logger = new Logger(AdvanceBenefitStatusUseCase.name);

  constructor(
    @Inject(BENEFIT_PROCESS_REPOSITORY)
    private readonly repository: IBenefitProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
    @Optional()
    @Inject(LEGACY_CONNECTION_SYNC_PORT)
    private readonly legacyConnectionSyncPort?: ILegacyConnectionSyncPort,
  ) {}

  async execute(
    dto: AdvanceBenefitStatusDto,
  ): Promise<AdvanceBenefitStatusResponseDto> {
    const requestId = dto.requestId?.trim();
    const userId = dto.userId?.trim();
    const comment = dto.comment?.trim();

    if (!requestId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId es obligatorio.',
      });
    }
    if (!userId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'userId autenticado es obligatorio.',
      });
    }
    if (!comment) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'comment es obligatorio para auditoría del cambio de estado.',
      });
    }

    const current =
      await this.repository.findBenefitRequestSummary(requestId);
    if (
      !current ||
      !BenefitDomainPolicy.isBenefitRequestTypeId(current.requestTypeId)
    ) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `No se encontró la solicitud de beneficio ${requestId}.`,
      });
    }

    const targetStatus = dto.targetStatus
      ?.toString()
      .trim()
      .toUpperCase() as BenefitStatusEnum;

    const transitionCheck = BenefitDomainPolicy.validateStatusTransition(
      current.status,
      targetStatus,
    );
    if (!transitionCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: transitionCheck.reason,
      });
    }

    if (
      targetStatus === BenefitStatusEnum.DOCS_REJECTED &&
      !dto.rejectionReason?.trim()
    ) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message:
          'rejectionReason es obligatorio cuando se observa documentación (DOCS_REJECTED).',
      });
    }

    const resolvedConadis =
      dto.conadisCard?.trim() || current.conadisCard || null;
    const resolvedPct =
      dto.disabilityPercentage !== undefined &&
      dto.disabilityPercentage !== null
        ? Number(dto.disabilityPercentage)
        : current.disabilityPercentage;
    const resolvedExpiration =
      dto.expirationDate?.trim() || current.expirationDate || null;

    if (targetStatus === BenefitStatusEnum.SUMINISTRO_ACTIVO) {
      const disabilityCheck = BenefitDomainPolicy.validateDisabilityMetadata(
        current.benefitType,
        resolvedConadis,
        resolvedPct,
        resolvedExpiration,
      );
      if (!disabilityCheck.isValid) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: disabilityCheck.reason,
        });
      }
    }

    await this.repository.advanceBenefitStatus({
      requestId: current.requestId,
      targetStatus,
      userId,
      comment,
      rejectionReason: dto.rejectionReason?.trim() || null,
      conadisCard: resolvedConadis,
      disabilityPercentage: resolvedPct,
      expirationDate: resolvedExpiration,
      extraData: dto.extraData,
    });

    const benefitApplied =
      targetStatus === BenefitStatusEnum.SUMINISTRO_ACTIVO;

    const appliedRecordModel = benefitApplied
      ? await this.repository.findBenefitRecordByRequestId(current.requestId)
      : null;

    // Notificar al ciudadano (best-effort)
    try {
      const recipientId =
        await this.repository.findNotificationRecipientBySolicitudId(
          current.requestId,
        );
      if (recipientId) {
        if (targetStatus === BenefitStatusEnum.DOCS_APPROVED) {
          this.notifications.notifyDocsAprobados(
            recipientId,
            current.requestId,
          );
        } else if (targetStatus === BenefitStatusEnum.DOCS_REJECTED) {
          this.notifications.notifyDocsRechazados(
            recipientId,
            current.requestId,
            dto.rejectionReason?.trim() || comment,
          );
        } else if (targetStatus === BenefitStatusEnum.SUMINISTRO_ACTIVO) {
          this.notifications.notifySuministroActivo(
            recipientId,
            current.requestId,
            current.connectionId ?? current.requestNumber,
            appliedRecordModel?.benefitTypeName ?? current.benefitType,
          );
        }
      }
    } catch (notifyErr) {
      this.logger.warn(
        `⚠️ Error no bloqueante al notificar avance de beneficio: ${(notifyErr as Error).message}`,
      );
    }

    this.logger.log(
      `✅ Trámite Beneficio ${current.requestNumber} (${current.benefitType}) avanzó: ${current.status} -> ${targetStatus} (aplicado=${benefitApplied})`,
    );

    if (benefitApplied && current.connectionId) {
      this.legacyConnectionSyncPort?.syncConnectionById(
        current.connectionId,
        userId,
      );
    }

    return {
      requestId: current.requestId,
      requestNumber: current.requestNumber,
      connectionId: current.connectionId,
      benefitType: current.benefitType,
      previousStatus: current.status,
      newStatus: targetStatus,
      benefitApplied,
      benefitRecord: appliedRecordModel
        ? BenefitProcessMapper.toBenefitRecordResponse(appliedRecordModel)
        : null,
    };
  }
}
