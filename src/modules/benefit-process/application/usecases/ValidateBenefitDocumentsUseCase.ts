import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  BENEFIT_PROCESS_REPOSITORY,
  IBenefitProcessRepository,
} from '../../domain/contracts/benefit-process.interface.repository';
import {
  BenefitDocumentValidationDecisionEnum,
  BenefitStatusEnum,
} from '../../domain/enums/benefit-process.enums';
import { BenefitDomainPolicy } from '../../domain/services/benefit-domain.policy';
import { ValidateBenefitDocumentsDto } from '../dto/request/benefit-process.requests';
import { ValidateBenefitDocumentsResponseDto } from '../dto/response/benefit-process.responses';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * ValidateBenefitDocumentsUseCase (SRP)
 * Permite a un empleado aprobar o rechazar cada documento del expediente de beneficio.
 * Si todos quedan APROBADO -> DOCS_APPROVED. Si al menos uno queda RECHAZADO -> DOCS_REJECTED.
 */
@Injectable()
export class ValidateBenefitDocumentsUseCase {
  private readonly logger = new Logger(ValidateBenefitDocumentsUseCase.name);

  constructor(
    @Inject(BENEFIT_PROCESS_REPOSITORY)
    private readonly repository: IBenefitProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: ValidateBenefitDocumentsDto,
  ): Promise<ValidateBenefitDocumentsResponseDto> {
    const requestId = dto.requestId?.trim();
    const validatorId = dto.validatorId?.trim();

    if (!requestId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId es obligatorio.',
      });
    }
    if (!validatorId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'validatorId es obligatorio.',
      });
    }

    const request =
      await this.repository.findBenefitRequestSummary(requestId);
    if (
      !request ||
      !BenefitDomainPolicy.isBenefitRequestTypeId(request.requestTypeId)
    ) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `No se encontró la solicitud de beneficio ${requestId}.`,
      });
    }

    const statusCheck =
      BenefitDomainPolicy.validateRequestAcceptsDocumentValidation(
        request.status,
      );
    if (!statusCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: statusCheck.reason,
      });
    }

    const activeDocs = await this.repository.findDocumentsByRequestId(requestId);
    const activeDocIds = activeDocs.map((doc) => doc.documentId);

    const decisionsCheck = BenefitDomainPolicy.validateDocumentDecisions(
      dto.decisions,
      activeDocIds,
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
        .toUpperCase() as BenefitDocumentValidationDecisionEnum,
      observation: item.observation?.trim() || null,
    }));

    const decisionByDocId = new Map(
      normalizedDecisions.map((d) => [d.documentId, d]),
    );
    const resultingStatuses = activeDocs.map((doc) => {
      const dec = decisionByDocId.get(doc.documentId);
      return dec ? dec.validationStatus : doc.status;
    });

    const targetStatus =
      BenefitDomainPolicy.computeNextStatusAfterValidation(resultingStatuses);

    const rejectedObservations = normalizedDecisions
      .filter(
        (d) =>
          d.validationStatus ===
          BenefitDocumentValidationDecisionEnum.RECHAZADO,
      )
      .map((d) => d.observation)
      .filter((obs): obs is string => Boolean(obs));

    const rejectionSummary =
      targetStatus === BenefitStatusEnum.DOCS_REJECTED
        ? dto.generalComment?.trim() ||
          rejectedObservations.join(' | ') ||
          'Uno o más documentos del expediente de beneficio fueron observados.'
        : null;

    const transitionComment = targetStatus
      ? dto.generalComment?.trim() ||
        (targetStatus === BenefitStatusEnum.DOCS_APPROVED
          ? 'Expediente de beneficio social verificado y aprobado.'
          : `Expediente observado: ${rejectionSummary}`)
      : null;

    const validated = await this.repository.validateDocumentsAndTransition({
      requestId,
      validatorId,
      decisions: normalizedDecisions,
      targetRequestStatus: targetStatus,
      transitionComment,
      rejectionSummary,
    });

    const approvedCount = resultingStatuses.filter(
      (s) => s.toUpperCase() === 'APROBADO',
    ).length;
    const rejectedCount = resultingStatuses.filter(
      (s) => s.toUpperCase() === 'RECHAZADO',
    ).length;
    const pendingCount = resultingStatuses.length - approvedCount - rejectedCount;

    if (targetStatus) {
      try {
        const recipientId =
          await this.repository.findNotificationRecipientBySolicitudId(
            requestId,
          );
        if (recipientId) {
          if (targetStatus === BenefitStatusEnum.DOCS_APPROVED) {
            this.notifications.notifyDocsAprobados(recipientId, requestId);
          } else if (targetStatus === BenefitStatusEnum.DOCS_REJECTED) {
            this.notifications.notifyDocsRechazados(
              recipientId,
              requestId,
              rejectionSummary ?? 'Documentos observados',
            );
          }
        }
      } catch (notifyErr) {
        this.logger.warn(
          `⚠️ Error no bloqueante al notificar validación documental de beneficio: ${(notifyErr as Error).message}`,
        );
      }
    }

    return {
      success: true,
      requestId: request.requestId,
      requestNumber: request.requestNumber,
      previousStatus: request.status,
      newStatus: targetStatus ?? request.status,
      statusTransitioned: Boolean(targetStatus),
      approvedCount,
      rejectedCount,
      pendingCount,
      validatedDocuments: validated.map((item) => ({
        documentId: item.documentId,
        status: item.status,
        rejectionReason: item.rejectionReason,
        validatedBy: item.validatedBy,
        validatedAt: item.validatedAt.toISOString(),
      })),
    };
  }
}
