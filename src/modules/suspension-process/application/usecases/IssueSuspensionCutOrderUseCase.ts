import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  SUSPENSION_DEFAULT_WORK_ORDER_PRIORITY_ID,
  SUSPENSION_REQUEST_TYPE_ID,
} from '../../domain/constants/suspension-process.constants';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import { SuspensionDomainPolicy } from '../../domain/services/suspension-domain.policy';
import { IssueSuspensionCutOrderDto } from '../dto/request/suspension-process.requests';
import { IssueSuspensionCutOrderResponseDto } from '../dto/response/suspension-process.responses';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * IssueSuspensionCutOrderUseCase (SRP)
 * Emite una Orden de Trabajo real en `work_orders.orden_trabajo` (Corte de Servicio para
 * suspensión TEMPORAL o Retiro de Medidor para suspensión DEFINITIVA), la vincula en
 * `tramites.solicitud_orden_trabajo` y transiciona el trámite a `OT_INSTALACION_EMITIDA`.
 */
@Injectable()
export class IssueSuspensionCutOrderUseCase {
  private readonly logger = new Logger(IssueSuspensionCutOrderUseCase.name);

  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: IssueSuspensionCutOrderDto,
  ): Promise<IssueSuspensionCutOrderResponseDto> {
    const requestId = dto.requestId?.trim();
    const creatorId = dto.creatorId?.trim();
    const technicianId = dto.technicianId?.trim() || null;
    const scheduledDate = dto.scheduledDate?.trim() || null;
    const priorityId =
      dto.priorityId ?? SUSPENSION_DEFAULT_WORK_ORDER_PRIORITY_ID;

    if (!requestId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId es obligatorio para emitir la Orden de Corte.',
      });
    }
    if (!creatorId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'creatorId (usuario autenticado) es obligatorio.',
      });
    }
    if (technicianId && !UUID_REGEX.test(technicianId)) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `El identificador del técnico asignado no es un UUID válido: ${technicianId}`,
      });
    }

    const priorityCheck =
      SuspensionDomainPolicy.validateWorkOrderPriority(priorityId);
    if (!priorityCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: priorityCheck.reason,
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

    const issuanceCheck =
      SuspensionDomainPolicy.validateRequestAcceptsCutOrderIssuance(
        current.status,
        current.additionalData,
      );
    if (!issuanceCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: issuanceCheck.reason,
      });
    }

    const workTypeId = SuspensionDomainPolicy.resolveWorkOrderTypeId(
      current.suspensionType,
    );
    const workTypeName = SuspensionDomainPolicy.resolveWorkOrderTypeLabel(
      current.suspensionType,
    );

    const customDescription = dto.description?.trim();
    const defaultDescription = `Orden de ${workTypeName} por Suspensión ${current.suspensionType} · Solicitud ${current.requestNumber} · Acometida ${current.connectionId ?? current.cadastralKey ?? 'N/D'}`;
    const finalDescription = customDescription
      ? `${defaultDescription} · Instrucciones: ${customDescription}`
      : defaultDescription;

    const result = await this.repository.issueCutWorkOrder({
      requestId: current.requestId,
      technicianId,
      workTypeId,
      workTypeName,
      priorityId,
      scheduledDate,
      description: finalDescription,
      creatorId,
    });

    // Notificación best-effort al técnico asignado (igual que IssueInstallationOrderUseCase)
    if (result.technicianId) {
      try {
        this.notifications.notifyOTInstalacionEmitida(
          result.technicianId,
          current.requestId,
          result.workOrderCode,
        );
      } catch (notifyErr) {
        this.logger.warn(
          `⚠️ Error no bloqueante al notificar OT de corte al técnico ${result.technicianId}: ${(notifyErr as Error).message}`,
        );
      }
    }

    this.logger.log(
      `✅ OT de ${workTypeName} emitida (${result.workOrderCode}) para solicitud ${current.requestNumber} (${result.previousStatus} -> ${result.newStatus})`,
    );

    return {
      success: true,
      requestId: result.requestId,
      requestNumber: result.requestNumber,
      suspensionType: current.suspensionType,
      workOrderId: result.workOrderId,
      workOrderCode: result.workOrderCode,
      workOrderStatus: result.workOrderStatus,
      workTypeId: result.workTypeId,
      workTypeName: result.workTypeName,
      priorityId: result.priorityId,
      technicianId: result.technicianId,
      scheduledDate: result.scheduledDate,
      previousStatus: result.previousStatus,
      newStatus: result.newStatus,
    };
  }
}
