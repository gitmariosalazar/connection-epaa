import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { SUSPENSION_REQUEST_TYPE_ID } from '../../domain/constants/suspension-process.constants';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import {
  SuspensionDocumentStorageStatusEnum,
  SuspensionDocumentValidationDecisionEnum,
  SuspensionStatusEnum,
} from '../../domain/enums/suspension-process.enums';
import { SuspensionDomainPolicy } from '../../domain/services/suspension-domain.policy';
import { ValidateSuspensionDocumentsDto } from '../dto/request/suspension-process.requests';
import { ValidateSuspensionDocumentsResponseDto } from '../dto/response/suspension-process.responses';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * ValidateSuspensionDocumentsUseCase — Validación documental individual (Trámite 7).
 * Transiciona automáticamente a DOCS_APPROVED (si todos aprobados) o DOCS_REJECTED (si hay rechazo).
 */
@Injectable()
export class ValidateSuspensionDocumentsUseCase {
  private readonly logger = new Logger(ValidateSuspensionDocumentsUseCase.name);

  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: ValidateSuspensionDocumentsDto,
  ): Promise<ValidateSuspensionDocumentsResponseDto> {
    const requestId = dto.requestId?.trim();
    const validatorId = dto.validatorId?.trim();

    if (!requestId || !validatorId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId y validatorId son obligatorios.',
      });
    }

    const request =
      await this.repository.findSuspensionRequestSummary(requestId);
    if (!request || request.requestTypeId !== SUSPENSION_REQUEST_TYPE_ID) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `Solicitud de suspensión ${requestId} no encontrada.`,
      });
    }

    const stateCheck =
      SuspensionDomainPolicy.validateRequestAcceptsDocumentValidation(
        request.status,
      );
    if (!stateCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: stateCheck.reason,
      });
    }

    const activeDocuments =
      await this.repository.findDocumentsByRequestId(requestId);
    if (activeDocuments.length === 0) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `La solicitud ${request.requestNumber} no tiene documentos adjuntos para validar.`,
      });
    }

    const decisionsCheck = SuspensionDomainPolicy.validateDocumentDecisions(
      dto.decisions,
      activeDocuments.map((d) => d.documentId),
    );
    if (!decisionsCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: decisionsCheck.reason,
      });
    }

    const normalizedDecisions = dto.decisions.map((item) => ({
      documentId: item.documentId.trim(),
      validationStatus: item.validationStatus
        .trim()
        .toUpperCase() as SuspensionDocumentValidationDecisionEnum,
      observation: item.observation?.trim() || null,
    }));

    const decisionMap = new Map(
      normalizedDecisions.map((d) => [d.documentId, d]),
    );

    const resultingStatuses = activeDocuments.map((doc) => {
      const incoming = decisionMap.get(doc.documentId);
      return incoming ? incoming.validationStatus : doc.status;
    });

    const targetStatus =
      SuspensionDomainPolicy.computeNextStatusAfterValidation(
        resultingStatuses,
      );

    const rejectedItems = normalizedDecisions.filter(
      (d) =>
        d.validationStatus === SuspensionDocumentValidationDecisionEnum.RECHAZADO,
    );
    const rejectionSummary =
      rejectedItems.length > 0
        ? rejectedItems
            .map((r) => {
              const doc = activeDocuments.find(
                (d) => d.documentId === r.documentId,
              );
              const label = doc?.documentTypeName ?? r.documentId;
              return `${label}: ${r.observation}`;
            })
            .join(' | ')
        : null;

    const transitionComment =
      dto.generalComment?.trim() ||
      (targetStatus === SuspensionStatusEnum.DOCS_APPROVED
        ? 'Documentación de suspensión validada y aprobada (cuenta solvente).'
        : targetStatus === SuspensionStatusEnum.DOCS_REJECTED
          ? `Documentación observada: ${rejectionSummary}`
          : null);

    const persisted = await this.repository.validateDocumentsAndTransition({
      requestId: request.requestId,
      validatorId,
      decisions: normalizedDecisions,
      targetRequestStatus: targetStatus,
      transitionComment,
      rejectionSummary,
    });

    const approvedCount = resultingStatuses.filter(
      (s) => s.toUpperCase() === SuspensionDocumentStorageStatusEnum.APROBADO,
    ).length;
    const rejectedCount = resultingStatuses.filter(
      (s) => s.toUpperCase() === SuspensionDocumentStorageStatusEnum.RECHAZADO,
    ).length;
    const pendingCount = activeDocuments.length - approvedCount - rejectedCount;

    if (targetStatus) {
      try {
        const recipientId =
          await this.repository.findNotificationRecipientBySolicitudId(
            request.requestId,
          );
        if (recipientId) {
          if (targetStatus === SuspensionStatusEnum.DOCS_APPROVED) {
            this.notifications.notifyDocsAprobados(
              recipientId,
              request.requestId,
            );
          } else if (targetStatus === SuspensionStatusEnum.DOCS_REJECTED) {
            this.notifications.notifyDocsRechazados(
              recipientId,
              request.requestId,
              rejectionSummary ?? 'Revise las observaciones en sus documentos.',
            );
          }
        }
      } catch (notifyErr) {
        this.logger.warn(
          `⚠️ Error no bloqueante al notificar validación de suspensión: ${(notifyErr as Error).message}`,
        );
      }
    }

    this.logger.log(
      `🔎 Validación Trámite 7 (${request.requestNumber}): aprobados=${approvedCount}, rechazados=${rejectedCount}, pendientes=${pendingCount}, nuevoEstado=${targetStatus ?? request.status}`,
    );

    return {
      success: true,
      requestId: request.requestId,
      requestNumber: request.requestNumber,
      previousStatus: request.status,
      newStatus: targetStatus ?? request.status,
      statusTransitioned: targetStatus !== null,
      approvedCount,
      rejectedCount,
      pendingCount,
      validatedDocuments: persisted.map((item) => ({
        documentId: item.documentId,
        status: item.status,
        rejectionReason: item.rejectionReason,
        validatedBy: item.validatedBy,
        validatedAt: item.validatedAt.toISOString(),
      })),
    };
  }
}
