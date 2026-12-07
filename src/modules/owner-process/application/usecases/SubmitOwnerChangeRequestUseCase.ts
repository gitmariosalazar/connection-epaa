import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  IOwnerProcessRepository,
  OWNER_PROCESS_REPOSITORY,
} from '../../domain/contracts/owner-process.interface.repository';
import {
  OwnerChangeChannelEnum,
  OwnerPersonTypeEnum,
} from '../../domain/enums/owner-process.enums';
import { OwnerChangeDomainPolicy } from '../../domain/services/owner-change-domain.policy';
import { SubmitOwnerChangeRequestDto } from '../dto/request/submit-owner-change.request';
import { SubmitOwnerChangeResponseDto } from '../dto/response/owner-change-request.response';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * Crea y envía de forma atómica una solicitud de Cambio de Propietario (Trámite 3: CAMBIO_TITULAR),
 * vinculando los documentos del expediente en `documents.relacion_solicitud`, asignando analista
 * y transicionando de DRAFT -> DOCS_SUBMITTED.
 */
@Injectable()
export class SubmitOwnerChangeRequestUseCase {
  private readonly logger = new Logger(SubmitOwnerChangeRequestUseCase.name);

  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: SubmitOwnerChangeRequestDto,
  ): Promise<SubmitOwnerChangeResponseDto> {
    const connectionId = dto.connectionId?.trim();
    const newClientId = dto.newClientId?.trim();
    const userId = dto.userId?.trim();

    if (!connectionId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'connectionId (acometida_id) es obligatorio.',
      });
    }
    if (!newClientId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'newClientId (cédula/RUC del nuevo titular) es obligatorio.',
      });
    }
    if (!userId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'userId autenticado es obligatorio.',
      });
    }

    const personTypeRaw = (dto.personType ?? OwnerPersonTypeEnum.NATURAL)
      .toString()
      .trim()
      .toUpperCase();
    if (!OwnerChangeDomainPolicy.isValidPersonType(personTypeRaw)) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `personType inválido: ${dto.personType}. Valores permitidos: NATURAL, JURIDICA.`,
      });
    }

    const cutoffCheck = OwnerChangeDomainPolicy.validateCutoffReading(
      dto.cutoffReading,
    );
    if (!cutoffCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: cutoffCheck.reason,
      });
    }

    // 1. Verificar existencia de la acometida y su titular actual
    const connection = await this.repository.findConnectionContext(connectionId);
    if (!connection) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `La acometida ${connectionId} no existe en catastro.`,
      });
    }

    // 1.B. Blindaje de seguridad para portal ciudadano: solo el titular vigente puede ceder su acometida
    const ownershipCheck =
      OwnerChangeDomainPolicy.validateRequesterOwnsConnection(
        connection.currentClientId,
        dto.requesterClientId,
      );
    if (!ownershipCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.FORBIDDEN,
        message: ownershipCheck.reason,
      });
    }

    // 2. Verificar que el nuevo cliente exista en public.cliente
    const clientExists = await this.repository.verifyClientExists(newClientId);
    if (!clientExists) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `El nuevo titular (${newClientId}) no se encuentra registrado en el padrón de clientes.`,
      });
    }

    // 3. Blindaje de dominio: el nuevo titular debe ser distinto al propietario actual
    const distinctCheck = OwnerChangeDomainPolicy.validateDistinctOwners(
      connection.currentClientId,
      newClientId,
    );
    if (!distinctCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: distinctCheck.reason,
      });
    }

    // 4. Prevenir trámites paralelos en curso sobre la misma acometida
    const existingActiveNumber =
      await this.repository.hasActiveOwnerChangeRequest(connection.connectionId);
    if (existingActiveNumber) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: `Ya existe una solicitud de cambio de propietario activa (${existingActiveNumber}) para la acometida ${connection.connectionId}.`,
      });
    }

    // 5. Validar expediente documental completo (todos los requisitos obligatorios según tipo de persona)
    const documentIds = (dto.documentIds ?? [])
      .map((id) => id.trim())
      .filter(Boolean);

    if (documentIds.length === 0) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message:
          'Debe adjuntar todos los documentos obligatorios del trámite para enviar la solicitud.',
      });
    }

    const dbDocumentCodes =
      await this.repository.findDocumentTypeCodesByIds(documentIds);
    const resolvedDocumentCodes =
      dbDocumentCodes.length > 0
        ? dbDocumentCodes
        : (dto.uploadedDocumentCodes ?? []);

    const requiredDocsCheck =
      OwnerChangeDomainPolicy.validateRequiredDocumentsForSubmission(
        personTypeRaw,
        resolvedDocumentCodes,
      );
    if (!requiredDocsCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: requiredDocsCheck.reason,
      });
    }

    // 6. Consolidar metadatos del trámite (lectura_corte y documento_respaldo usados por el trigger BD al aprobar)
    const additionalData: Record<string, unknown> = {
      ...(dto.additionalData ?? {}),
      previousClientId: connection.currentClientId,
      newClientId,
      acometidaId: connection.connectionId,
      numeroMedidor: connection.meterNumber,
      lectura_corte: dto.cutoffReading ?? null,
      documento_respaldo: dto.supportDocument?.trim() || null,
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
      dto.channelCode ?? OwnerChangeChannelEnum.WEB_CLIENTES;

    // 6. Persistencia atómica: solicitud tipo 3 + analista + documentos + DRAFT -> DOCS_SUBMITTED
    const persisted = await this.repository.createAndSubmitOwnerChangeRequest({
      connectionId: connection.connectionId,
      newClientId,
      previousClientId: connection.currentClientId,
      userId,
      personType: personTypeRaw,
      address: resolvedAddress,
      cadastralKey: resolvedCadastralKey,
      channelCode,
      supportDocument: dto.supportDocument?.trim() || null,
      cutoffReading: dto.cutoffReading ?? null,
      observation: dto.observation?.trim() || null,
      additionalData,
      documentIds,
    });

    this.logger.log(
      `✅ Solicitud de Cambio de Titular ${persisted.requestNumber} creada para acometida ${connection.connectionId} (${connection.currentClientId} -> ${newClientId})`,
    );

    // 7. Notificaciones fire-and-forget (nunca bloquean ni revierten la transacción)
    const notificationData = {
      numeroSolicitud: persisted.requestNumber,
      tipoAcometida: 'Cambio de Titularidad',
      tipoPersona: personTypeRaw,
      direccion: resolvedAddress,
      claveCatastral: resolvedCadastralKey ?? connection.connectionId,
    };

    try {
      if (persisted.analystId) {
        this.notifications.notifyAnalystNewSolicitud(
          persisted.analystId,
          persisted.requestId,
          persisted.linkedDocumentsCount,
          notificationData,
        );
      }
      this.notifications.notifyDocsSubmitted(
        userId,
        persisted.requestId,
        persisted.linkedDocumentsCount,
        notificationData,
      );
    } catch (notifyErr) {
      this.logger.warn(
        `⚠️ Error no bloqueante al emitir notificación de cambio de titular: ${(notifyErr as Error).message}`,
      );
    }

    return {
      requestId: persisted.requestId,
      requestNumber: persisted.requestNumber,
      connectionId: connection.connectionId,
      previousClientId: connection.currentClientId,
      newClientId,
      status: persisted.status,
      analystId: persisted.analystId,
      linkedDocumentsCount: persisted.linkedDocumentsCount,
    };
  }
}
