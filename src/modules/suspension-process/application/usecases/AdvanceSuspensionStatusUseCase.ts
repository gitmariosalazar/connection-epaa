import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  ILegacyConnectionSyncPort,
  LEGACY_CONNECTION_SYNC_PORT,
} from '../../../../shared/legacy-sync/domain/ports/legacy-connection-sync.port';
import { RpcException } from '@nestjs/microservices';
import { randomUUID } from 'crypto';
import { SUSPENSION_REQUEST_TYPE_ID } from '../../domain/constants/suspension-process.constants';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import { SuspensionStatusEnum } from '../../domain/enums/suspension-process.enums';
import { SuspensionDomainPolicy } from '../../domain/services/suspension-domain.policy';
import { AdvanceSuspensionStatusDto } from '../dto/request/suspension-process.requests';
import { AdvanceSuspensionStatusResponseDto } from '../dto/response/suspension-process.responses';
import { SuspensionProcessMapper } from '../mappers/suspension-process.mapper';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { IConnectionSuspendedEventPublisher } from '../../../state-history/domain/contracts/connection-suspended-event.publisher.interface';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * AdvanceSuspensionStatusUseCase — Avanza el estado de una solicitud de Suspensión (Trámite 7).
 * Cuando alcanza `SUMINISTRO_ACTIVO`, el trigger PostgreSQL `trg_tramite_suspension_completado`
 * ejecuta automáticamente `public.fn_suspender_servicio_acometida(...)` cambiando la acometida
 * a `3: SUSPENDIDA_VOLUNTARIA` (TEMPORAL) o `15: RETIRADA` (DEFINITIVA), replicando el expediente
 * en `documents.relacion_acometida`, y este caso de uso emite el evento Kafka de suspensión al legacy.
 */
@Injectable()
export class AdvanceSuspensionStatusUseCase {
  private readonly logger = new Logger(AdvanceSuspensionStatusUseCase.name);

  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
    @Inject('IConnectionSuspendedEventPublisher')
    private readonly suspendedEventPublisher: IConnectionSuspendedEventPublisher,
    @Optional()
    @Inject(LEGACY_CONNECTION_SYNC_PORT)
    private readonly legacyConnectionSyncPort?: ILegacyConnectionSyncPort,
  ) {}

  async execute(
    dto: AdvanceSuspensionStatusDto,
  ): Promise<AdvanceSuspensionStatusResponseDto> {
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

    const readingCheck = SuspensionDomainPolicy.validateCutoffReading(
      dto.cutoffReading,
    );
    if (!readingCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: readingCheck.reason,
      });
    }

    const current =
      await this.repository.findSuspensionRequestSummary(requestId);
    if (!current || current.requestTypeId !== SUSPENSION_REQUEST_TYPE_ID) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `No se encontró la solicitud de suspensión ${requestId}.`,
      });
    }

    const targetStatus = dto.targetStatus
      ?.toString()
      .trim()
      .toUpperCase() as SuspensionStatusEnum;

    const transitionCheck = SuspensionDomainPolicy.validateStatusTransition(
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
      targetStatus === SuspensionStatusEnum.DOCS_REJECTED &&
      !dto.rejectionReason?.trim()
    ) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message:
          'rejectionReason es obligatorio cuando se observa documentación (DOCS_REJECTED).',
      });
    }

    await this.repository.advanceSuspensionStatus({
      requestId: current.requestId,
      targetStatus,
      userId,
      comment,
      rejectionReason: dto.rejectionReason?.trim() || null,
      paymentReference: dto.paymentReference?.trim() || null,
      sealNumber: dto.sealNumber?.trim() || null,
      cutoffReading: dto.cutoffReading ?? null,
      extraData: dto.extraData,
    });

    const suspensionApplied =
      targetStatus === SuspensionStatusEnum.SUMINISTRO_ACTIVO;

    const suspensionRecordModel =
      suspensionApplied && current.connectionId
        ? await this.repository.findLatestSuspensionHistoryByConnectionId(
            current.connectionId,
          )
        : null;

    // Si la suspensión fue aplicada, sincronizar con legacy vía Kafka (best-effort)
    if (suspensionApplied && current.connectionId) {
      try {
        const connCtx = await this.repository.findConnectionContext(
          current.connectionId,
        );
        if (connCtx) {
          await this.suspendedEventPublisher.publishSuspendedEvent({
            eventId: randomUUID(),
            eventType: 'CONNECTION_SUSPENDED',
            timestamp: new Date().toISOString(),
            data: {
              connectionId: connCtx.connectionId,
              sector: connCtx.sector,
              account: connCtx.account,
              cadastralKey: connCtx.cadastralKey,
              stateId:
                suspensionRecordModel?.newStateId ?? connCtx.currentStateId,
              stateName:
                suspensionRecordModel?.newStateName ?? connCtx.currentStateName,
              reason:
                current.reason ||
                `Suspensión ${current.suspensionType} (${current.requestNumber})`,
              userId,
              effectiveDate: (
                suspensionRecordModel?.effectiveDate ?? new Date()
              ).toISOString(),
              state: 'SUSPENDIDO',
            },
          });
        }
      } catch (legacyErr) {
        this.logger.warn(
          `⚠️ Error no bloqueante al emitir evento Kafka legacy de suspensión: ${(legacyErr as Error).message}`,
        );
      }
    }

    // Notificar al ciudadano (best-effort)
    try {
      const recipientId =
        await this.repository.findNotificationRecipientBySolicitudId(
          current.requestId,
        );
      if (recipientId) {
        if (targetStatus === SuspensionStatusEnum.DOCS_APPROVED) {
          this.notifications.notifyDocsAprobados(recipientId, current.requestId);
        } else if (targetStatus === SuspensionStatusEnum.DOCS_REJECTED) {
          this.notifications.notifyDocsRechazados(
            recipientId,
            current.requestId,
            dto.rejectionReason?.trim() || comment,
          );
        } else if (targetStatus === SuspensionStatusEnum.PAGO_CONFIRMADO) {
          this.notifications.notifyPagoConfirmado(
            recipientId,
            current.requestId,
          );
        } else if (targetStatus === SuspensionStatusEnum.SUMINISTRO_ACTIVO) {
          this.notifications.notifySuministroActivo(
            recipientId,
            current.requestId,
            current.connectionId ?? current.requestNumber,
            suspensionRecordModel?.newStateName ?? 'SUSPENDIDA_VOLUNTARIA',
          );
        }
      }
    } catch (notifyErr) {
      this.logger.warn(
        `⚠️ Error no bloqueante al notificar avance de suspensión: ${(notifyErr as Error).message}`,
      );
    }

    if (suspensionApplied && current.connectionId) {
      this.legacyConnectionSyncPort?.syncConnectionById(
        current.connectionId,
        userId,
      );
    }

    this.logger.log(
      `✅ Trámite Suspensión ${current.requestNumber} avanzó: ${current.status} -> ${targetStatus} (aplicada=${suspensionApplied})`,
    );

    return {
      requestId: current.requestId,
      requestNumber: current.requestNumber,
      connectionId: current.connectionId,
      suspensionType: current.suspensionType,
      previousStatus: current.status,
      newStatus: targetStatus,
      suspensionApplied,
      suspensionRecord: suspensionRecordModel
        ? SuspensionProcessMapper.toHistoryEntryResponse(suspensionRecordModel)
        : null,
    };
  }
}
