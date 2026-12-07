import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { OWNER_CHANGE_REQUEST_TYPE_ID } from '../../domain/constants/owner-process.constants';
import {
  IOwnerProcessRepository,
  OWNER_PROCESS_REPOSITORY,
  OwnerDocumentValidationDecisionPersistenceItem,
} from '../../domain/contracts/owner-process.interface.repository';
import {
  OwnerChangeStatusEnum,
  OwnerDocumentStorageStatusEnum,
  OwnerDocumentValidationDecisionEnum,
} from '../../domain/enums/owner-process.enums';
import { OwnerChangeDomainPolicy } from '../../domain/services/owner-change-domain.policy';
import { ValidateOwnerChangeDocumentsDto } from '../dto/request/validate-owner-change-documents.request';
import { ValidateOwnerChangeDocumentsResponseDto } from '../dto/response/validate-owner-change-documents.response';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * ValidateOwnerChangeDocumentsUseCase — Validación documental del Trámite 3 (CAMBIO_TITULAR).
 *
 * SRP: Valida decisiones individuales sobre `documents.documento`, evalúa el estado global
 * del expediente sin aprobar prematuramente, transiciona vía `tramites.fn_cambiar_estado_solicitud`
 * y notifica al cliente (DIP vía INotificationPort).
 */
