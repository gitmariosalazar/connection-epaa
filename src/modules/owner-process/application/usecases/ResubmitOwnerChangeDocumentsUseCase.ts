import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { OWNER_CHANGE_REQUEST_TYPE_ID } from '../../domain/constants/owner-process.constants';
import {
  IOwnerProcessRepository,
  OWNER_PROCESS_REPOSITORY,
  ResubmitOwnerDocumentReplacementItem,
} from '../../domain/contracts/owner-process.interface.repository';
import { OwnerDocumentStorageStatusEnum } from '../../domain/enums/owner-process.enums';
import { OwnerChangeDomainPolicy } from '../../domain/services/owner-change-domain.policy';
import { ResubmitOwnerChangeDocumentsDto } from '../dto/request/resubmit-owner-change-documents.request';
import { ResubmitOwnerChangeDocumentsResponseDto } from '../dto/response/resubmit-owner-change-documents.response';
import { OwnerProcessMapper } from '../mappers/owner-process.mapper';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * ResubmitOwnerChangeDocumentsUseCase — Subsanación / reenvío de documentos rechazados.
 *
 * SRP: Permite al ciudadano (o ventanilla) reemplazar documentos en estado RECHAZADO
 * o adjuntar faltantes cuando la solicitud de Cambio de Propietario está en DOCS_REJECTED.
 * Conserva trazabilidad inmutable marcando el documento rechazado previo como EXPIRADO,
 * vincula los corregidos en `documents.relacion_solicitud` y, cuando no quedan documentos
 * rechazados pendientes, transiciona automáticamente DOCS_REJECTED → DOCS_SUBMITTED
 * notificando al analista.
 */
@Injectable()
export class ResubmitOwnerChangeDocumentsUseCase {
  private readonly logger = new Logger(
    ResubmitOwnerChangeDocumentsUseCase.name,
  );

  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
    @Inject('INotificationPort')
    private readonly notification: INotificationPort,
  ) {}

  async execute(
    dto: ResubmitOwnerChangeDocumentsDto,
  ): Promise<ResubmitOwnerChangeDocumentsResponseDto> {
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

    const normalizedReplacements: ResubmitOwnerDocumentReplacementItem[] = [];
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

    // 1. Verificar existencia y tipo de trámite (Trámite 3 = CAMBIO_TITULAR)
    const request =
      await this.repository.findOwnerChangeRequestSummary(requestId);
    if (!request || request.requestTypeId !== OWNER_CHANGE_REQUEST_TYPE_ID) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `Solicitud de cambio de propietario ${requestId} no encontrada.`,
      });
    }

    // 2. Validar que la solicitud esté en DOCS_REJECTED
    const stateCheck =
      OwnerChangeDomainPolicy.validateRequestAcceptsDocumentResubmission(
        request.status,
      );
    if (!stateCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: stateCheck.reason,
      });
    }

    // 3. Verificar que cada replacedDocumentId pertenezca a esta solicitud y esté RECHAZADO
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
      if (targetDoc.status !== OwnerDocumentStorageStatusEnum.RECHAZADO) {
        throw new RpcException({
          statusCode: statusCode.CONFLICT,
          message: `El documento "${targetDoc.documentTypeName}" (${targetDoc.documentId}) tiene estado ${targetDoc.status}; solo se pueden reemplazar documentos en estado RECHAZADO.`,
        });
      }
    }

    // 4. Ejecutar reemplazo atómico en BD (y transición automática a DOCS_SUBMITTED si ya no quedan RECHAZADOS)
    const persistenceResult = await this.repository.resubmitRejectedDocuments({
      requestId: request.requestId,
      userId,
      replacements: normalizedReplacements,
      observation: dto.observation?.trim() || null,
    });

    // 5. Si volvió a DOCS_SUBMITTED, notificar al analista asignado (fire-and-forget)
    if (persistenceResult.transitionedToSubmitted && request.analystId) {
      this.notification.notifyAnalystNewSolicitud(
        request.analystId,
        request.requestId,
        persistenceResult.activeDocuments.length,
        {
          numeroSolicitud: request.requestNumber,
          tipoAcometida: 'CAMBIO_TITULAR',
          tipoPersona: request.personType,
          direccion: request.address,
          claveCatastral: request.cadastralKey ?? request.connectionId ?? '',
        },
      );
    }

    this.logger.log(
      `🔁 Subsanación Trámite 3 (${request.requestNumber}): reemplazados=${persistenceResult.replacedCount}, agregados=${persistenceResult.addedCount}, rechazadosRestantes=${persistenceResult.remainingRejectedCount}, estado=${persistenceResult.newStatus}`,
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
        OwnerProcessMapper.toDocumentResponse(doc),
      ),
    };
  }
}
