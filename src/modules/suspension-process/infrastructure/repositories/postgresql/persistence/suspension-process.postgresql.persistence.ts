import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  DatabaseAbstract,
  IDatabaseClient,
} from '../../../../../../shared/connections/database/abstract/abstract.database';
import { statusCode } from '../../../../../../settings/environments/status-code';
import {
  SUSPENSION_REQUEST_TYPE_ID,
  SUSPENSION_STATE_IDS,
} from '../../../../domain/constants/suspension-process.constants';
import {
  AdvanceSuspensionStatusPersistenceInput,
  AttachSuspensionFieldEvidencePersistenceInput,
  AttachSuspensionFieldEvidencePersistenceOutput,
  AttachSuspensionPaymentReceiptPersistenceInput,
  AttachSuspensionPaymentReceiptPersistenceOutput,
  CreateSuspensionRequestPersistenceInput,
  CreateSuspensionRequestPersistenceOutput,
  ExecuteDirectSuspensionPersistenceInput,
  ISuspensionProcessRepository,
  IssueSuspensionCutOrderPersistenceInput,
  IssueSuspensionCutOrderPersistenceOutput,
  ListSuspensionHistoryCriteria,
  ListSuspensionRequestsCriteria,
  ResubmitSuspensionDocumentsPersistenceInput,
  ResubmitSuspensionDocumentsPersistenceOutput,
  SuspensionConnectionContext,
  ValidatedSuspensionDocumentPersistenceOutput,
  ValidateSuspensionDocumentsPersistenceInput,
  ValidateSuspensionPaymentReceiptPersistenceInput,
  ValidateSuspensionPaymentReceiptPersistenceOutput,
} from '../../../../domain/contracts/suspension-process.interface.repository';
import {
  SuspensionDocumentStorageStatusEnum,
  SuspensionDocumentValidationDecisionEnum,
  SuspensionStatusEnum,
} from '../../../../domain/enums/suspension-process.enums';
import { SuspensionConnectionStatusModel } from '../../../../domain/schemas/models/suspension-connection-status.model';
import { SuspensionDocumentModel } from '../../../../domain/schemas/models/suspension-document.model';
import { SuspensionHistoryEntryModel } from '../../../../domain/schemas/models/suspension-history-entry.model';
import { SuspensionRequestModel } from '../../../../domain/schemas/models/suspension-request.model';
import { SuspensionRequirementModel } from '../../../../domain/schemas/models/suspension-requirement.model';
import { SuspensionProcessSqlAdapter } from '../../../adapters/suspension-process.sql.adapter';
import {
  SuspensionConnectionContextSqlRow,
  SuspensionDocumentSqlRow,
  SuspensionHistoryEntrySqlRow,
  SuspensionRequestSqlRow,
  SuspensionRequestStatusHistorySqlRow,
  SuspensionRequestStepperSqlRow,
  SuspensionRequirementSqlRow,
} from '../../../interfaces/sql/suspension-process.sql.result';

interface PgErrorShape {
  code?: string;
  message?: string;
  detail?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * SuspensionProcessPostgreSQLPersistence — Adaptador de persistencia PostgreSQL (DIP).
 * Integra:
 *  - `tramites.solicitud` (id_tipo_solicitud = 7: SUSPENSION_SERVICIO)
 *  - `tramites.fn_cambiar_estado_solicitud` + trigger `trg_tramite_suspension_completado`
 *  - `public.fn_suspender_servicio_acometida(...)`
 *  - `acometidas.acometida_estado_historial` + `public.cat_estados_acometida`
 *  - `documents.documento` + `documents.relacion_solicitud` + `documents.relacion_acometida`
 */
@Injectable()
export class SuspensionProcessPostgreSQLPersistence implements ISuspensionProcessRepository {
  constructor(private readonly databaseService: DatabaseAbstract) {}