@Injectable()
export class ValidateOwnerChangeDocumentsUseCase {
  private readonly logger = new Logger(
    ValidateOwnerChangeDocumentsUseCase.name,
  );

  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
    @Inject('INotificationPort')
    private readonly notification: INotificationPort,
  ) {}

  async execute(
    dto: ValidateOwnerChangeDocumentsDto,
  ): Promise<ValidateOwnerChangeDocumentsResponseDto> {
    const requestId = dto.requestId?.trim();
    const validatorId = dto.validatorId?.trim();

    if (!requestId || !validatorId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId y validatorId son obligatorios.',
      });
    }

    // 1. Reglas de dominio sobre las decisiones recibidas
    const decisionsCheck = OwnerChangeDomainPolicy.validateDocumentDecisions(
      dto.decisions,
    );
    if (!decisionsCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: decisionsCheck.reason,
      });
    }

    // 2. Verificar existencia y tipo de trámite (Trámite 3 = CAMBIO_TITULAR)
    const request =
      await this.repository.findOwnerChangeRequestSummary(requestId);
    if (!request || request.requestTypeId !== OWNER_CHANGE_REQUEST_TYPE_ID) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `Solicitud de cambio de propietario ${requestId} no encontrada.`,
      });
    }

    // 3. Validar que el estado actual de la solicitud permita validación documental
    const stateCheck =
      OwnerChangeDomainPolicy.validateRequestAcceptsDocumentValidation(
        request.status,
      );
    if (!stateCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: stateCheck.reason,
      });
    }

    // 4. Cargar documentos activos del expediente y verificar pertenencia (evita IDOR)
    const activeDocuments =
      await this.repository.findDocumentsByRequestId(requestId);
    if (activeDocuments.length === 0) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `La solicitud ${request.requestNumber} no posee documentos adjuntos activos para validar.`,
      });
    }

    const docMap = new Map(activeDocuments.map((d) => [d.documentId, d]));
    for (const decision of dto.decisions) {
      const normalizedDocId = decision.documentId.trim();
      if (!docMap.has(normalizedDocId)) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: `El documento ${normalizedDocId} no pertenece al expediente de la solicitud ${request.requestNumber}.`,
        });
      }
    }

    // 5. Filtrar decisiones accionables (PENDIENTE no altera estado)
    const actionableDecisions: OwnerDocumentValidationDecisionPersistenceItem[] =
      dto.decisions
        .filter(
          (d) =>
            d.validationStatus !==
            OwnerDocumentValidationDecisionEnum.PENDIENTE,
        )
        .map((d) => ({
          documentId: d.documentId.trim(),
          validationStatus:
            d.validationStatus as OwnerDocumentValidationDecisionEnum,
          observation: d.observation?.trim() || null,
        }));

    if (actionableDecisions.length === 0) {
      const counts = this.countStatuses(
        activeDocuments.map((doc) => doc.status),
      );
      return {
        success: true,
        requestId: request.requestId,
        requestNumber: request.requestNumber,
        previousStatus: request.status,
        newStatus: request.status,
        statusChanged: false,
        approvedCount: counts.approved,
        rejectedCount: counts.rejected,
        pendingCount: counts.pending,
        validatedDocuments: [],
      };
    }

    // 6. Calcular el estado resultante sobre TODOS los documentos activos del expediente
    const projectedStatuses = new Map<string, string>(
      activeDocuments.map((doc) => [doc.documentId, doc.status]),
    );
    for (const decision of actionableDecisions) {
      projectedStatuses.set(decision.documentId, decision.validationStatus);
    }

    const finalStatuses = Array.from(projectedStatuses.values());
    const targetRequestStatus =
      OwnerChangeDomainPolicy.resolvePostValidationRequestStatus(finalStatuses);

    const rejectedObservations = actionableDecisions
      .filter(
        (d) =>
          d.validationStatus === OwnerDocumentValidationDecisionEnum.RECHAZADO,
      )
      .map((d) => {
        const doc = docMap.get(d.documentId);
        const label = doc ? doc.documentTypeName : d.documentId;
        return `${label}: ${d.observation ?? 'Documento observado'}`;
      });

    const rejectionSummary =
      targetRequestStatus === OwnerChangeStatusEnum.DOCS_REJECTED
        ? dto.generalComment?.trim() ||
          rejectedObservations.join(' | ') ||
          'Uno o más documentos presentan observaciones.'
        : null;

    let transitionComment: string | null = null;
    if (targetRequestStatus === OwnerChangeStatusEnum.DOCS_APPROVED) {
      transitionComment =
        dto.generalComment?.trim() ||
        'Documentación de cambio de titular revisada y aprobada por el analista.';
    } else if (targetRequestStatus === OwnerChangeStatusEnum.DOCS_REJECTED) {
      transitionComment = rejectionSummary;
    }

    // Validar transición en política de dominio si hay cambio de estado
    const effectiveTargetStatus =
      targetRequestStatus && targetRequestStatus !== request.status
        ? targetRequestStatus
        : null;

    if (effectiveTargetStatus) {
      const transitionCheck = OwnerChangeDomainPolicy.validateStatusTransition(
        request.status,
        effectiveTargetStatus,
      );
      if (!transitionCheck.isValid) {
        throw new RpcException({
          statusCode: statusCode.CONFLICT,
          message: transitionCheck.reason,
        });
      }
    }

    // 7. Persistir atómicamente en PostgreSQL (documents.documento + tramites.solicitud)
    const validatedDocs = await this.repository.validateDocumentsAndTransition({
      requestId: request.requestId,
      validatorId,
      decisions: actionableDecisions,
      targetRequestStatus: effectiveTargetStatus,
      transitionComment,
      rejectionSummary,
    });

    const finalStatus = effectiveTargetStatus ?? request.status;
    const counts = this.countStatuses(finalStatuses);

    // 8. Notificar al cliente de forma asíncrona (fire-and-forget)
    if (effectiveTargetStatus) {
      const recipientId =
        await this.repository.findNotificationRecipientBySolicitudId(
          request.requestId,
        );
      if (recipientId) {
        if (effectiveTargetStatus === OwnerChangeStatusEnum.DOCS_REJECTED) {
          this.notification.notifyDocsRechazados(
            recipientId,
            request.requestId,
            rejectionSummary ??
              'Uno o más documentos presentan observaciones. Por favor corrija y vuelva a subirlos.',
          );
        } else if (
          effectiveTargetStatus === OwnerChangeStatusEnum.DOCS_APPROVED
        ) {
          this.notification.notifyDocsAprobados(recipientId, request.requestId);
        }
      }
    }

    this.logger.log(
      `✅ Validación documental Trámite 3 (${request.requestNumber}): ${request.status} -> ${finalStatus} | aprobados=${counts.approved}, rechazados=${counts.rejected}, pendientes=${counts.pending}`,
    );

    return {
      success: true,
      requestId: request.requestId,
      requestNumber: request.requestNumber,
      previousStatus: request.status,
      newStatus: finalStatus,
      statusChanged: effectiveTargetStatus !== null,
      approvedCount: counts.approved,
      rejectedCount: counts.rejected,
      pendingCount: counts.pending,
      validatedDocuments: validatedDocs.map((item) => ({
        documentId: item.documentId,
        status: item.status,
        rejectionReason: item.rejectionReason,
        validatedBy: item.validatedBy,
        validatedAt: item.validatedAt.toISOString(),
      })),
    };
  }

  private countStatuses(statuses: readonly string[]): {
    approved: number;
    rejected: number;
    pending: number;
  } {
    let approved = 0;
    let rejected = 0;
    let pending = 0;
    for (const status of statuses) {
      if (status === OwnerDocumentStorageStatusEnum.APROBADO) {
        approved += 1;
      } else if (status === OwnerDocumentStorageStatusEnum.RECHAZADO) {
        rejected += 1;
      } else {
        pending += 1;
      }
    }
    return { approved, rejected, pending };
  }
}
