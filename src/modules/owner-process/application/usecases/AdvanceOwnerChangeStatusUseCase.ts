import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  ILegacyConnectionSyncPort,
  LEGACY_CONNECTION_SYNC_PORT,
} from '../../../../shared/legacy-sync/domain/ports/legacy-connection-sync.port';
import { RpcException } from '@nestjs/microservices';
import {
  IOwnerProcessRepository,
  OWNER_PROCESS_REPOSITORY,
} from '../../domain/contracts/owner-process.interface.repository';
import { OWNER_CHANGE_REQUEST_TYPE_ID } from '../../domain/constants/owner-process.constants';
import { OwnerChangeStatusEnum } from '../../domain/enums/owner-process.enums';
import { OwnerChangeDomainPolicy } from '../../domain/services/owner-change-domain.policy';
import { AdvanceOwnerChangeStatusRequestDto } from '../dto/request/advance-owner-change-status.request';
import { AdvanceOwnerChangeStatusResponseDto } from '../dto/response/owner-change-request.response';
import { OwnerProcessMapper } from '../mappers/owner-process.mapper';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * Avanza el estado de una solicitud de Cambio de Propietario (Trámite 3) validando la
 * máquina de estados. Cuando alcanza SUMINISTRO_ACTIVO, el trigger de PostgreSQL
 * `trg_tramite_cambio_titular_completado` ejecuta automáticamente
 * `public.fn_cambiar_propietario_acometida(...)` transfiriendo la titularidad y replicando
 * el expediente documental hacia `documents.relacion_acometida`.
 */
@Injectable()
export class AdvanceOwnerChangeStatusUseCase {
  private readonly logger = new Logger(AdvanceOwnerChangeStatusUseCase.name);

  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
    @Optional()
    @Inject(LEGACY_CONNECTION_SYNC_PORT)
    private readonly legacyConnectionSyncPort?: ILegacyConnectionSyncPort,
  ) {}

  async execute(
    dto: AdvanceOwnerChangeStatusRequestDto,
  ): Promise<AdvanceOwnerChangeStatusResponseDto> {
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

    const cutoffCheck = OwnerChangeDomainPolicy.validateCutoffReading(
      dto.cutoffReading,
    );
    if (!cutoffCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: cutoffCheck.reason,
      });
    }

    const current = await this.repository.findOwnerChangeRequestSummary(requestId);
    if (!current) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `No se encontró la solicitud de cambio de titular ${requestId}.`,
      });
    }
    if (current.requestTypeId !== OWNER_CHANGE_REQUEST_TYPE_ID) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `La solicitud ${current.requestNumber} no corresponde al trámite CAMBIO_TITULAR (tipo ${current.requestTypeId}).`,
      });
    }

    const targetStatus = dto.targetStatus
      ?.toString()
      .trim()
      .toUpperCase() as OwnerChangeStatusEnum;

    const transitionCheck = OwnerChangeDomainPolicy.validateStatusTransition(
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
      targetStatus === OwnerChangeStatusEnum.DOCS_REJECTED &&
      !dto.rejectionReason?.trim()
    ) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message:
          'rejectionReason es obligatorio cuando se rechaza documentación (DOCS_REJECTED).',
      });
    }

    await this.repository.advanceOwnerChangeStatus({
      requestId: current.requestId,
      targetStatus,
      userId,
      comment,
      rejectionReason: dto.rejectionReason?.trim() || null,
      cutoffReading: dto.cutoffReading ?? null,
      supportDocument: dto.supportDocument?.trim() || null,
      paymentReference: dto.paymentReference?.trim() || null,
      extraData: dto.extraData,
    });

    const ownershipTransferred =
      targetStatus === OwnerChangeStatusEnum.SUMINISTRO_ACTIVO;

    const newOwnerRecordModel = ownershipTransferred
      ? await this.repository.findActiveOwnerRecordByRequestId(current.requestId)
      : null;

    this.logger.log(
      `✅ Trámite ${current.requestNumber} avanzó: ${current.status} -> ${targetStatus} (traspaso ejecutado: ${ownershipTransferred})`,
    );

    // Notificaciones al cliente (best-effort)
    try {
      const recipientId =
        await this.repository.findNotificationRecipientBySolicitudId(
          current.requestId,
        );
      if (recipientId) {
        if (targetStatus === OwnerChangeStatusEnum.DOCS_APPROVED) {
          this.notifications.notifyDocsAprobados(recipientId, current.requestId);
        } else if (targetStatus === OwnerChangeStatusEnum.DOCS_REJECTED) {
          this.notifications.notifyDocsRechazados(
            recipientId,
            current.requestId,
            dto.rejectionReason?.trim() || comment,
          );
        } else if (targetStatus === OwnerChangeStatusEnum.PAGO_CONFIRMADO) {
          this.notifications.notifyPagoConfirmado(recipientId, current.requestId);
        } else if (targetStatus === OwnerChangeStatusEnum.SUMINISTRO_ACTIVO) {
          this.notifications.notifySuministroActivo(
            recipientId,
            current.requestId,
            current.connectionId ?? current.requestNumber,
            newOwnerRecordModel?.meterNumber ?? 'N/A',
          );
        }
      }
    } catch (notifyErr) {
      this.logger.warn(
        `⚠️ Error no bloqueante al notificar avance de cambio de titular: ${(notifyErr as Error).message}`,
      );
    }

    if (ownershipTransferred && current.connectionId) {
      this.legacyConnectionSyncPort?.syncConnectionById(
        current.connectionId,
        userId,
      );
    }

    return {
      requestId: current.requestId,
      requestNumber: current.requestNumber,
      connectionId: current.connectionId,
      previousStatus: current.status,
      newStatus: targetStatus,
      ownershipTransferred,
      newOwnerRecord: newOwnerRecordModel
        ? OwnerProcessMapper.toHistoryEntryResponse(newOwnerRecordModel)
        : null,
    };
  }
}