  private handleDatabaseError(error: unknown, context: string): never {
    if (error instanceof RpcException) {
      throw error;
    }
    const pgErr = error as PgErrorShape;
    const code = pgErr?.code;
    const message = pgErr?.message ?? 'Error de base de datos desconocido';

    if (code === 'P0001') {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message,
      });
    }
    if (code === '23505') {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: `Conflicto de unicidad (${context}): ${pgErr?.detail ?? message}`,
      });
    }
    if (code === '23503' || code === '22P02') {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `Referencia inválida (${context}): ${message}`,
      });
    }

    throw new RpcException({
      statusCode: statusCode.INTERNAL_SERVER_ERROR,
      message: `Error en ${context}: ${message}`,
    });
  }

  private getRequestBaseSelectSql(): string {
    return `
      SELECT
        s.id_solicitud,
        s.numero_solicitud,
        s.id_tipo_solicitud,
        s.acometida_id,
        s.id_cliente,
        COALESCE(
          e.razon_social,
          e.nombre_comercial,
          NULLIF(TRIM(CONCAT(ci.nombres, ' ', ci.apellidos)), ''),
          s.id_cliente
        ) AS nombre_cliente,
        s.tipo_persona,
        s.estado,
        s.canal_atencion_codigo,
        s.direccion,
        s.clave_catastral,
        s.id_analista,
        s.motivo_rechazo,
        s.datos_adicionales,
        s.created_at,
        s.updated_at
      FROM tramites.solicitud s
      LEFT JOIN public.ciudadano ci ON ci.ciudadano_id = s.id_cliente
      LEFT JOIN public.empresa e ON e.cliente_id = s.id_cliente
    `;
  }

  private getRequestDocumentsSql(): string {
    return `
      SELECT
        d.documento_id,
        d.tipo_documento_id,
        td.codigo AS tipo_documento_codigo,
        td.nombre AS tipo_documento_nombre,
        d.nombre_original,
        d.storage_path,
        d.mime_type,
        d.file_size_bytes,
        d.file_hash_sha256,
        d.estado,
        d.motivo_rechazo,
        d.metadatos_extras,
        d.created_at
      FROM documents.relacion_solicitud rs
      INNER JOIN documents.documento d ON d.documento_id = rs.documento_id
      INNER JOIN documents.tipo_documento td ON td.tipo_documento_id = d.tipo_documento_id
      WHERE rs.solicitud_id = $1::uuid
        AND d.deleted_at IS NULL
        AND d.estado <> 'EXPIRADO'
      ORDER BY d.created_at ASC
    `;
  }

  private getSuspensionHistorySelectSql(): string {
    return `
      SELECT
        aeh.historial_id,
        aeh.acometida_id,
        a.cliente_id AS identificacion_titular,
        COALESCE(
          e.razon_social,
          e.nombre_comercial,
          NULLIF(TRIM(CONCAT(ci.nombres, ' ', ci.apellidos)), ''),
          a.cliente_id
        ) AS nombre_titular,
        aeh.estado_anterior_id,
        cea_ant.nombre AS estado_previo,
        aeh.estado_nuevo_id,
        cea_nue.nombre AS estado_nuevo,
        aeh.fecha_cambio,
        aeh.fecha_efectiva,
        aeh.motivo,
        aeh.documento_respaldo AS numero_tramite,
        aeh.observaciones,
        aeh.usuario_id,
        u.username AS usuario_operador,
        aeh.origen,
        d.documento_id,
        d.nombre_original AS archivo_respaldo,
        d.storage_path AS ruta_minio,
        d.file_hash_sha256
      FROM acometidas.acometida_estado_historial aeh
      INNER JOIN public.acometida a ON a.acometida_id = aeh.acometida_id
      LEFT JOIN public.ciudadano ci ON ci.ciudadano_id = a.cliente_id
      LEFT JOIN public.empresa e ON e.cliente_id = a.cliente_id
      INNER JOIN public.cat_estados_acometida cea_nue ON cea_nue.id_estado = aeh.estado_nuevo_id
      LEFT JOIN public.cat_estados_acometida cea_ant ON cea_ant.id_estado = aeh.estado_anterior_id
      LEFT JOIN public.usuarios u ON u.usuario_id = aeh.usuario_id
      LEFT JOIN documents.documento d ON d.documento_id = aeh.id_documento
    `;
  }

  private async resolveValidActionUserId(
    client: IDatabaseClient,
    candidateUserId: string,
    fallbackAnalystId: string | null,
  ): Promise<string | null> {
    if (UUID_REGEX.test(candidateUserId)) {
      const validUserRows = await client.query<{ valid: boolean }>(
        `SELECT (
           EXISTS (SELECT 1 FROM public.usuarios WHERE usuario_id = $1::uuid)
           OR EXISTS (SELECT 1 FROM public.cliente_usuario WHERE cliente_usuario_id = $1::uuid)
         ) AS valid`,
        [candidateUserId],
      );
      if (validUserRows[0]?.valid) {
        return candidateUserId;
      }
    }
    return fallbackAnalystId;
  }

  private async resolveInternalUserId(
    client: IDatabaseClient,
    candidateUserId: string,
  ): Promise<string | null> {
    if (UUID_REGEX.test(candidateUserId)) {
      const rows = await client.query<{ usuario_id: string }>(
        `SELECT usuario_id FROM public.usuarios WHERE usuario_id = $1::uuid LIMIT 1`,
        [candidateUserId],
      );
      if (rows.length > 0) {
        return rows[0].usuario_id;
      }
    }
    return null;
  }

  async getRequirements(): Promise<SuspensionRequirementModel[]> {
    try {
      const rows = await this.databaseService.query<SuspensionRequirementSqlRow>(
        `SELECT
           tr.id_requisito,
           tr.id_tipo_solicitud,
           tr.tipo_documento_id,
           td.codigo AS doc_code,
           td.nombre AS doc_name,
           tr.descripcion,
           tr.tipo,
           tr.es_obligatorio,
           tr.costo,
           tr.nota,
           tr.orden,
           td.extensiones_permitidas,
           td.tamano_maximo_mb
         FROM tramites.tramite_requisito tr
         INNER JOIN documents.tipo_documento td
           ON td.tipo_documento_id = tr.tipo_documento_id
         WHERE tr.id_tipo_solicitud = $1
           AND tr.activo = TRUE
         ORDER BY tr.orden ASC`,
        [SUSPENSION_REQUEST_TYPE_ID],
      );

      return rows.map((row) =>
        SuspensionProcessSqlAdapter.toRequirementModel(row),
      );
    } catch (error) {
      this.handleDatabaseError(error, 'getRequirements');
    }
  }

  private async queryConnectionContextRow(
    connectionId: string,
  ): Promise<SuspensionConnectionContextSqlRow | null> {
    const rows =
      await this.databaseService.query<SuspensionConnectionContextSqlRow>(
        `SELECT
           a.acometida_id,
           a.cliente_id,
           COALESCE(a.clave_catastral, a.acometida_id) AS clave_catastral,
           a.predio_clave_catastral,
           COALESCE(a.sector, 0) AS sector,
           COALESCE(a.cuenta, 0) AS cuenta,
           a.numero_medidor,
           a.direccion,
           a.estado_id,
           COALESCE(cea.nombre, 'DESCONOCIDO') AS estado_nombre,
           COALESCE(a.estado, FALSE) AS estado_activo,
           COALESCE(cea.permite_facturar, FALSE) AS permite_facturar,
           COALESCE(cea.permite_lectura, FALSE) AS permite_lectura,
           COALESCE(
             e.razon_social,
             e.nombre_comercial,
             NULLIF(TRIM(CONCAT(ci.nombres, ' ', ci.apellidos)), ''),
             a.cliente_id
           ) AS nombre_titular,
           (
             SELECT s.numero_solicitud
             FROM tramites.solicitud s
             WHERE s.id_tipo_solicitud = $2
               AND s.acometida_id = a.acometida_id
               AND s.is_deleted = FALSE
               AND s.estado NOT IN ('SUMINISTRO_ACTIVO', 'ANULADA', 'COMPLETADA', 'RECHAZADA_TECNICA')
             ORDER BY s.created_at DESC
             LIMIT 1
           ) AS solicitud_activa_numero
         FROM public.acometida a
         LEFT JOIN public.cat_estados_acometida cea ON cea.id_estado = a.estado_id
         LEFT JOIN public.ciudadano ci ON ci.ciudadano_id = a.cliente_id
         LEFT JOIN public.empresa e ON e.cliente_id = a.cliente_id
         WHERE a.acometida_id = $1::varchar
            OR a.clave_catastral = $1::varchar
         LIMIT 1`,
        [connectionId, SUSPENSION_REQUEST_TYPE_ID],
      );
    return rows[0] ?? null;
  }

  async findConnectionContext(
    connectionId: string,
  ): Promise<SuspensionConnectionContext | null> {
    try {
      const row = await this.queryConnectionContextRow(connectionId);
      if (!row) return null;
      return {
        connectionId: row.acometida_id,
        clientId: row.cliente_id,
        cadastralKey: row.clave_catastral,
        sector: Number(row.sector ?? 0),
        account: Number(row.cuenta ?? 0),
        address: row.direccion ?? null,
        meterNumber: row.numero_medidor ?? null,
        currentStateId: Number(row.estado_id),
        currentStateName: row.estado_nombre,
      };
    } catch (error) {
      this.handleDatabaseError(error, 'findConnectionContext');
    }
  }

  async findConnectionSuspensionStatus(
    connectionId: string,
  ): Promise<SuspensionConnectionStatusModel | null> {
    try {
      const row = await this.queryConnectionContextRow(connectionId);
      if (!row) return null;
      return SuspensionProcessSqlAdapter.toConnectionStatusModel(row);
    } catch (error) {
      this.handleDatabaseError(error, 'findConnectionSuspensionStatus');
    }
  }

  async hasActiveSuspensionRequest(
    connectionId: string,
  ): Promise<string | null> {
    try {
      const rows = await this.databaseService.query<{
        numero_solicitud: string;
      }>(
        `SELECT numero_solicitud
         FROM tramites.solicitud
         WHERE id_tipo_solicitud = $1
           AND acometida_id = $2::varchar
           AND is_deleted = FALSE
           AND estado NOT IN ('SUMINISTRO_ACTIVO', 'ANULADA', 'COMPLETADA', 'RECHAZADA_TECNICA')
         ORDER BY created_at DESC
         LIMIT 1`,
        [SUSPENSION_REQUEST_TYPE_ID, connectionId],
      );
      return rows[0]?.numero_solicitud ?? null;
    } catch (error) {
      this.handleDatabaseError(error, 'hasActiveSuspensionRequest');
    }
  }

  async createAndSubmitSuspensionRequest(
    input: CreateSuspensionRequestPersistenceInput,
  ): Promise<CreateSuspensionRequestPersistenceOutput> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const internalUserId = await this.resolveInternalUserId(
            client,
            input.userId,
          );

          // 1. Insertar solicitud tipo 7 (SUSPENSION_SERVICIO) en tramites.solicitud
          const solicitudRows = await client.query<{
            id_solicitud: string;
            numero_solicitud: string;
          }>(
            `INSERT INTO tramites.solicitud (
               id_tipo_solicitud,
               id_cliente,
               id_usuario,
               acometida_id,
               tipo_persona,
               direccion,
               clave_catastral,
               canal_atencion_codigo,
               datos_adicionales
             ) VALUES (
               $1,
               $2::varchar,
               $3::uuid,
               $4::varchar,
               $5::varchar,
               $6,
               $7::varchar,
               $8::varchar,
               $9::jsonb
             )
             RETURNING id_solicitud, numero_solicitud`,
            [
              SUSPENSION_REQUEST_TYPE_ID,
              input.clientId,
              internalUserId,
              input.connectionId,
              input.personType,
              input.address,
              input.cadastralKey,
              input.channelCode,
              JSON.stringify(input.additionalData),
            ],
          );

          const solicitudId = solicitudRows[0].id_solicitud;
          const numeroSolicitud = solicitudRows[0].numero_solicitud;

          // 2. Asignar analista activo (autoasignación o round-robin seguro)
          let analystId: string | null = null;
          if (internalUserId) {
            const selfAnalyst = await client.query<{ usuario_id: string }>(
              `SELECT e.usuario_id
               FROM public.empleados e
               INNER JOIN public.usuarios u ON u.usuario_id = e.usuario_id
               WHERE e.usuario_id = $1::uuid
                 AND e.cargo_id IN (12, 14, 18, 19, 23)
                 AND e.estado_empleado_id = 1
                 AND u.activo = TRUE
               LIMIT 1`,
              [internalUserId],
            );
            analystId = selfAnalyst[0]?.usuario_id ?? null;
          }

          if (!analystId) {
            const roundRobinRows = await client.query<{ usuario_id: string }>(
              `SELECT e.usuario_id
               FROM public.empleados e
               INNER JOIN public.usuarios u ON u.usuario_id = e.usuario_id
               WHERE e.cargo_id IN (12, 14, 18, 19, 23)
                 AND e.estado_empleado_id = 1
                 AND u.activo = TRUE
               ORDER BY (
                 SELECT COUNT(*)
                 FROM tramites.solicitud s
                 WHERE s.id_analista = e.usuario_id
                   AND s.estado NOT IN ('SUMINISTRO_ACTIVO', 'ANULADA', 'RECHAZADA_TECNICA')
                   AND s.is_deleted = FALSE
               ) ASC,
               e.usuario_id ASC
               FOR UPDATE OF e SKIP LOCKED
               LIMIT 1`,
              [],
            );
            analystId = roundRobinRows[0]?.usuario_id ?? null;

            if (!analystId) {
              const fallbackRows = await client.query<{ usuario_id: string }>(
                `SELECT usuario_id FROM public.usuarios WHERE activo = TRUE ORDER BY created_at ASC LIMIT 1`,
                [],
              );
              analystId = fallbackRows[0]?.usuario_id ?? null;
            }
          }

          if (analystId) {
            await client.query(
              `UPDATE tramites.solicitud SET id_analista = $1::uuid WHERE id_solicitud = $2::uuid`,
              [analystId, solicitudId],
            );
          }

          // 3. Vincular documentos cargados en documents.relacion_solicitud
          let linkedCount = 0;
          for (const docId of input.documentIds) {
            if (!UUID_REGEX.test(docId)) continue;
            await client.query(
              `INSERT INTO documents.relacion_solicitud (documento_id, solicitud_id)
               VALUES ($1::uuid, $2::uuid)
               ON CONFLICT DO NOTHING`,
              [docId, solicitudId],
            );
            linkedCount += 1;
          }

          // 4. Transición formal DRAFT -> DOCS_SUBMITTED
          const actionUserId = await this.resolveValidActionUserId(
            client,
            input.userId,
            analystId,
          );

          await client.query(
            `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text)`,
            [
              solicitudId,
              SuspensionStatusEnum.DOCS_SUBMITTED,
              actionUserId,
              input.observation ||
                `Solicitud de suspensión ${input.suspensionType} ingresada: ${input.reason}`,
            ],
          );

          return {
            requestId: solicitudId,
            requestNumber: numeroSolicitud,
            status: SuspensionStatusEnum.DOCS_SUBMITTED,
            analystId,
            linkedDocumentsCount: linkedCount,
          };
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'createAndSubmitSuspensionRequest');
    }
  }

  async findSuspensionRequestSummary(
    requestId: string,
  ): Promise<SuspensionRequestModel | null> {
    try {
      const rows = await this.databaseService.query<SuspensionRequestSqlRow>(
        `${this.getRequestBaseSelectSql()}
         WHERE s.id_solicitud = $1::uuid
           AND s.is_deleted = FALSE
         LIMIT 1`,
        [requestId],
      );
      if (rows.length === 0) return null;
      return SuspensionProcessSqlAdapter.toRequestModel(rows[0]);
    } catch (error) {
      this.handleDatabaseError(error, 'findSuspensionRequestSummary');
    }
  }

  async findSuspensionRequestDetail(
    requestId: string,
  ): Promise<SuspensionRequestModel | null> {
    try {
      const requestRows =
        await this.databaseService.query<SuspensionRequestSqlRow>(
          `${this.getRequestBaseSelectSql()}
           WHERE s.id_solicitud = $1::uuid
             AND s.id_tipo_solicitud = $2
             AND s.is_deleted = FALSE
           LIMIT 1`,
          [requestId, SUSPENSION_REQUEST_TYPE_ID],
        );

      if (requestRows.length === 0) return null;

      const [docRows, historyRows, stepperRows] = await Promise.all([
        this.databaseService.query<SuspensionDocumentSqlRow>(
          this.getRequestDocumentsSql(),
          [requestId],
        ),
        this.databaseService.query<SuspensionRequestStatusHistorySqlRow>(
          `SELECT
             id_historial,
             estado_anterior,
             estado_nuevo,
             id_usuario_accion,
             comentario,
             COALESCE(fecha_cambio, created_at) AS fecha_cambio
           FROM tramites.solicitud_historial
           WHERE id_solicitud = $1::uuid
           ORDER BY COALESCE(fecha_cambio, created_at) ASC`,
          [requestId],
        ),
        this.databaseService.query<SuspensionRequestStepperSqlRow>(
          `SELECT
             orden_flujo,
             estado_codigo,
             etiqueta_personalizada,
             descripcion_paso,
             es_inicial,
             es_terminal,
             color,
             icono
           FROM tramites.v_stepper_estados_tramite
           WHERE id_tipo_solicitud = $1
           ORDER BY orden_flujo ASC`,
          [SUSPENSION_REQUEST_TYPE_ID],
        ),
      ]);

      return SuspensionProcessSqlAdapter.toRequestModel(
        requestRows[0],
        docRows.map((d) => SuspensionProcessSqlAdapter.toDocumentModel(d)),
        historyRows.map((h) =>
          SuspensionProcessSqlAdapter.toStatusHistoryItem(h),
        ),
        stepperRows.map((st) => SuspensionProcessSqlAdapter.toStepperItem(st)),
      );
    } catch (error) {
      this.handleDatabaseError(error, 'findSuspensionRequestDetail');
    }
  }

  async findDocumentsByRequestId(
    requestId: string,
  ): Promise<SuspensionDocumentModel[]> {
    try {
      const rows = await this.databaseService.query<SuspensionDocumentSqlRow>(
        this.getRequestDocumentsSql(),
        [requestId],
      );
      return rows.map((row) =>
        SuspensionProcessSqlAdapter.toDocumentModel(row),
      );
    } catch (error) {
      this.handleDatabaseError(error, 'findDocumentsByRequestId');
    }
  }

  async findDocumentTypeCodesByIds(documentIds: string[]): Promise<string[]> {
    const validUuids = documentIds.filter((id) => UUID_REGEX.test(id));
    if (validUuids.length === 0) return [];
    try {
      const rows = await this.databaseService.query<{ codigo: string }>(
        `SELECT td.codigo
         FROM documents.documento d
         INNER JOIN documents.tipo_documento td
           ON td.tipo_documento_id = d.tipo_documento_id
         WHERE d.documento_id = ANY($1::uuid[])
           AND d.deleted_at IS NULL`,
        [validUuids],
      );
      return rows.map((row) => row.codigo);
    } catch (error) {
      this.handleDatabaseError(error, 'findDocumentTypeCodesByIds');
    }
  }

  async validateDocumentsAndTransition(
    input: ValidateSuspensionDocumentsPersistenceInput,
  ): Promise<ValidatedSuspensionDocumentPersistenceOutput[]> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const validatedAt = new Date();
          const outputs: ValidatedSuspensionDocumentPersistenceOutput[] = [];

          for (const decision of input.decisions) {
            const isRejected =
              decision.validationStatus ===
              SuspensionDocumentValidationDecisionEnum.RECHAZADO;
            const rejectionReason = isRejected ? decision.observation : null;

            const auditPatch = {
              validado_por: input.validatorId,
              fecha_validacion: validatedAt.toISOString(),
              observacion_validacion: decision.observation,
            };

            const updatedRows = await client.query<{
              documento_id: string;
              estado: string;
              motivo_rechazo: string | null;
              updated_at: Date | string;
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
                decision.validationStatus,
                rejectionReason,
                JSON.stringify(auditPatch),
                decision.documentId,
              ],
            );

            if (updatedRows.length === 0) {
              throw new RpcException({
                statusCode: statusCode.NOT_FOUND,
                message: `Documento ${decision.documentId} no encontrado.`,
              });
            }

            outputs.push({
              documentId: updatedRows[0].documento_id,
              status: updatedRows[0].estado,
              rejectionReason: updatedRows[0].motivo_rechazo ?? null,
              validatedBy: input.validatorId,
              validatedAt: new Date(updatedRows[0].updated_at),
            });
          }

          await client.query(
            `UPDATE tramites.solicitud
             SET id_analista = COALESCE(id_analista, $1::uuid),
                 motivo_rechazo = CASE
                   WHEN $2::varchar = 'DOCS_APPROVED' THEN NULL
                   WHEN $3::text IS NOT NULL THEN $3::text
                   ELSE motivo_rechazo
                 END,
                 updated_at = NOW()
             WHERE id_solicitud = $4::uuid`,
            [
              UUID_REGEX.test(input.validatorId) ? input.validatorId : null,
              input.targetRequestStatus ?? '',
              input.rejectionSummary,
              input.requestId,
            ],
          );

          if (input.targetRequestStatus) {
            const actionUserId = await this.resolveValidActionUserId(
              client,
              input.validatorId,
              null,
            );
            await client.query(
              `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text, $5::jsonb)`,
              [
                input.requestId,
                input.targetRequestStatus,
                actionUserId,
                input.transitionComment ??
                  `Validación documental completada: ${input.targetRequestStatus}`,
                JSON.stringify({
                  validado_por: input.validatorId,
                  decisiones: input.decisions,
                }),
              ],
            );
          }

          return outputs;
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'validateDocumentsAndTransition');
    }
  }

  async resubmitRejectedDocuments(
    input: ResubmitSuspensionDocumentsPersistenceInput,
  ): Promise<ResubmitSuspensionDocumentsPersistenceOutput> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const reqRows = await client.query<{
            estado: string;
            id_analista: string | null;
          }>(
            `SELECT estado, id_analista
             FROM tramites.solicitud
             WHERE id_solicitud = $1::uuid
               AND is_deleted = FALSE
             FOR UPDATE`,
            [input.requestId],
          );

          if (reqRows.length === 0) {
            throw new RpcException({
              statusCode: statusCode.NOT_FOUND,
              message: `Solicitud ${input.requestId} no encontrada.`,
            });
          }

          const previousStatus = reqRows[0].estado;
          const analystId = reqRows[0].id_analista;
          const nowIso = new Date().toISOString();

          let replacedCount = 0;
          let addedCount = 0;

          for (const item of input.replacements) {
            if (!UUID_REGEX.test(item.newDocumentId)) {
              throw new RpcException({
                statusCode: statusCode.BAD_REQUEST,
                message: `Identificador de documento inválido: ${item.newDocumentId}`,
              });
            }

            if (item.replacedDocumentId) {
              await client.query(
                `UPDATE documents.documento
                 SET estado = 'EXPIRADO',
                     metadatos_extras = COALESCE(metadatos_extras, '{}'::jsonb) || $2::jsonb,
                     updated_at = NOW()
                 WHERE documento_id = $1::uuid
                   AND deleted_at IS NULL`,
                [
                  item.replacedDocumentId,
                  JSON.stringify({
                    reemplazado_por: item.newDocumentId,
                    fecha_reemplazo: nowIso,
                    reemplazado_por_usuario: input.userId,
                    solicitud_id: input.requestId,
                  }),
                ],
              );

              await client.query(
                `DELETE FROM documents.relacion_solicitud
                 WHERE solicitud_id = $1::uuid
                   AND documento_id = $2::uuid`,
                [input.requestId, item.replacedDocumentId],
              );
              replacedCount += 1;
            } else {
              addedCount += 1;
            }

            await client.query(
              `UPDATE documents.documento
               SET estado = 'CARGADO',
                   motivo_rechazo = NULL,
                   metadatos_extras = COALESCE(metadatos_extras, '{}'::jsonb) || $2::jsonb,
                   updated_at = NOW()
               WHERE documento_id = $1::uuid
                 AND deleted_at IS NULL`,
              [
                item.newDocumentId,
                JSON.stringify({
                  es_subsanacion: true,
                  reemplaza_a: item.replacedDocumentId,
                  fecha_subsanacion: nowIso,
                  subsanado_por: input.userId,
                  observacion_subsanacion: input.observation,
                }),
              ],
            );

            await client.query(
              `INSERT INTO documents.relacion_solicitud (documento_id, solicitud_id)
               VALUES ($1::uuid, $2::uuid)
               ON CONFLICT (documento_id) DO UPDATE
               SET solicitud_id = EXCLUDED.solicitud_id`,
              [item.newDocumentId, input.requestId],
            );
          }

          const activeDocRows = await client.query<SuspensionDocumentSqlRow>(
            this.getRequestDocumentsSql(),
            [input.requestId],
          );
          const activeDocuments = activeDocRows.map((row) =>
            SuspensionProcessSqlAdapter.toDocumentModel(row),
          );
          const remainingRejectedCount = activeDocuments.filter(
            (doc) => doc.status === SuspensionDocumentStorageStatusEnum.RECHAZADO,
          ).length;

          let newStatus = previousStatus;
          let transitionedToSubmitted = false;

          if (remainingRejectedCount === 0) {
            const actionUserId = await this.resolveValidActionUserId(
              client,
              input.userId,
              analystId,
            );

            await client.query(
              `UPDATE tramites.solicitud
               SET motivo_rechazo = NULL,
                   updated_at = NOW()
               WHERE id_solicitud = $1::uuid`,
              [input.requestId],
            );

            await client.query(
              `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text, $5::jsonb)`,
              [
                input.requestId,
                SuspensionStatusEnum.DOCS_SUBMITTED,
                actionUserId,
                input.observation ||
                  'Documentación corregida y reenviada para nueva validación',
                JSON.stringify({
                  subsanacion: true,
                  reemplazos: input.replacements,
                }),
              ],
            );

            newStatus = SuspensionStatusEnum.DOCS_SUBMITTED;
            transitionedToSubmitted = true;
          }

          return {
            requestId: input.requestId,
            previousStatus,
            newStatus,
            transitionedToSubmitted,
            replacedCount,
            addedCount,
            remainingRejectedCount,
            activeDocuments,
          };
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'resubmitRejectedDocuments');
    }
  }

  async attachPaymentReceipt(
    input: AttachSuspensionPaymentReceiptPersistenceInput,
  ): Promise<AttachSuspensionPaymentReceiptPersistenceOutput> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const reqRows = await client.query<{
            estado: string;
            id_analista: string | null;
          }>(
            `SELECT estado, id_analista
             FROM tramites.solicitud
             WHERE id_solicitud = $1::uuid
               AND is_deleted = FALSE
             FOR UPDATE`,
            [input.requestId],
          );

          if (reqRows.length === 0) {
            throw new RpcException({
              statusCode: statusCode.NOT_FOUND,
              message: `Solicitud ${input.requestId} no encontrada.`,
            });
          }

          const currentStatus = reqRows[0].estado;
          const analystId = reqRows[0].id_analista;
          const nowIso = new Date().toISOString();

          let replacedPreviousReceipt = false;
          for (const prevDocId of input.previousReceiptDocumentIds) {
            if (!UUID_REGEX.test(prevDocId)) continue;
            await client.query(
              `UPDATE documents.documento
               SET estado = 'EXPIRADO',
                   metadatos_extras = COALESCE(metadatos_extras, '{}'::jsonb) || $2::jsonb,
                   updated_at = NOW()
               WHERE documento_id = $1::uuid
                 AND deleted_at IS NULL`,
              [
                prevDocId,
                JSON.stringify({
                  reemplazado_por: input.newDocumentId,
                  fecha_reemplazo: nowIso,
                  reemplazado_por_usuario: input.userId,
                  solicitud_id: input.requestId,
                }),
              ],
            );
            await client.query(
              `DELETE FROM documents.relacion_solicitud
               WHERE solicitud_id = $1::uuid
                 AND documento_id = $2::uuid`,
              [input.requestId, prevDocId],
            );
            replacedPreviousReceipt = true;
          }

          await client.query(
            `UPDATE documents.documento
             SET estado = 'CARGADO',
                 motivo_rechazo = NULL,
                 metadatos_extras = COALESCE(metadatos_extras, '{}'::jsonb) || $2::jsonb,
                 updated_at = NOW()
             WHERE documento_id = $1::uuid
               AND deleted_at IS NULL`,
            [
              input.newDocumentId,
              JSON.stringify({
                es_comprobante_pago: true,
                solicitud_id: input.requestId,
                subido_por: input.userId,
                fecha_carga_comprobante: nowIso,
                referencia_pago: input.paymentReference,
                observacion_carga: input.observation,
                reemplaza_a: input.previousReceiptDocumentIds[0] ?? null,
              }),
            ],
          );

          await client.query(
            `INSERT INTO documents.relacion_solicitud (documento_id, solicitud_id)
             VALUES ($1::uuid, $2::uuid)
             ON CONFLICT (documento_id) DO UPDATE
             SET solicitud_id = EXCLUDED.solicitud_id`,
            [input.newDocumentId, input.requestId],
          );

          const requestPatch: Record<string, unknown> = {
            comprobante_pago_documento_id: input.newDocumentId,
            comprobante_pago_estado: 'CARGADO',
            comprobante_pago_motivo_rechazo: null,
            comprobante_pago_subido_en: nowIso,
            comprobante_pago_subido_por: input.userId,
          };
          if (input.paymentReference) {
            requestPatch.referencia_pago = input.paymentReference;
          }
          if (input.observation) {
            requestPatch.comprobante_pago_observacion = input.observation;
          }

          await client.query(
            `UPDATE tramites.solicitud
             SET datos_adicionales = COALESCE(datos_adicionales, '{}'::jsonb) || $2::jsonb,
                 updated_at = NOW()
             WHERE id_solicitud = $1::uuid`,
            [input.requestId, JSON.stringify(requestPatch)],
          );

          const actionUserId = await this.resolveValidActionUserId(
            client,
            input.userId,
            analystId,
          );
          const commentParts = [
            replacedPreviousReceipt
              ? 'Nuevo comprobante de tasa de suspensión ($25.00) cargado'
              : 'Comprobante de tasa de suspensión ($25.00) adjuntado para verificación',
          ];
          if (input.paymentReference) {
            commentParts.push(`Ref: ${input.paymentReference}`);
          }
          if (input.observation) {
            commentParts.push(input.observation);
          }

          await client.query(
            `INSERT INTO tramites.solicitud_historial (
               id_solicitud, estado_anterior, estado_nuevo, id_usuario_accion,
               comentario, datos_extra, fecha_cambio
             ) VALUES ($1::uuid, $2::varchar, $2::varchar, $3::uuid, $4::text, $5::jsonb, NOW())`,
            [
              input.requestId,
              currentStatus,
              actionUserId,
              commentParts.join(' · '),
              JSON.stringify({
                accion: 'CARGA_COMPROBANTE_TASA_SUSPENSION',
                documento_id: input.newDocumentId,
                referencia_pago: input.paymentReference,
              }),
            ],
          );

          const activeDocRows = await client.query<SuspensionDocumentSqlRow>(
            this.getRequestDocumentsSql(),
            [input.requestId],
          );
          const activeDocuments = activeDocRows.map((row) =>
            SuspensionProcessSqlAdapter.toDocumentModel(row),
          );
          const receiptDocument = activeDocuments.find(
            (doc) => doc.documentId === input.newDocumentId,
          );

          if (!receiptDocument) {
            throw new RpcException({
              statusCode: statusCode.INTERNAL_SERVER_ERROR,
              message:
                'El comprobante fue guardado pero no pudo recuperarse del expediente activo.',
            });
          }

          return {
            requestId: input.requestId,
            status: currentStatus,
            paymentReference: input.paymentReference,
            replacedPreviousReceipt,
            receiptDocument,
            activeDocuments,
          };
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'attachPaymentReceipt');
    }
  }

  async validatePaymentReceiptAndTransition(
    input: ValidateSuspensionPaymentReceiptPersistenceInput,
  ): Promise<ValidateSuspensionPaymentReceiptPersistenceOutput> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const reqRows = await client.query<{
            estado: string;
            id_analista: string | null;
            datos_adicionales: Record<string, unknown> | null;
          }>(
            `SELECT estado, id_analista, datos_adicionales
             FROM tramites.solicitud
             WHERE id_solicitud = $1::uuid
               AND is_deleted = FALSE
             FOR UPDATE`,
            [input.requestId],
          );

          if (reqRows.length === 0) {
            throw new RpcException({
              statusCode: statusCode.NOT_FOUND,
              message: `Solicitud ${input.requestId} no encontrada.`,
            });
          }

          const previousStatus = reqRows[0].estado;
          const analystId = reqRows[0].id_analista;
          const existingRef =
            typeof reqRows[0].datos_adicionales?.['referencia_pago'] ===
            'string'
              ? (reqRows[0].datos_adicionales['referencia_pago'] as string)
              : null;
          const resolvedReference = input.paymentReference || existingRef;
          const isApproved =
            input.decision ===
            SuspensionDocumentValidationDecisionEnum.APROBADO;
          const rejectionReason = isApproved ? null : input.observation;
          const nowIso = new Date().toISOString();

          await client.query(
            `UPDATE documents.documento
             SET estado = $1::varchar,
                 motivo_rechazo = $2::text,
                 metadatos_extras = COALESCE(metadatos_extras, '{}'::jsonb) || $3::jsonb,
                 updated_at = NOW()
             WHERE documento_id = $4::uuid
               AND deleted_at IS NULL`,
            [
              input.decision,
              rejectionReason,
              JSON.stringify({
                validado_por: input.validatorId,
                fecha_validacion: nowIso,
                observacion_validacion: input.observation,
                referencia_pago_verificada: resolvedReference,
              }),
              input.documentId,
            ],
          );

          const requestPatch: Record<string, unknown> = {
            comprobante_pago_documento_id: input.documentId,
            comprobante_pago_estado: input.decision,
            comprobante_pago_motivo_rechazo: rejectionReason,
            comprobante_pago_validado_por: input.validatorId,
            comprobante_pago_validado_en: nowIso,
          };
          if (resolvedReference) {
            requestPatch.referencia_pago = resolvedReference;
          }

          await client.query(
            `UPDATE tramites.solicitud
             SET id_analista = COALESCE(id_analista, $2::uuid),
                 datos_adicionales = COALESCE(datos_adicionales, '{}'::jsonb) || $3::jsonb,
                 updated_at = NOW()
             WHERE id_solicitud = $1::uuid`,
            [
              input.requestId,
              UUID_REGEX.test(input.validatorId) ? input.validatorId : null,
              JSON.stringify(requestPatch),
            ],
          );

          const actionUserId = await this.resolveValidActionUserId(
            client,
            input.validatorId,
            analystId,
          );

          let newStatus = previousStatus;

          if (isApproved) {
            const approveComment =
              input.observation ||
              (resolvedReference
                ? `Comprobante de tasa de suspensión aprobado (Ref: ${resolvedReference})`
                : 'Comprobante de tasa de suspensión ($25.00) verificado y aprobado');

            await client.query(
              `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text, $5::jsonb)`,
              [
                input.requestId,
                SuspensionStatusEnum.PAGO_CONFIRMADO,
                actionUserId,
                approveComment,
                JSON.stringify({
                  accion: 'VALIDACION_COMPROBANTE_TASA_SUSPENSION',
                  decision: 'APROBADO',
                  documento_id: input.documentId,
                  referencia_pago: resolvedReference,
                }),
              ],
            );
            newStatus = SuspensionStatusEnum.PAGO_CONFIRMADO;
          } else {
            await client.query(
              `INSERT INTO tramites.solicitud_historial (
                 id_solicitud, estado_anterior, estado_nuevo, id_usuario_accion,
                 comentario, datos_extra, fecha_cambio
               ) VALUES ($1::uuid, $2::varchar, $2::varchar, $3::uuid, $4::text, $5::jsonb, NOW())`,
              [
                input.requestId,
                previousStatus,
                actionUserId,
                `Comprobante de tasa rechazado: ${rejectionReason}`,
                JSON.stringify({
                  accion: 'VALIDACION_COMPROBANTE_TASA_SUSPENSION',
                  decision: 'RECHAZADO',
                  documento_id: input.documentId,
                  motivo_rechazo: rejectionReason,
                }),
              ],
            );
          }

          const activeDocRows = await client.query<SuspensionDocumentSqlRow>(
            this.getRequestDocumentsSql(),
            [input.requestId],
          );
          const activeDocuments = activeDocRows.map((row) =>
            SuspensionProcessSqlAdapter.toDocumentModel(row),
          );
          const receiptDocument = activeDocuments.find(
            (doc) => doc.documentId === input.documentId,
          );

          if (!receiptDocument) {
            throw new RpcException({
              statusCode: statusCode.INTERNAL_SERVER_ERROR,
              message:
                'El comprobante fue validado pero no pudo recuperarse del expediente activo.',
            });
          }

          return {
            requestId: input.requestId,
            previousStatus,
            newStatus,
            paymentConfirmed: isApproved,
            paymentReference: resolvedReference,
            rejectionReason,
            receiptDocument,
            activeDocuments,
          };
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'validatePaymentReceiptAndTransition');
    }
  }

  async issueCutWorkOrder(
    input: IssueSuspensionCutOrderPersistenceInput,
  ): Promise<IssueSuspensionCutOrderPersistenceOutput> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const reqRows = await client.query<{
            numero_solicitud: string;
            estado: string;
            id_cliente: string;
            clave_catastral: string | null;
            acometida_id: string | null;
            direccion: string | null;
            id_analista: string | null;
            datos_adicionales: Record<string, unknown> | null;
          }>(
            `SELECT
               numero_solicitud,
               estado,
               id_cliente,
               clave_catastral,
               acometida_id,
               direccion,
               id_analista,
               datos_adicionales
             FROM tramites.solicitud
             WHERE id_solicitud = $1::uuid
               AND is_deleted = FALSE
             FOR UPDATE`,
            [input.requestId],
          );

          if (reqRows.length === 0) {
            throw new RpcException({
              statusCode: statusCode.NOT_FOUND,
              message: `Solicitud ${input.requestId} no encontrada.`,
            });
          }

          const req = reqRows[0];
          const existingCode = req.datos_adicionales?.['orden_trabajo_codigo'];
          if (typeof existingCode === 'string' && existingCode.trim().length > 0) {
            throw new RpcException({
              statusCode: statusCode.BAD_REQUEST,
              message: `La solicitud ${req.numero_solicitud} ya cuenta con la Orden de Trabajo ${existingCode.trim()}.`,
            });
          }

          const creatorUserId = await this.resolveValidActionUserId(
            client,
            input.creatorId,
            req.id_analista,
          );
          const nowIso = new Date().toISOString();
          const tipoSuspension =
            typeof req.datos_adicionales?.['tipo_suspension'] === 'string'
              ? req.datos_adicionales['tipo_suspension']
              : 'TEMPORAL';

          // 1. Generar Orden de Trabajo real en `work_orders.orden_trabajo`
          //    codigo_orden lo genera automáticamente el trigger `trg_generar_codigo_orden`.
          const otMetadata = {
            descripcion: input.description,
            scheduled_date: input.scheduledDate,
            module: 'connection.suspension-process',
            tipo_suspension: tipoSuspension,
            acometida_id: req.acometida_id,
            solicitud_id: input.requestId,
            numero_solicitud: req.numero_solicitud,
          };

          const otRows = await client.query<{
            id_orden_trabajo: string;
            codigo_orden: string;
            estado: string;
          }>(
            `INSERT INTO work_orders.orden_trabajo (
               origen,
               id_entidad_origen,
               codigo_entidad_origen,
               id_tipo_trabajo,
               id_prioridad,
               id_cliente,
               clave_catastral,
               estado,
               direccion,
               descripcion,
               metadata,
               created_by,
               usuario_asignado,
               usuario_asignacion,
               fecha_asignacion
             ) VALUES (
               'SOLICITUD',
               $1::uuid,
               $2::varchar,
               $3::integer,
               $4::integer,
               $5::varchar,
               $6::varchar,
               CASE WHEN $11::uuid IS NOT NULL THEN 'ASIGNADA' ELSE 'NOTIFICADA' END,
               $7::text,
               $8::text,
               $9::jsonb,
               $10::uuid,
               $11::uuid,
               CASE WHEN $11::uuid IS NOT NULL THEN $10::uuid ELSE NULL END,
               CASE WHEN $11::uuid IS NOT NULL THEN NOW() ELSE NULL END
             )
             RETURNING id_orden_trabajo, codigo_orden, estado`,
            [
              input.requestId,
              req.numero_solicitud,
              input.workTypeId,
              input.priorityId,
              req.id_cliente,
              req.clave_catastral ?? req.acometida_id,
              req.direccion ?? 'Dirección registrada en solicitud',
              input.description,
              JSON.stringify(otMetadata),
              creatorUserId,
              input.technicianId,
            ],
          );

          const workOrderId = otRows[0].id_orden_trabajo;
          const workOrderCode = otRows[0].codigo_orden;
          const workOrderStatus = otRows[0].estado;

          // 2. Registrar asignación oficial de trabajador responsable si se asignó técnico
          if (input.technicianId) {
            await client.query(`SAVEPOINT sp_suspension_assign_worker`);
            try {
              await client.query(
                `INSERT INTO work_orders.asignacion_trabajador_orden (
                   id_orden_trabajo,
                   id_trabajador,
                   es_responsable,
                   created_by
                 ) VALUES ($1::uuid, $2::uuid, TRUE, $3::uuid)`,
                [workOrderId, input.technicianId, creatorUserId],
              );
              await client.query(`RELEASE SAVEPOINT sp_suspension_assign_worker`);
            } catch {
              await client.query(
                `ROLLBACK TO SAVEPOINT sp_suspension_assign_worker`,
              );
            }
          }

          // 3. Vincular OT con la solicitud en `tramites.solicitud_orden_trabajo`
          //    Nota: `acometidas.cat_tipo_orden` admite ('INSPECCION', 'INSTALACION').
          await client.query(
            `INSERT INTO tramites.solicitud_orden_trabajo (
               id_solicitud,
               id_orden_trabajo,
               tipo_orden,
               numero_orden
             ) VALUES ($1::uuid, $2::uuid, 'INSTALACION', $3::varchar)`,
            [input.requestId, workOrderId, workOrderCode],
          );

          // 4. Persistir metadatos trazables de la OT en `datos_adicionales`
          const requestPatch: Record<string, unknown> = {
            orden_trabajo_id: workOrderId,
            orden_trabajo_codigo: workOrderCode,
            orden_trabajo_estado: workOrderStatus,
            orden_trabajo_tipo_id: input.workTypeId,
            orden_trabajo_tipo: input.workTypeName,
            orden_trabajo_prioridad_id: input.priorityId,
            tecnico_asignado_id: input.technicianId,
            fecha_programada_corte: input.scheduledDate,
            orden_trabajo_emitida_en: nowIso,
            orden_trabajo_emitida_por: input.creatorId,
          };

          await client.query(
            `UPDATE tramites.solicitud
             SET datos_adicionales = COALESCE(datos_adicionales, '{}'::jsonb) || $2::jsonb,
                 updated_at = NOW()
             WHERE id_solicitud = $1::uuid`,
            [input.requestId, JSON.stringify(requestPatch)],
          );

          // 5. Avanzar el trámite a OT_INSTALACION_EMITIDA (Orden de Corte a Cuadrilla Emitida)
          const transitionComment = `Orden de Trabajo ${workOrderCode} (${input.workTypeName}) emitida${input.scheduledDate ? ` · Programada: ${input.scheduledDate}` : ''}`;

          await client.query(
            `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text, $5::jsonb)`,
            [
              input.requestId,
              SuspensionStatusEnum.OT_INSTALACION_EMITIDA,
              creatorUserId,
              transitionComment,
              JSON.stringify(requestPatch),
            ],
          );

          return {
            requestId: input.requestId,
            requestNumber: req.numero_solicitud,
            workOrderId,
            workOrderCode,
            workOrderStatus,
            workTypeId: input.workTypeId,
            workTypeName: input.workTypeName,
            priorityId: input.priorityId,
            technicianId: input.technicianId,
            scheduledDate: input.scheduledDate,
            previousStatus: req.estado,
            newStatus: SuspensionStatusEnum.OT_INSTALACION_EMITIDA,
          };
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'issueCutWorkOrder');
    }
  }

  async attachFieldEvidence(
    input: AttachSuspensionFieldEvidencePersistenceInput,
  ): Promise<AttachSuspensionFieldEvidencePersistenceOutput> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const reqRows = await client.query<{
            estado: string;
            id_analista: string | null;
          }>(
            `SELECT estado, id_analista
             FROM tramites.solicitud
             WHERE id_solicitud = $1::uuid
               AND is_deleted = FALSE
             FOR UPDATE`,
            [input.requestId],
          );

          if (reqRows.length === 0) {
            throw new RpcException({
              statusCode: statusCode.NOT_FOUND,
              message: `Solicitud ${input.requestId} no encontrada.`,
            });
          }

          const previousStatus = reqRows[0].estado;
          const analystId = reqRows[0].id_analista;
          const nowIso = new Date().toISOString();

          await client.query(
            `UPDATE documents.documento
             SET estado = 'APROBADO',
                 motivo_rechazo = NULL,
                 metadatos_extras = COALESCE(metadatos_extras, '{}'::jsonb) || $2::jsonb,
                 updated_at = NOW()
             WHERE documento_id = $1::uuid
               AND deleted_at IS NULL`,
            [
              input.documentId,
              JSON.stringify({
                es_evidencia_campo_suspension: true,
                solicitud_id: input.requestId,
                subido_por: input.userId,
                fecha_evidencia: nowIso,
                numero_sello: input.sealNumber,
                lectura_corte: input.cutoffReading,
                observacion_campo: input.observation,
              }),
            ],
          );

          await client.query(
            `INSERT INTO documents.relacion_solicitud (documento_id, solicitud_id)
             VALUES ($1::uuid, $2::uuid)
             ON CONFLICT (documento_id) DO UPDATE
             SET solicitud_id = EXCLUDED.solicitud_id`,
            [input.documentId, input.requestId],
          );

          const patch: Record<string, unknown> = {
            evidencia_suspension_documento_id: input.documentId,
            evidencia_suspension_fecha: nowIso,
          };
          if (input.sealNumber) patch.numero_sello = input.sealNumber;
          if (input.cutoffReading !== null && input.cutoffReading !== undefined) {
            patch.lectura_corte = input.cutoffReading;
          }
          if (input.observation) patch.observacion_campo = input.observation;

          await client.query(
            `UPDATE tramites.solicitud
             SET datos_adicionales = COALESCE(datos_adicionales, '{}'::jsonb) || $2::jsonb,
                 updated_at = NOW()
             WHERE id_solicitud = $1::uuid`,
            [input.requestId, JSON.stringify(patch)],
          );

          const actionUserId = await this.resolveValidActionUserId(
            client,
            input.userId,
            analystId,
          );

          const commentParts = [
            'Acta / fotografía de suspensión en campo registrada',
          ];
          if (input.sealNumber) commentParts.push(`Sello: ${input.sealNumber}`);
          if (input.cutoffReading !== null && input.cutoffReading !== undefined) {
            commentParts.push(`Lectura corte: ${input.cutoffReading} m³`);
          }
          if (input.observation) commentParts.push(input.observation);

          let newStatus = previousStatus;
          let transitionedToCompleted = false;

          if (
            input.markFieldCompleted &&
            previousStatus !== SuspensionStatusEnum.INSTALACION_COMPLETADA
          ) {
            await client.query(
              `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text, $5::jsonb)`,
              [
                input.requestId,
                SuspensionStatusEnum.INSTALACION_COMPLETADA,
                actionUserId,
                commentParts.join(' · '),
                JSON.stringify({
                  accion: 'EVIDENCIA_CAMPO_SUSPENSION',
                  documento_id: input.documentId,
                  numero_sello: input.sealNumber,
                  lectura_corte: input.cutoffReading,
                }),
              ],
            );
            newStatus = SuspensionStatusEnum.INSTALACION_COMPLETADA;
            transitionedToCompleted = true;
          } else {
            await client.query(
              `INSERT INTO tramites.solicitud_historial (
                 id_solicitud, estado_anterior, estado_nuevo, id_usuario_accion,
                 comentario, datos_extra, fecha_cambio
               ) VALUES ($1::uuid, $2::varchar, $2::varchar, $3::uuid, $4::text, $5::jsonb, NOW())`,
              [
                input.requestId,
                previousStatus,
                actionUserId,
                commentParts.join(' · '),
                JSON.stringify({
                  accion: 'EVIDENCIA_CAMPO_SUSPENSION',
                  documento_id: input.documentId,
                  numero_sello: input.sealNumber,
                  lectura_corte: input.cutoffReading,
                }),
              ],
            );
          }

          const activeDocRows = await client.query<SuspensionDocumentSqlRow>(
            this.getRequestDocumentsSql(),
            [input.requestId],
          );
          const activeDocuments = activeDocRows.map((row) =>
            SuspensionProcessSqlAdapter.toDocumentModel(row),
          );
          const evidenceDocument = activeDocuments.find(
            (doc) => doc.documentId === input.documentId,
          );

          if (!evidenceDocument) {
            throw new RpcException({
              statusCode: statusCode.INTERNAL_SERVER_ERROR,
              message:
                'La evidencia de campo fue guardada pero no pudo recuperarse del expediente activo.',
            });
          }

          return {
            requestId: input.requestId,
            previousStatus,
            newStatus,
            transitionedToCompleted,
            evidenceDocument,
            activeDocuments,
          };
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'attachFieldEvidence');
    }
  }

  async advanceSuspensionStatus(
    input: AdvanceSuspensionStatusPersistenceInput,
  ): Promise<void> {
    try {
      await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const patch: Record<string, unknown> = { ...(input.extraData ?? {}) };
          if (input.targetStatus === SuspensionStatusEnum.PAGO_PENDIENTE) {
            if (input.paymentReference) {
              patch.orden_pago_referencia = input.paymentReference;
            }
            patch.comprobante_pago_documento_id = null;
            patch.comprobante_pago_estado = 'PENDIENTE_CARGA';
            patch.comprobante_pago_motivo_rechazo = null;
          } else if (input.paymentReference) {
            patch.referencia_pago = input.paymentReference;
          }
          if (input.sealNumber) {
            patch.numero_sello = input.sealNumber;
          }
          if (
            input.cutoffReading !== undefined &&
            input.cutoffReading !== null
          ) {
            patch.lectura_corte = input.cutoffReading;
          }

          if (Object.keys(patch).length > 0 || input.rejectionReason) {
            await client.query(
              `UPDATE tramites.solicitud
               SET datos_adicionales = COALESCE(datos_adicionales, '{}'::jsonb) || $2::jsonb,
                   motivo_rechazo = COALESCE($3::text, motivo_rechazo),
                   updated_at = NOW()
               WHERE id_solicitud = $1::uuid`,
              [
                input.requestId,
                JSON.stringify(patch),
                input.rejectionReason ?? null,
              ],
            );
          }

          const actionUserId = await this.resolveValidActionUserId(
            client,
            input.userId,
            null,
          );

          // Al llegar a SUMINISTRO_ACTIVO dispara `trg_tramite_suspension_completado` -> `fn_suspender_servicio_acometida`
          await client.query(
            `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text, $5::jsonb)`,
            [
              input.requestId,
              input.targetStatus,
              actionUserId,
              input.comment,
              Object.keys(patch).length > 0 ? JSON.stringify(patch) : null,
            ],
          );

          // Sincronizar estado terminal de la OT vinculada (best-effort dentro de SAVEPOINT)
          if (
            input.targetStatus === SuspensionStatusEnum.SUMINISTRO_ACTIVO ||
            input.targetStatus === SuspensionStatusEnum.ANULADA
          ) {
            const linkedRows = await client.query<{
              id_orden_trabajo: string;
            }>(
              `SELECT id_orden_trabajo
               FROM tramites.solicitud_orden_trabajo
               WHERE id_solicitud = $1::uuid
               ORDER BY created_at DESC
               LIMIT 1`,
              [input.requestId],
            );
            const linkedWorkOrderId = linkedRows[0]?.id_orden_trabajo;
            if (linkedWorkOrderId) {
              const targetOtStatus =
                input.targetStatus === SuspensionStatusEnum.SUMINISTRO_ACTIVO
                  ? 'COMPLETADA'
                  : 'CANCELADA';
              await client.query(`SAVEPOINT sp_sync_suspension_ot_terminal`);
              try {
                await client.query(
                  `UPDATE work_orders.orden_trabajo
                   SET estado = $2::varchar,
                       fecha_completada = CASE WHEN $2::varchar = 'COMPLETADA' THEN COALESCE(fecha_completada, NOW()) ELSE fecha_completada END,
                       updated_at = NOW()
                   WHERE id_orden_trabajo = $1::uuid
                     AND estado NOT IN ('COMPLETADA', 'CANCELADA', 'INSTALACION_COMPLETADA', 'INSPECCION_COMPLETADA')`,
                  [linkedWorkOrderId, targetOtStatus],
                );
                await client.query(
                  `RELEASE SAVEPOINT sp_sync_suspension_ot_terminal`,
                );
              } catch {
                await client.query(
                  `ROLLBACK TO SAVEPOINT sp_sync_suspension_ot_terminal`,
                );
              }
            }
          }
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'advanceSuspensionStatus');
    }
  }

  async executeDirectSuspension(
    input: ExecuteDirectSuspensionPersistenceInput,
  ): Promise<number> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const internalUserId = await this.resolveInternalUserId(
            client,
            input.userId,
          );

          const rows = await client.query<{ historial_id: string | number }>(
            `SELECT public.fn_suspender_servicio_acometida(
               p_acometida_id := $1::varchar,
               p_tipo_suspension := $2::varchar,
               p_usuario_id := $3::uuid,
               p_numero_tramite := $4::varchar,
               p_motivo := $5::text,
               p_observaciones := $6::text,
               p_id_solicitud := $7::uuid,
               p_documento_id := $8::uuid,
               p_fecha_efectiva := COALESCE($9::timestamptz, NOW())
             ) AS historial_id`,
            [
              input.connectionId,
              input.suspensionType,
              internalUserId,
              input.procedureNumber,
              input.reason,
              input.observations,
              input.requestId && UUID_REGEX.test(input.requestId)
                ? input.requestId
                : null,
              input.documentId && UUID_REGEX.test(input.documentId)
                ? input.documentId
                : null,
              input.effectiveDate ? input.effectiveDate.toISOString() : null,
            ],
          );

          return Number(rows[0].historial_id);
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'executeDirectSuspension');
    }
  }

  async listSuspensionRequests(
    criteria: ListSuspensionRequestsCriteria,
  ): Promise<{ items: SuspensionRequestModel[]; total: number }> {
    try {
      const conditions: string[] = [
        's.id_tipo_solicitud = $1',
        's.is_deleted = FALSE',
      ];
      const params: Array<string | number> = [SUSPENSION_REQUEST_TYPE_ID];

      if (criteria.status) {
        params.push(criteria.status.toUpperCase());
        conditions.push(`s.estado = $${params.length}::varchar`);
      }
      if (criteria.suspensionType) {
        params.push(criteria.suspensionType.toUpperCase());
        conditions.push(
          `UPPER(COALESCE(s.datos_adicionales->>'tipo_suspension', 'TEMPORAL')) = $${params.length}::varchar`,
        );
      }
      if (criteria.connectionId) {
        params.push(criteria.connectionId);
        conditions.push(`s.acometida_id = $${params.length}::varchar`);
      }
      if (criteria.clientId) {
        params.push(criteria.clientId);
        conditions.push(`s.id_cliente = $${params.length}::varchar`);
      }
      if (criteria.analystId && UUID_REGEX.test(criteria.analystId)) {
        params.push(criteria.analystId);
        conditions.push(`s.id_analista = $${params.length}::uuid`);
      }

      const whereClause = conditions.join(' AND ');

      const countRows = await this.databaseService.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM tramites.solicitud s WHERE ${whereClause}`,
        params,
      );
      const total = Number(countRows[0]?.total ?? 0);

      const listParams: Array<string | number> = [
        ...params,
        criteria.limit,
        criteria.offset,
      ];
      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;

      const rows = await this.databaseService.query<SuspensionRequestSqlRow>(
        `${this.getRequestBaseSelectSql()}
         WHERE ${whereClause}
         ORDER BY s.created_at DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        listParams,
      );

      return {
        items: rows.map((r) => SuspensionProcessSqlAdapter.toRequestModel(r)),
        total,
      };
    } catch (error) {
      this.handleDatabaseError(error, 'listSuspensionRequests');
    }
  }

  async findSuspensionHistory(
    criteria: ListSuspensionHistoryCriteria,
  ): Promise<{ items: SuspensionHistoryEntryModel[]; total: number }> {
    try {
      const conditions: string[] = [
        `aeh.estado_nuevo_id IN (${SUSPENSION_STATE_IDS.SUSPENDIDA_VOLUNTARIA}, ${SUSPENSION_STATE_IDS.RETIRADA}, ${SUSPENSION_STATE_IDS.CLAUSURADA})`,
      ];
      const params: Array<string | number> = [];

      if (criteria.connectionId) {
        params.push(criteria.connectionId);
        conditions.push(`aeh.acometida_id = $${params.length}::varchar`);
      }
      if (criteria.clientId) {
        params.push(criteria.clientId);
        conditions.push(`a.cliente_id = $${params.length}::varchar`);
      }
      if (criteria.suspensionType === 'TEMPORAL') {
        conditions.push(
          `aeh.estado_nuevo_id = ${SUSPENSION_STATE_IDS.SUSPENDIDA_VOLUNTARIA}`,
        );
      } else if (criteria.suspensionType === 'DEFINITIVA') {
        conditions.push(
          `aeh.estado_nuevo_id IN (${SUSPENSION_STATE_IDS.RETIRADA}, ${SUSPENSION_STATE_IDS.CLAUSURADA})`,
        );
      }

      const whereClause = conditions.join(' AND ');

      const countRows = await this.databaseService.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM acometidas.acometida_estado_historial aeh
         INNER JOIN public.acometida a ON a.acometida_id = aeh.acometida_id
         WHERE ${whereClause}`,
        params,
      );
      const total = Number(countRows[0]?.total ?? 0);

      const listParams: Array<string | number> = [
        ...params,
        criteria.limit,
        criteria.offset,
      ];
      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;

      const rows =
        await this.databaseService.query<SuspensionHistoryEntrySqlRow>(
          `${this.getSuspensionHistorySelectSql()}
           WHERE ${whereClause}
           ORDER BY aeh.fecha_efectiva DESC, aeh.historial_id DESC
           LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
          listParams,
        );

      return {
        items: rows.map((row) =>
          SuspensionProcessSqlAdapter.toHistoryEntryModel(row),
        ),
        total,
      };
    } catch (error) {
      this.handleDatabaseError(error, 'findSuspensionHistory');
    }
  }

  async findSuspensionHistoryById(
    historyId: number,
  ): Promise<SuspensionHistoryEntryModel | null> {
    try {
      const rows =
        await this.databaseService.query<SuspensionHistoryEntrySqlRow>(
          `${this.getSuspensionHistorySelectSql()}
           WHERE aeh.historial_id = $1::bigint
           LIMIT 1`,
          [historyId],
        );
      if (rows.length === 0) return null;
      return SuspensionProcessSqlAdapter.toHistoryEntryModel(rows[0]);
    } catch (error) {
      this.handleDatabaseError(error, 'findSuspensionHistoryById');
    }
  }

  async findLatestSuspensionHistoryByConnectionId(
    connectionId: string,
  ): Promise<SuspensionHistoryEntryModel | null> {
    try {
      const rows =
        await this.databaseService.query<SuspensionHistoryEntrySqlRow>(
          `${this.getSuspensionHistorySelectSql()}
           WHERE aeh.acometida_id = $1::varchar
             AND aeh.estado_nuevo_id IN (${SUSPENSION_STATE_IDS.SUSPENDIDA_VOLUNTARIA}, ${SUSPENSION_STATE_IDS.RETIRADA}, ${SUSPENSION_STATE_IDS.CLAUSURADA})
           ORDER BY aeh.fecha_cambio DESC, aeh.historial_id DESC
           LIMIT 1`,
          [connectionId],
        );
      if (rows.length === 0) return null;
      return SuspensionProcessSqlAdapter.toHistoryEntryModel(rows[0]);
    } catch (error) {
      this.handleDatabaseError(
        error,
        'findLatestSuspensionHistoryByConnectionId',
      );
    }
  }

  async findNotificationRecipientBySolicitudId(
    requestId: string,
  ): Promise<string | null> {
    try {
      const rows = await this.databaseService.query<{
        recipient_id: string | null;
      }>(
        `SELECT
           COALESCE(cu.cliente_usuario_id::text, s.id_usuario::text) AS recipient_id
         FROM tramites.solicitud s
         LEFT JOIN public.cliente_usuario cu ON cu.cliente_id = s.id_cliente
         WHERE s.id_solicitud = $1::uuid
         LIMIT 1`,
        [requestId],
      );
      return rows[0]?.recipient_id ?? null;
    } catch {
      return null;
    }
  }
}
