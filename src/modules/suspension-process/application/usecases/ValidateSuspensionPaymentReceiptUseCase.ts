import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  SUSPENSION_DOCUMENT_CODES,
  SUSPENSION_REQUEST_TYPE_ID,
} from '../../domain/constants/suspension-process.constants';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import {
  SuspensionDocumentStorageStatusEnum,
  SuspensionDocumentValidationDecisionEnum,
} from '../../domain/enums/suspension-process.enums';
import { SuspensionDomainPolicy } from '../../domain/services/suspension-domain.policy';
import { ValidateSuspensionPaymentReceiptDto } from '../dto/request/suspension-process.requests';
import { ValidateSuspensionPaymentReceiptResponseDto } from '../dto/response/suspension-process.responses';
import { SuspensionProcessMapper } from '../mappers/suspension-process.mapper';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * ValidateSuspensionPaymentReceiptUseCase — Aprueba (PAGO_PENDIENTE -> PAGO_CONFIRMADO)
 * o rechaza (mantiene PAGO_PENDIENTE + motivo obligatorio) el comprobante de tasa ($25.00).
 */
@Injectable()
export class ValidateSuspensionPaymentReceiptUseCase {
  private readonly logger = new Logger(
    ValidateSuspensionPaymentReceiptUseCase.name,
  );

  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: ValidateSuspensionPaymentReceiptDto,
  ): Promise<ValidateSuspensionPaymentReceiptResponseDto> {
    const requestId = dto.requestId?.trim();
    const validatorId = dto.validatorId?.trim();

    if (!requestId || !validatorId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId y validatorId son obligatorios.',
      });
    }

    const decisionCheck = SuspensionDomainPolicy.validatePaymentReceiptDecision(
      dto.decision,
      dto.observation,
    );
    if (!decisionCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: decisionCheck.reason,
      });
    }

    const decision = dto.decision
      .toString()
      .trim()
      .toUpperCase() as SuspensionDocumentValidationDecisionEnum;

    const request =
      await this.repository.findSuspensionRequestSummary(requestId);
    if (!request || request.requestTypeId !== SUSPENSION_REQUEST_TYPE_ID) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `Solicitud de suspensión ${requestId} no encontrada.`,
      });
    }

    const stateCheck =
      SuspensionDomainPolicy.validateRequestAcceptsPaymentReceiptValidation(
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
    const receiptCodes = new Set<string>([
      SUSPENSION_DOCUMENT_CODES.COMPROBANTE_TASA_SUSPENSION,
      SUSPENSION_DOCUMENT_CODES.COMPROBANTE_PAGO,
    ]);
    const trackedReceiptId =
      SuspensionDomainPolicy.resolvePaymentOrderReceiptDocumentId(
        request.additionalData,
      );
    const receiptDocs = activeDocuments.filter((doc) =>
      receiptCodes.has(doc.documentTypeCode.toUpperCase()),
    );

    const requestedDocId = dto.documentId?.trim();
    const targetReceipt = requestedDocId
      ? receiptDocs.find((doc) => doc.documentId === requestedDocId)
      : trackedReceiptId
        ? receiptDocs.find((doc) => doc.documentId === trackedReceiptId)
        : receiptDocs
            .filter(
              (doc) =>
                doc.status !== SuspensionDocumentStorageStatusEnum.APROBADO,
            )
            .slice(-1)[0];

    if (!targetReceipt) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: requestedDocId
          ? `El comprobante ${requestedDocId} no pertenece a la solicitud ${request.requestNumber}.`
          : `Aún no se ha cargado un comprobante de pago para la orden de pago emitida en ${request.requestNumber}.`,
      });
    }

    if (targetReceipt.status === SuspensionDocumentStorageStatusEnum.APROBADO) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: `El comprobante ${targetReceipt.originalName} ya fue aprobado previamente.`,
      });
    }

    const persisted = await this.repository.validatePaymentReceiptAndTransition(
      {
        requestId: request.requestId,
        validatorId,
        documentId: targetReceipt.documentId,
        decision,
        paymentReference: dto.paymentReference?.trim() || null,
        observation: dto.observation?.trim() || null,
      },
    );

    try {
      const recipientId =
        await this.repository.findNotificationRecipientBySolicitudId(
          request.requestId,
        );
      if (recipientId) {
        if (persisted.paymentConfirmed) {
          this.notifications.notifyPagoConfirmado(
            recipientId,
            request.requestId,
          );
        } else {
          this.notifications.notifyDocsRechazados(
            recipientId,
            request.requestId,
            `Comprobante de tasa de suspensión rechazado: ${persisted.rejectionReason ?? 'Favor subir un nuevo comprobante legible.'}`,
          );
        }
      }
    } catch (notifyErr) {
      this.logger.warn(
        `⚠️ Error no bloqueante al notificar validación de comprobante de suspensión: ${(notifyErr as Error).message}`,
      );
    }

    return {
      success: true,
      requestId: request.requestId,
      requestNumber: request.requestNumber,
      previousStatus: persisted.previousStatus,
      newStatus: persisted.newStatus,
      paymentConfirmed: persisted.paymentConfirmed,
      decision:
        decision === SuspensionDocumentValidationDecisionEnum.APROBADO
          ? 'APROBADO'
          : 'RECHAZADO',
      paymentReference: persisted.paymentReference,
      rejectionReason: persisted.rejectionReason,
      receiptDocument: SuspensionProcessMapper.toDocumentResponse(
        persisted.receiptDocument,
      ),
      documents: persisted.activeDocuments.map((doc) =>
        SuspensionProcessMapper.toDocumentResponse(doc),
      ),
    };
  }
}
