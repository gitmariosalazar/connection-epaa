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
import { OwnerDocumentStorageStatusEnum } from '../../domain/enums/owner-process.enums';
import { OwnerChangeDomainPolicy } from '../../domain/services/owner-change-domain.policy';
import { UploadOwnerPaymentReceiptDto } from '../dto/request/upload-owner-payment-receipt.request';
import { UploadOwnerPaymentReceiptResponseDto } from '../dto/response/owner-payment-receipt.response';
import { OwnerProcessMapper } from '../mappers/owner-process.mapper';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * UploadOwnerPaymentReceiptUseCase — Adjunta o reemplaza el Comprobante de Pago
 * (COMPROBANTE_PAGO) cuando la solicitud de Cambio de Propietario está en PAGO_PENDIENTE.
 *
 * SRP: Permite tanto al ciudadano (titular saliente o nuevo titular) como al empleado
 * de ventanilla cargar el comprobante de depósito/pago o subir uno corregido tras rechazo,
 * conservando trazabilidad inmutable de versiones previas.
 */
@Injectable()
export class UploadOwnerPaymentReceiptUseCase {
  private readonly logger = new Logger(UploadOwnerPaymentReceiptUseCase.name);

  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: UploadOwnerPaymentReceiptDto,
  ): Promise<UploadOwnerPaymentReceiptResponseDto> {
    const requestId = dto.requestId?.trim();
    const userId = dto.userId?.trim();
    const documentId = dto.documentId?.trim();

    if (!requestId || !userId || !documentId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId, userId y documentId son obligatorios.',
      });
    }

    // 1. Verificar existencia y tipo de trámite (Trámite 3 = CAMBIO_TITULAR)
    const request =
      await this.repository.findOwnerChangeRequestSummary(requestId);
    if (!request || request.requestTypeId !== OWNER_CHANGE_REQUEST_TYPE_ID) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `Solicitud de cambio de propietario ${requestId} no encontrada.`,
      });
    }

    // 2. Blindaje de seguridad para portal ciudadano (cliente debe ser parte de la solicitud)
    const accessCheck =
      OwnerChangeDomainPolicy.validateRequesterParticipatesInRequest(
        request.newClientId,
        request.previousClientId,
        dto.requesterClientId,
      );
    if (!accessCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.FORBIDDEN,
        message: accessCheck.reason,
      });
    }

    // 3. Validar estado PAGO_PENDIENTE
    const stateCheck =
      OwnerChangeDomainPolicy.validateRequestAcceptsPaymentReceiptUpload(
        request.status,
      );
    if (!stateCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: stateCheck.reason,
      });
    }

    // 4. Verificar si ya existe un comprobante previo (bloquear si ya está APROBADO; reemplazar si CARGADO/RECHAZADO)
    const activeDocuments =
      await this.repository.findDocumentsByRequestId(requestId);
    const existingReceipts = activeDocuments.filter(
      (doc) =>
        doc.documentTypeCode.toUpperCase() ===
        OWNER_CHANGE_DOCUMENT_CODES.COMPROBANTE_PAGO,
    );
    const alreadyApproved = existingReceipts.find(
      (doc) => doc.status === OwnerDocumentStorageStatusEnum.APROBADO,
    );
    if (alreadyApproved) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: `El comprobante de pago (${alreadyApproved.originalName}) ya fue aprobado para la solicitud ${request.requestNumber}.`,
      });
    }

    const previousReceiptDocumentIds = existingReceipts
      .filter((doc) => doc.documentId !== documentId)
      .map((doc) => doc.documentId);

    // 5. Persistencia atómica: expirar comprobante previo (si había), vincular el nuevo y registrar trazabilidad
    const persisted = await this.repository.attachPaymentReceipt({
      requestId: request.requestId,
      userId,
      newDocumentId: documentId,
      previousReceiptDocumentIds,
      paymentReference: dto.paymentReference?.trim() || null,
      observation: dto.observation?.trim() || null,
    });

    // 6. Notificar al analista asignado (fire-and-forget)
    if (request.analystId) {
      try {
        this.notifications.notifyAnalystNewSolicitud(
          request.analystId,
          request.requestId,
          persisted.activeDocuments.length,
          {
            numeroSolicitud: request.requestNumber,
            tipoAcometida: 'CAMBIO_TITULAR',
            tipoPersona: request.personType,
            direccion: request.address,
            claveCatastral: request.cadastralKey ?? request.connectionId ?? '',
          },
        );
      } catch (notifyErr) {
        this.logger.warn(
          `⚠️ Error no bloqueante al notificar comprobante al analista: ${(notifyErr as Error).message}`,
        );
      }
    }

    this.logger.log(
      `💳 Comprobante de pago adjuntado en ${request.requestNumber}: doc=${documentId} | ref=${persisted.paymentReference ?? 'N/A'} | reemplazo=${persisted.replacedPreviousReceipt}`,
    );

    return {
      success: true,
      requestId: request.requestId,
      requestNumber: request.requestNumber,
      status: persisted.status,
      paymentReference: persisted.paymentReference,
      replacedPreviousReceipt: persisted.replacedPreviousReceipt,
      receiptDocument: OwnerProcessMapper.toDocumentResponse(
        persisted.receiptDocument,
      ),
      documents: persisted.activeDocuments.map((doc) =>
        OwnerProcessMapper.toDocumentResponse(doc),
      ),
    };
  }
}
