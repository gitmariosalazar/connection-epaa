import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  OWNER_CHANGE_DOCUMENT_CODES,
  OWNER_CHANGE_REQUEST_TYPE_ID,
} from '../../domain/constants/owner-process.constants';
import {
  IOwnerProcessRepository,
  OWNER_PROCESS_REPOSITORY,
} from '../../domain/contracts/owner-process.interface.repository';
import {
  OwnerDocumentStorageStatusEnum,
  OwnerDocumentValidationDecisionEnum,
} from '../../domain/enums/owner-process.enums';
import { OwnerChangeDomainPolicy } from '../../domain/services/owner-change-domain.policy';
import { ValidateOwnerPaymentReceiptDto } from '../dto/request/validate-owner-payment-receipt.request';
import { ValidateOwnerPaymentReceiptResponseDto } from '../dto/response/owner-payment-receipt.response';
import { OwnerProcessMapper } from '../mappers/owner-process.mapper';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * ValidateOwnerPaymentReceiptUseCase — Validación o rechazo del Comprobante de Pago por empleado.
 *
 * SRP:
 * - Si el empleado APRUEBA el comprobante: marca el documento COMPROBANTE_PAGO como APROBADO,
 *   registra auditoría y referencia de pago, transiciona automáticamente PAGO_PENDIENTE → PAGO_CONFIRMADO
 *   y notifica al cliente.
 * - Si el empleado RECHAZA el comprobante: exige motivo obligatorio, marca el documento como RECHAZADO,
 *   mantiene la solicitud en PAGO_PENDIENTE con trazabilidad en historial y notifica al cliente para
 *   que suba un nuevo comprobante corregido.
 */
@Injectable()
export class ValidateOwnerPaymentReceiptUseCase {
  private readonly logger = new Logger(ValidateOwnerPaymentReceiptUseCase.name);

  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: ValidateOwnerPaymentReceiptDto,
  ): Promise<ValidateOwnerPaymentReceiptResponseDto> {
    const requestId = dto.requestId?.trim();
    const validatorId = dto.validatorId?.trim();

    if (!requestId || !validatorId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId y validatorId son obligatorios.',
      });
    }

    // 1. Validar decisión y motivo obligatorio en caso de rechazo
    const decisionCheck =
      OwnerChangeDomainPolicy.validatePaymentReceiptDecision(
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
      .toUpperCase() as OwnerDocumentValidationDecisionEnum;

    // 2. Verificar existencia y tipo de trámite (Trámite 3 = CAMBIO_TITULAR)
    const request =
      await this.repository.findOwnerChangeRequestSummary(requestId);
    if (!request || request.requestTypeId !== OWNER_CHANGE_REQUEST_TYPE_ID) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `Solicitud de cambio de propietario ${requestId} no encontrada.`,
      });
    }

    // 3. Validar estado PAGO_PENDIENTE
    const stateCheck =
      OwnerChangeDomainPolicy.validateRequestAcceptsPaymentReceiptValidation(
        request.status,
      );
    if (!stateCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: stateCheck.reason,
      });
    }

    // 4. Resolver el comprobante de pago activo del expediente
    const activeDocuments =
      await this.repository.findDocumentsByRequestId(requestId);
    const receiptDocs = activeDocuments.filter(
      (doc) =>
        doc.documentTypeCode.toUpperCase() ===
        OWNER_CHANGE_DOCUMENT_CODES.COMPROBANTE_PAGO,
    );

    if (receiptDocs.length === 0) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `La solicitud ${request.requestNumber} no tiene ningún comprobante de pago adjunto para validar.`,
      });
    }

    const requestedDocId = dto.documentId?.trim();
    const targetReceipt = requestedDocId
      ? receiptDocs.find((doc) => doc.documentId === requestedDocId)
      : receiptDocs[receiptDocs.length - 1];

    if (!targetReceipt) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `El comprobante de pago ${requestedDocId} no pertenece a la solicitud ${request.requestNumber}.`,
      });
    }

    if (targetReceipt.status === OwnerDocumentStorageStatusEnum.APROBADO) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: `El comprobante de pago ${targetReceipt.originalName} ya fue aprobado previamente.`,
      });
    }

    // 5. Ejecutar validación atómica en BD (y transición a PAGO_CONFIRMADO si fue APROBADO)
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

    // 6. Notificar al ciudadano (fire-and-forget)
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
            `Comprobante de pago rechazado: ${persisted.rejectionReason ?? 'Por favor cargue un nuevo comprobante legible.'}`,
          );
        }
      }
    } catch (notifyErr) {
      this.logger.warn(
        `⚠️ Error no bloqueante al notificar validación de comprobante: ${(notifyErr as Error).message}`,
      );
    }

    this.logger.log(
      `✅ Validación de comprobante (${request.requestNumber}): decision=${decision} | status=${persisted.previousStatus} -> ${persisted.newStatus}`,
    );

    return {
      success: true,
      requestId: request.requestId,
      requestNumber: request.requestNumber,
      previousStatus: persisted.previousStatus,
      newStatus: persisted.newStatus,
      paymentConfirmed: persisted.paymentConfirmed,
      decision:
        decision === OwnerDocumentValidationDecisionEnum.APROBADO
          ? 'APROBADO'
          : 'RECHAZADO',
      paymentReference: persisted.paymentReference,
      rejectionReason: persisted.rejectionReason,
      receiptDocument: OwnerProcessMapper.toDocumentResponse(
        persisted.receiptDocument,
      ),
      documents: persisted.activeDocuments.map((doc) =>
        OwnerProcessMapper.toDocumentResponse(doc),
      ),
    };
  }
}
