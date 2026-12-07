import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import {
  SuspensionChannelEnum,
  SuspensionPersonTypeEnum,
  SuspensionTypeEnum,
} from '../../domain/enums/suspension-process.enums';
import { SuspensionDomainPolicy } from '../../domain/services/suspension-domain.policy';
import { SubmitSuspensionRequestDto } from '../dto/request/suspension-process.requests';
import { SubmitSuspensionResponseDto } from '../dto/response/suspension-process.responses';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * SubmitSuspensionRequestUseCase — Crea y envía de forma atómica una solicitud
 * de Suspensión de Servicio Temporal o Definitiva (Trámite 7: SUSPENSION_SERVICIO).
 */
@Injectable()
export class SubmitSuspensionRequestUseCase {
  private readonly logger = new Logger(SubmitSuspensionRequestUseCase.name);

  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: SubmitSuspensionRequestDto,
  ): Promise<SubmitSuspensionResponseDto> {
    const connectionId = dto.connectionId?.trim();
    const userId = dto.userId?.trim();
    const reason = dto.reason?.trim();

    if (!connectionId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'connectionId (acometida_id) es obligatorio.',
      });
    }
    if (!userId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'userId autenticado es obligatorio.',
      });
    }
    if (!reason || reason.length < 5) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message:
          'Debe indicar un motivo detallado (mínimo 5 caracteres) para la solicitud de suspensión.',
      });
    }

    const suspensionTypeRaw = (dto.suspensionType ?? SuspensionTypeEnum.TEMPORAL)
      .toString()
      .trim()
      .toUpperCase();
    if (!SuspensionDomainPolicy.isValidSuspensionType(suspensionTypeRaw)) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `suspensionType inválido: ${dto.suspensionType}. Valores permitidos: TEMPORAL, DEFINITIVA.`,
      });
    }

    const personTypeRaw = (dto.personType ?? SuspensionPersonTypeEnum.NATURAL)
      .toString()
      .trim()
      .toUpperCase();
    const personType = SuspensionDomainPolicy.isValidPersonType(personTypeRaw)
      ? personTypeRaw
      : SuspensionPersonTypeEnum.NATURAL;

    // 1. Verificar existencia de la acometida y su titular/estado actual
    const connection = await this.repository.findConnectionContext(connectionId);
    if (!connection) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `La acometida ${connectionId} no existe en catastro.`,
      });
    }

    // 2. Blindaje de seguridad para portal de clientes: solo el titular vigente puede solicitar suspensión
    const ownershipCheck = SuspensionDomainPolicy.validateRequesterOwnsConnection(
      connection.clientId,
      dto.requesterClientId,
    );
    if (!ownershipCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.FORBIDDEN,
        message: ownershipCheck.reason,
      });
    }

    // 3. Validar que la acometida pueda transicionar al tipo de suspensión solicitado
    const stateCheck = SuspensionDomainPolicy.validateConnectionCanBeSuspended(
      connection.currentStateId,
      suspensionTypeRaw,
    );
    if (!stateCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: stateCheck.reason,
      });
    }

    // 4. Prevenir trámites de suspensión paralelos activos sobre la misma acometida
    const existingActiveNumber =
      await this.repository.hasActiveSuspensionRequest(connection.connectionId);
    if (existingActiveNumber) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: `Ya existe una solicitud de suspensión activa (${existingActiveNumber}) para la acometida ${connection.connectionId}.`,
      });
    }

    // 5. Validar expediente documental mínimo obligatorio (Formulario Gerencia, Cédula, Última Factura)
    const documentIds = (dto.documentIds ?? [])
      .map((id) => id.trim())
      .filter(Boolean);

    if (documentIds.length === 0) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message:
          'Debe adjuntar los documentos obligatorios del trámite (Solicitud a Gerencia, Cédula y Última Factura cancelada).',
      });
    }

    const dbDocumentCodes =
      await this.repository.findDocumentTypeCodesByIds(documentIds);
    const resolvedDocumentCodes =
      dbDocumentCodes.length > 0
        ? dbDocumentCodes
        : (dto.uploadedDocumentCodes ?? []);

    const requiredDocsCheck =
      SuspensionDomainPolicy.validateRequiredDocumentsForSubmission(
        resolvedDocumentCodes,
      );
    if (!requiredDocsCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: requiredDocsCheck.reason,
      });
    }

    // 6. Consolidar metadatos JSONB (claves exactas que lee `tramites.fn_trg_aplicar_suspension_servicio`)
    const additionalData: Record<string, unknown> = {
      ...(dto.additionalData ?? {}),
      tipo_suspension: suspensionTypeRaw,
      motivo: reason,
      acometidaId: connection.connectionId,
      numeroMedidor: connection.meterNumber,
      estadoAnteriorId: connection.currentStateId,
      estadoAnteriorNombre: connection.currentStateName,
      observacion: dto.observation?.trim() || null,
      uploadedDocumentCodes: resolvedDocumentCodes,
    };

    const resolvedAddress =
      dto.address?.trim() ||
      connection.address?.trim() ||
      `Predio acometida ${connection.connectionId}`;

    const resolvedCadastralKey =
      dto.cadastralKey?.trim() || connection.cadastralKey || null;

    const channelCode =
      dto.channelCode ?? SuspensionChannelEnum.WEB_CLIENTES;

    // 7. Persistencia atómica: solicitud tipo 7 + analista + documentos + DRAFT -> DOCS_SUBMITTED
    const persisted = await this.repository.createAndSubmitSuspensionRequest({
      connectionId: connection.connectionId,
      clientId: connection.clientId,
      userId,
      personType,
      suspensionType: suspensionTypeRaw,
      reason,
      address: resolvedAddress,
      cadastralKey: resolvedCadastralKey,
      channelCode,
      observation: dto.observation?.trim() || null,
      additionalData,
      documentIds,
    });

    this.logger.log(
      `✅ Solicitud de Suspensión ${persisted.requestNumber} (${suspensionTypeRaw}) creada | acometida=${connection.connectionId} | docs=${persisted.linkedDocumentsCount}`,
    );

    // 8. Notificar al analista asignado (fire-and-forget)
    if (persisted.analystId) {
      try {
        this.notifications.notifyAnalystNewSolicitud(
          persisted.analystId,
          persisted.requestId,
          persisted.linkedDocumentsCount,
          {
            numeroSolicitud: persisted.requestNumber,
            tipoAcometida: `SUSPENSION_${suspensionTypeRaw}`,
            tipoPersona: personType,
            direccion: resolvedAddress,
            claveCatastral: resolvedCadastralKey ?? connection.connectionId,
          },
        );
      } catch (notifyErr) {
        this.logger.warn(
          `⚠️ Error no bloqueante al notificar analista de suspensión: ${(notifyErr as Error).message}`,
        );
      }
    }

    return {
      requestId: persisted.requestId,
      requestNumber: persisted.requestNumber,
      connectionId: connection.connectionId,
      clientId: connection.clientId,
      suspensionType: suspensionTypeRaw,
      status: persisted.status,
      analystId: persisted.analystId,
      linkedDocumentsCount: persisted.linkedDocumentsCount,
    };
  }
}
