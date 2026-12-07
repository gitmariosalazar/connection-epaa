import { Injectable } from '@nestjs/common';
import { DatabaseAbstract } from '../../../../../../shared/connections/database/abstract/abstract.database';
import { InterfaceDocumentValidationRepository } from '../../../../domain/contracts/document-validation.interface.repository';
import { DocumentValidationModel } from '../../../../domain/schemas/models/DocumentValidationModel';

@Injectable()
export class DocumentValidationPostgreSQLPersistence implements InterfaceDocumentValidationRepository {
  constructor(private readonly databaseService: DatabaseAbstract) {}

  /**
   * Mapea el valor de la API al valor del catálogo de la BD.
   * API:  APROBADO  → BD: VALIDO
   * API:  RECHAZADO → BD: INVALIDO
   * Cualquier otro valor (ej: PENDIENTE) se pasa sin cambio.
   */
  private mapStatusToDb(validationStatus: string): string {
    const map: Record<string, string> = {
      APROBADO: 'VALIDO',
      RECHAZADO: 'INVALIDO',
    };
    return map[validationStatus] ?? validationStatus;
  }

  /**
   * Mapea el valor de la API al valor de `documents.documento.estado`.
   * API: APROBADO | RECHAZADO | PENDIENTE -> documents.documento: APROBADO | RECHAZADO | EN_VALIDACION
   */
  private mapStatusToUnifiedDocuments(validationStatus: string): string {
    const map: Record<string, string> = {
      APROBADO: 'APROBADO',
      RECHAZADO: 'RECHAZADO',
      PENDIENTE: 'EN_VALIDACION',
    };
    return map[validationStatus] ?? validationStatus;
  }

  async validateDocument(
    documentId: string,
    validationStatus: string,
    observation: string | null,
    validatorId: string,
  ): Promise<DocumentValidationModel | null> {
    // 1. Flujo original (Trámite 1 - Nueva Acometida): acometidas.documento_adjunto
    // Convertir APROBADO/RECHAZADO → VALIDO/INVALIDO antes de persistir
    const dbStatus = this.mapStatusToDb(validationStatus);

    const query = `
      UPDATE acometidas.documento_adjunto
      SET estado_validacion = $1,
          observacion = $2,
          id_validador = $3,
          fecha_validacion = NOW(),
          updated_at = NOW()
      WHERE id_documento = $4
      RETURNING
        id_documento AS document_id,
        estado_validacion AS validation_status,
        observacion AS observation,
        id_validador AS validator_id,
        fecha_validacion AS validation_date,
        updated_at
    `;
    const result = await this.databaseService.query<{
      document_id: string;
      validation_status: string;
      observation: string | null;
      validator_id: string;
      validation_date: Date | null;
      updated_at: Date;
    }>(query, [dbStatus, observation, validatorId, documentId]);

    if (result.length > 0) {
      const row = result[0];
      return new DocumentValidationModel(
        row.document_id,
        row.validation_status,
        row.observation,
        row.validator_id,
        row.validation_date,
        row.updated_at,
      );
    }

    // 2. Fallback seguro para trámites en esquema unificado `documents.documento`
    //    (ej. Trámite 3: CAMBIO_TITULAR y trámites ciudadanos) sin romper Trámite 1.
    const unifiedStatus = this.mapStatusToUnifiedDocuments(validationStatus);
    const rejectionReason = unifiedStatus === 'RECHAZADO' ? observation : null;
    const auditMetadata = {
      validado_por: validatorId,
      fecha_validacion: new Date().toISOString(),
      observacion_validacion: observation,
    };

    const unifiedResult = await this.databaseService.query<{
      documento_id: string;
      estado: string;
      motivo_rechazo: string | null;
      updated_at: Date;
    }>(
      `UPDATE documents.documento
       SET estado = $1::varchar,
           motivo_rechazo = $2::text,
           metadatos_extras = COALESCE(metadatos_extras, '{}'::jsonb) || $3::jsonb,
           updated_at = NOW()
       WHERE documento_id = $4::uuid
         AND deleted_at IS NULL
       RETURNING documento_id, estado, motivo_rechazo, updated_at`,
      [
        unifiedStatus,
        rejectionReason,
        JSON.stringify(auditMetadata),
        documentId,
      ],
    );

    if (unifiedResult.length === 0) return null;
    const unifiedRow = unifiedResult[0];
    return new DocumentValidationModel(
      unifiedRow.documento_id,
      unifiedRow.estado,
      unifiedRow.motivo_rechazo,
      validatorId,
      unifiedRow.updated_at,
      unifiedRow.updated_at,
    );
  }

  async changeRequestStatus(
    solicitudId: string,
    newStatus: string,
    userId: string,
    comment: string,
  ): Promise<void> {
    if (newStatus === 'DOCS_APPROVED') {
      await this.databaseService.query(
        `UPDATE tramites.solicitud
         SET id_analista = COALESCE(id_analista, $1::uuid),
             motivo_rechazo = NULL
         WHERE id_solicitud = $2::uuid`,
        [userId, solicitudId],
      );
    } else if (newStatus === 'DOCS_REJECTED') {
      await this.databaseService.query(
        `UPDATE tramites.solicitud
         SET id_analista = COALESCE(id_analista, $1::uuid),
             motivo_rechazo = COALESCE($2::text, motivo_rechazo)
         WHERE id_solicitud = $3::uuid`,
        [userId, comment, solicitudId],
      );
    }

    // Principio de Auditoría: SIEMPRE llamar la función de la BD, nunca UPDATE directo
    await this.databaseService.query(
      `SELECT tramites.fn_cambiar_estado_solicitud($1, $2, $3, $4)`,
      [solicitudId, newStatus, userId, comment],
    );
  }

  async getRequestIdByDocumentId(documentId: string): Promise<string | null> {
    const result = await this.databaseService.query<{
      id_solicitud: string;
    }>(
      `SELECT id_solicitud FROM acometidas.documento_adjunto WHERE id_documento = $1`,
      [documentId],
    );
    if (result.length > 0) {
      return result[0].id_solicitud;
    }

    const unifiedResult = await this.databaseService.query<{
      solicitud_id: string;
    }>(
      `SELECT solicitud_id FROM documents.relacion_solicitud WHERE documento_id = $1::uuid LIMIT 1`,
      [documentId],
    );
    return unifiedResult.length > 0 ? unifiedResult[0].solicitud_id : null;
  }

  async getClientIdBySolicitud(solicitudId: string): Promise<string | null> {
    const result = await this.databaseService.query<{ user_id: string }>(
      `SELECT COALESCE(cu.cliente_usuario_id::text, s.id_usuario::text, s.id_cliente) AS user_id
       FROM tramites.solicitud s
       LEFT JOIN public.cliente_usuario cu ON cu.cliente_id = s.id_cliente AND cu.deleted_at IS NULL
       WHERE s.id_solicitud = $1`,
      [solicitudId],
    );
    return result.length > 0 ? result[0].user_id : null;
  }
}
