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
import { SuspensionDocumentStorageStatusEnum } from '../../domain/enums/suspension-process.enums';
import { SuspensionDomainPolicy } from '../../domain/services/suspension-domain.policy';
import { UploadSuspensionPaymentReceiptDto } from '../dto/request/suspension-process.requests';
import { UploadSuspensionPaymentReceiptResponseDto } from '../dto/response/suspension-process.responses';
import { SuspensionProcessMapper } from '../mappers/suspension-process.mapper';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * UploadSuspensionPaymentReceiptUseCase — Adjunta o reemplaza el Comprobante de Pago
 * de la Tasa Administrativa de Suspensión ($25.00, COMPROBANTE_TASA_SUSPENSION)
 * cuando la solicitud está en PAGO_PENDIENTE. Usable por cliente y empleado.
 */
@Injectable()
export class UploadSuspensionPaymentReceiptUseCase {
  private readonly logger = new Logger(
    UploadSuspensionPaymentReceiptUseCase.name,
  );

  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: UploadSuspensionPaymentReceiptDto,
  ): Promise<UploadSuspensionPaymentReceiptResponseDto> {
    const requestId = dto.requestId?.trim();
    const userId = dto.userId?.trim();
    const documentId = dto.documentId?.trim();

    if (!requestId || !userId || !documentId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId, userId y documentId son obligatorios.',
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

    const accessCheck =
      SuspensionDomainPolicy.validateRequesterParticipatesInRequest(
        request.clientId,
        dto.requesterClientId,
      );
    if (!accessCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.FORBIDDEN,
        message: accessCheck.reason,
      });
    }

    const stateCheck =
      SuspensionDomainPolicy.validateRequestAcceptsPaymentReceiptUpload(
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

    // Solo el comprobante vinculado a la orden de pago actual (`comprobante_pago_documento_id`)
    // cuenta como comprobante de esta fase (evita confundir archivos de la etapa documental inicial).
    const trackedReceiptId =
      SuspensionDomainPolicy.resolvePaymentOrderReceiptDocumentId(
        request.additionalData,
      );
    const trackedReceipt = trackedReceiptId
      ? activeDocuments.find((doc) => doc.documentId === trackedReceiptId)
      : undefined;

    if (
      trackedReceipt &&
      trackedReceipt.status === SuspensionDocumentStorageStatusEnum.APROBADO
    ) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: `El comprobante de tasa (${trackedReceipt.originalName}) ya fue aprobado para la solicitud ${request.requestNumber}.`,
      });
    }

    // Expiramos el comprobante previo de esta orden de pago (o cualquier comprobante no aprobado previo)
    const previousReceiptDocumentIds = activeDocuments
      .filter((doc) => {
        if (doc.documentId === documentId) return false;
        if (trackedReceiptId && doc.documentId === trackedReceiptId) return true;
        return (
          receiptCodes.has(doc.documentTypeCode.toUpperCase()) &&
          doc.status !== SuspensionDocumentStorageStatusEnum.APROBADO
        );
      })
      .map((doc) => doc.documentId);

    const persisted = await this.repository.attachPaymentReceipt({
      requestId: request.requestId,
      userId,
      newDocumentId: documentId,
      previousReceiptDocumentIds,
      paymentReference: dto.paymentReference?.trim() || null,
      observation: dto.observation?.trim() || null,
    });

    if (request.analystId) {
      try {
        this.notifications.notifyAnalystNewSolicitud(
          request.analystId,
          request.requestId,
          persisted.activeDocuments.length,
          {
            numeroSolicitud: request.requestNumber,
            tipoAcometida: `SUSPENSION_${request.suspensionType}`,
            tipoPersona: request.personType,
            direccion: request.address,
            claveCatastral: request.cadastralKey ?? request.connectionId ?? '',
          },
        );
      } catch (notifyErr) {
        this.logger.warn(
          `⚠️ Error no bloqueante al notificar comprobante de tasa al analista: ${(notifyErr as Error).message}`,
        );
      }
    }

    this.logger.log(
      `💳 Comprobante tasa suspensión adjuntado en ${request.requestNumber}: doc=${documentId}`,
    );

    return {
      success: true,
      requestId: request.requestId,
      requestNumber: request.requestNumber,
      status: persisted.status,
      paymentReference: persisted.paymentReference,
      replacedPreviousReceipt: persisted.replacedPreviousReceipt,
      receiptDocument: SuspensionProcessMapper.toDocumentResponse(
        persisted.receiptDocument,
      ),
      documents: persisted.activeDocuments.map((doc) =>
        SuspensionProcessMapper.toDocumentResponse(doc),
      ),
    };
  }
}
