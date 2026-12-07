import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { SUSPENSION_REQUEST_TYPE_ID } from '../../domain/constants/suspension-process.constants';
import {
  ISuspensionProcessRepository,
  ResubmitSuspensionDocumentReplacementItem,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import { SuspensionDocumentStorageStatusEnum } from '../../domain/enums/suspension-process.enums';
import { SuspensionDomainPolicy } from '../../domain/services/suspension-domain.policy';
import { ResubmitSuspensionDocumentsDto } from '../dto/request/suspension-process.requests';
import { ResubmitSuspensionDocumentsResponseDto } from '../dto/response/suspension-process.responses';
import { SuspensionProcessMapper } from '../mappers/suspension-process.mapper';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * ResubmitSuspensionDocumentsUseCase — Subsanación / reenvío de documentos rechazados
 * para solicitudes de Suspensión de Servicio (DOCS_REJECTED -> DOCS_SUBMITTED).
 */
@Injectable()
export class ResubmitSuspensionDocumentsUseCase {
  private readonly logger = new Logger(ResubmitSuspensionDocumentsUseCase.name);

  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: ResubmitSuspensionDocumentsDto,
  ): Promise<ResubmitSuspensionDocumentsResponseDto> {
    const requestId = dto.requestId?.trim();
    const userId = dto.userId?.trim();

    if (!requestId || !userId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId y userId son obligatorios.',
      });
    }

    if (!Array.isArray(dto.replacements) || dto.replacements.length === 0) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message:
          'Debe adjuntar al menos un documento corregido para subsanar el expediente.',
      });
    }

    const normalizedReplacements: ResubmitSuspensionDocumentReplacementItem[] =
      [];
    const seenNewIds = new Set<string>();
    const seenReplacedIds = new Set<string>();

    for (const item of dto.replacements) {
      const newDocId = item.newDocumentId?.trim();
      const replacedDocId = item.replacedDocumentId?.trim() || null;

      if (!newDocId) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message:
            'Cada elemento de subsanación debe incluir un newDocumentId válido.',
        });
      }
      if (seenNewIds.has(newDocId)) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: `El nuevo documento ${newDocId} está duplicado en la subsanación.`,
        });
      }
      seenNewIds.add(newDocId);

      if (replacedDocId) {
        if (replacedDocId === newDocId) {
          throw new RpcException({
            statusCode: statusCode.BAD_REQUEST,
            message: `El documento reemplazo ${newDocId} no puede ser igual al documento rechazado.`,
          });
        }
        if (seenReplacedIds.has(replacedDocId)) {
          throw new RpcException({
            statusCode: statusCode.BAD_REQUEST,
            message: `El documento rechazado ${replacedDocId} aparece duplicado en los reemplazos.`,
          });
        }
        seenReplacedIds.add(replacedDocId);
      }

      normalizedReplacements.push({
        replacedDocumentId: replacedDocId,
        newDocumentId: newDocId,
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
      SuspensionDomainPolicy.validateRequestAcceptsDocumentResubmission(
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
    const activeDocMap = new Map(activeDocuments.map((d) => [d.documentId, d]));

    for (const replacement of normalizedReplacements) {
      if (!replacement.replacedDocumentId) continue;
      const targetDoc = activeDocMap.get(replacement.replacedDocumentId);
      if (!targetDoc) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: `El documento ${replacement.replacedDocumentId} no pertenece al expediente activo de la solicitud ${request.requestNumber}.`,
        });
      }
      if (targetDoc.status !== SuspensionDocumentStorageStatusEnum.RECHAZADO) {
        throw new RpcException({
          statusCode: statusCode.CONFLICT,
          message: `El documento "${targetDoc.documentTypeName}" tiene estado ${targetDoc.status}; solo se pueden reemplazar documentos RECHAZADOS.`,
        });
      }
    }

    const persistenceResult = await this.repository.resubmitRejectedDocuments({
      requestId: request.requestId,
      userId,
      replacements: normalizedReplacements,
      observation: dto.observation?.trim() || null,
    });

    if (persistenceResult.transitionedToSubmitted && request.analystId) {
      try {
        this.notifications.notifyAnalystNewSolicitud(
          request.analystId,
          request.requestId,
          persistenceResult.activeDocuments.length,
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
          `⚠️ Error no bloqueante al notificar subsanación de suspensión: ${(notifyErr as Error).message}`,
        );
      }
    }

    this.logger.log(
      `🔁 Subsanación Trámite 7 (${request.requestNumber}): reemplazados=${persistenceResult.replacedCount}, estado=${persistenceResult.newStatus}`,
    );

    return {
      success: true,
      requestId: request.requestId,
      requestNumber: request.requestNumber,
      previousStatus: persistenceResult.previousStatus,
      newStatus: persistenceResult.newStatus,
      transitionedToSubmitted: persistenceResult.transitionedToSubmitted,
      replacedCount: persistenceResult.replacedCount,
      addedCount: persistenceResult.addedCount,
      remainingRejectedCount: persistenceResult.remainingRejectedCount,
      documents: persistenceResult.activeDocuments.map((doc) =>
        SuspensionProcessMapper.toDocumentResponse(doc),
      ),
    };
  }
}
