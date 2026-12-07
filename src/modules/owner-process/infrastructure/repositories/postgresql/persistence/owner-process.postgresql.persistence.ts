import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  DatabaseAbstract,
  IDatabaseClient,
} from '../../../../../../shared/connections/database/abstract/abstract.database';
import { statusCode } from '../../../../../../settings/environments/status-code';
import { OWNER_CHANGE_REQUEST_TYPE_ID } from '../../../../domain/constants/owner-process.constants';
import {
  AdvanceOwnerChangeStatusPersistenceInput,
  AttachOwnerPaymentReceiptPersistenceInput,
  AttachOwnerPaymentReceiptPersistenceOutput,
  ConnectionOwnerContext,
  CreateOwnerChangeRequestPersistenceInput,
  CreateOwnerChangeRequestPersistenceOutput,
  ExecuteDirectOwnerChangePersistenceInput,
  IOwnerProcessRepository,
  ListOwnerChangeRequestsCriteria,
  ResubmitOwnerDocumentsPersistenceInput,
  ResubmitOwnerDocumentsPersistenceOutput,
  ValidatedOwnerDocumentPersistenceOutput,
  ValidateOwnerDocumentsPersistenceInput,
  ValidateOwnerPaymentReceiptPersistenceInput,
  ValidateOwnerPaymentReceiptPersistenceOutput,
} from '../../../../domain/contracts/owner-process.interface.repository';
import {
  OwnerDocumentStorageStatusEnum,
  OwnerDocumentValidationDecisionEnum,
} from '../../../../domain/enums/owner-process.enums';
import { CurrentOwnerModel } from '../../../../domain/schemas/models/current-owner.model';
import { OwnerChangeRequestModel } from '../../../../domain/schemas/models/owner-change-request.model';
import { OwnerDocumentModel } from '../../../../domain/schemas/models/owner-document.model';
import { OwnerHistoryEntryModel } from '../../../../domain/schemas/models/owner-history-entry.model';
import { OwnerRequirementModel } from '../../../../domain/schemas/models/owner-requirement.model';
import { OwnerProcessSqlAdapter } from '../../../adapters/owner-process.sql.adapter';
import {
  ConnectionOwnerContextSqlRow,
  CurrentOwnerSqlRow,
  OwnerChangeRequestSqlRow,
  OwnerDocumentSqlRow,
  OwnerHistoryEntrySqlRow,
  OwnerRequestStatusHistorySqlRow,
  OwnerRequestStepperSqlRow,
  OwnerRequirementSqlRow,
} from '../../../interfaces/sql/owner-process.sql.result';

interface PgErrorShape {
  code?: string;
  message?: string;
}

const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/**
 * OwnerProcessPostgreSQLPersistence — Implementación PostgreSQL de IOwnerProcessRepository.
 *
 * - Usa exclusivamente la función transaccional `public.fn_cambiar_propietario_acometida(...)`
 *   y `tramites.fn_cambiar_estado_solicitud(...)` (nunca mutaciones sueltas fuera de transacción).
 * - Tipado estricto (Zero `any`) y casts explícitos en parámetros reutilizados.
 */
@Injectable()
export class OwnerProcessPostgreSQLPersistence
  implements IOwnerProcessRepository
{
  constructor(private readonly databaseService: DatabaseAbstract) {}

  private handleDatabaseError(error: unknown, context: string): never {
    if (error instanceof RpcException) {
      throw error;
    }
    const pgErr = error as PgErrorShape;
    const message = pgErr?.message ?? 'Database error';

    if (pgErr?.code === 'P0001' || pgErr?.code === '23514') {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message,
      });
    }
    if (pgErr?.code === '23505') {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: `Conflicto de integridad (${context}): ${message}`,
      });
    }
    if (pgErr?.code === '23503') {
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

  private getHistorySelectSql(): string {
    return `
      SELECT
        pa.propietario_acometida_id,
        pa.acometida_id,
        pa.cliente_id_anterior,
        COALESCE(
          e_ant.razon_social,
          e_ant.nombre_comercial,
          NULLIF(TRIM(CONCAT(c_ant.nombres, ' ', c_ant.apellidos)), ''),
          pa.cliente_id_anterior
        ) AS nombre_dueno_anterior,
        pa.cliente_id_actual,
        COALESCE(
          e_act.razon_social,
          e_act.nombre_comercial,
          NULLIF(TRIM(CONCAT(c_act.nombres, ' ', c_act.apellidos)), ''),
          pa.cliente_id_actual
        ) AS nombre_dueno_actual,
        pa.fecha_desde,
        pa.fecha_hasta,
        pa.numero_medidor,
        pa.lectura_corte,
        pa.numero_tramite,
        pa.documento_respaldo,
        pa.predio_clave_catastral,
        pa.usuario_id,
        pa.observacion,
        pa.documento_id,
        pa.id_solicitud,
        d.nombre_original AS archivo_documento,
        d.storage_path AS ruta_minio,
        d.file_hash_sha256,
        pa.created_at
      FROM public.propietario_acometida pa
      LEFT JOIN public.ciudadano c_ant ON c_ant.ciudadano_id = pa.cliente_id_anterior
      LEFT JOIN public.empresa e_ant ON e_ant.cliente_id = pa.cliente_id_anterior
      LEFT JOIN public.ciudadano c_act ON c_act.ciudadano_id = pa.cliente_id_actual
      LEFT JOIN public.empresa e_act ON e_act.cliente_id = pa.cliente_id_actual
      LEFT JOIN documents.documento d ON d.documento_id = pa.documento_id
    `;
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
          e_new.razon_social,
          e_new.nombre_comercial,
          NULLIF(TRIM(CONCAT(c_new.nombres, ' ', c_new.apellidos)), ''),
          s.id_cliente
        ) AS nombre_cliente_nuevo,
        COALESCE(s.datos_adicionales->>'previousClientId', a.cliente_id) AS cliente_id_anterior,
        COALESCE(
          e_prev.razon_social,
          e_prev.nombre_comercial,
          NULLIF(TRIM(CONCAT(c_prev.nombres, ' ', c_prev.apellidos)), ''),
          COALESCE(s.datos_adicionales->>'previousClientId', a.cliente_id)
        ) AS nombre_cliente_anterior,
        s.tipo_persona,
        s.direccion,
        s.clave_catastral,
        s.estado,
        s.id_analista,
        s.canal_atencion_codigo,
        s.motivo_rechazo,
        s.datos_adicionales,
        s.created_at,
        s.updated_at
      FROM tramites.solicitud s
      LEFT JOIN public.acometida a ON a.acometida_id = s.acometida_id
      LEFT JOIN public.ciudadano c_new ON c_new.ciudadano_id = s.id_cliente
      LEFT JOIN public.empresa e_new ON e_new.cliente_id = s.id_cliente
      LEFT JOIN public.ciudadano c_prev
        ON c_prev.ciudadano_id = COALESCE(s.datos_adicionales->>'previousClientId', a.cliente_id)
      LEFT JOIN public.empresa e_prev
        ON e_prev.cliente_id = COALESCE(s.datos_adicionales->>'previousClientId', a.cliente_id)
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

  async getRequirements(): Promise<OwnerRequirementModel[]> {
    try {
      const rows = await this.databaseService.query<OwnerRequirementSqlRow>(
        `SELECT
           tr.id_requisito,
           tr.id_tipo_solicitud,
           tr.tipo_documento_id,
           td.codigo AS tipo_documento_codigo,
           td.nombre AS tipo_documento_nombre,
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
        [OWNER_CHANGE_REQUEST_TYPE_ID],
      );
      return rows.map((row) => OwnerProcessSqlAdapter.toRequirementModel(row));
    } catch (error) {
      this.handleDatabaseError(error, 'getRequirements');
    }
  }

  async findConnectionContext(
    connectionId: string,
  ): Promise<ConnectionOwnerContext | null> {
    try {
      const rows =
        await this.databaseService.query<ConnectionOwnerContextSqlRow>(
          `SELECT
             acometida_id,
             cliente_id,
             clave_catastral,
             direccion,
             numero_medidor
           FROM public.acometida
           WHERE acometida_id = $1::varchar OR clave_catastral = $1::varchar
           LIMIT 1`,
          [connectionId],
        );

      if (rows.length === 0) return null;
      const row = rows[0];
      return {
        connectionId: row.acometida_id,
        currentClientId: row.cliente_id,
        cadastralKey: row.clave_catastral,
        address: row.direccion ?? null,
        meterNumber: row.numero_medidor ?? null,
      };
    } catch (error) {
      this.handleDatabaseError(error, 'findConnectionContext');
    }
  }

  async verifyClientExists(clientId: string): Promise<boolean> {
    try {
      const rows = await this.databaseService.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM public.cliente WHERE cliente_id = $1::varchar
         ) AS exists`,
        [clientId],
      );
      return Boolean(rows[0]?.exists);
    } catch (error) {
      this.handleDatabaseError(error, 'verifyClientExists');
    }
  }

  async hasActiveOwnerChangeRequest(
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
        [OWNER_CHANGE_REQUEST_TYPE_ID, connectionId],
      );
      return rows[0]?.numero_solicitud ?? null;
    } catch (error) {
      this.handleDatabaseError(error, 'hasActiveOwnerChangeRequest');
    }
  }

  async createAndSubmitOwnerChangeRequest(
    input: CreateOwnerChangeRequestPersistenceInput,
  ): Promise<CreateOwnerChangeRequestPersistenceOutput> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          // 1. Verificar si userId corresponde a un empleado interno (public.usuarios)
          let internalUserId: string | null = null;
          if (UUID_REGEX.test(input.userId)) {
            const userRows = await client.query<{ usuario_id: string }>(
              `SELECT usuario_id FROM public.usuarios WHERE usuario_id = $1::uuid LIMIT 1`,
              [input.userId],
            );
            if (userRows.length > 0) {
              internalUserId = input.userId;
            }
          }

          // 2. Insertar solicitud tipo 3 (CAMBIO_TITULAR) en tramites.solicitud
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
              OWNER_CHANGE_REQUEST_TYPE_ID,
              input.newClientId,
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

          // 3. Asignar analista activo (autoasignación si es analista o round-robin seguro)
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

          // 4. Asociar documentos cargados al expediente en documents.relacion_solicitud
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

          // 5. Transición formal DRAFT -> DOCS_SUBMITTED via función centralizada de BD
          const actionUserId = UUID_REGEX.test(input.userId)
            ? input.userId
            : analystId;

          await client.query(
            `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text)`,
            [
              solicitudId,
              'DOCS_SUBMITTED',
              actionUserId,
              input.observation ||
                'Solicitud de cambio de propietario enviada con requisitos documentales',
            ],
          );

          return {
            requestId: solicitudId,
            requestNumber: numeroSolicitud,
            status: 'DOCS_SUBMITTED',
            analystId,
            linkedDocumentsCount: linkedCount,
          };
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'createAndSubmitOwnerChangeRequest');
    }
  }

  async findOwnerChangeRequestSummary(
    requestId: string,
  ): Promise<OwnerChangeRequestModel | null> {
    try {
      const rows = await this.databaseService.query<OwnerChangeRequestSqlRow>(
        `${this.getRequestBaseSelectSql()}
         WHERE s.id_solicitud = $1::uuid
           AND s.is_deleted = FALSE
         LIMIT 1`,
        [requestId],
      );
      if (rows.length === 0) return null;
      return OwnerProcessSqlAdapter.toRequestModel(rows[0]);
    } catch (error) {
      this.handleDatabaseError(error, 'findOwnerChangeRequestSummary');
    }
  }

  async findOwnerChangeRequestDetail(
    requestId: string,
  ): Promise<OwnerChangeRequestModel | null> {
    try {
      const requestRows =
        await this.databaseService.query<OwnerChangeRequestSqlRow>(
          `${this.getRequestBaseSelectSql()}
           WHERE s.id_solicitud = $1::uuid
             AND s.id_tipo_solicitud = $2
             AND s.is_deleted = FALSE
           LIMIT 1`,
          [requestId, OWNER_CHANGE_REQUEST_TYPE_ID],
        );

      if (requestRows.length === 0) return null;

      const [docRows, historyRows, stepperRows] = await Promise.all([
        this.databaseService.query<OwnerDocumentSqlRow>(
          this.getRequestDocumentsSql(),
          [requestId],
        ),
        this.databaseService.query<OwnerRequestStatusHistorySqlRow>(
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
        this.databaseService.query<OwnerRequestStepperSqlRow>(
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
          [OWNER_CHANGE_REQUEST_TYPE_ID],
        ),
      ]);

      return OwnerProcessSqlAdapter.toRequestModel(
        requestRows[0],
        docRows.map((d) => OwnerProcessSqlAdapter.toDocumentModel(d)),
        historyRows.map((h) => OwnerProcessSqlAdapter.toStatusHistoryItem(h)),
        stepperRows.map((st) => OwnerProcessSqlAdapter.toStepperItem(st)),
      );
    } catch (error) {
      this.handleDatabaseError(error, 'findOwnerChangeRequestDetail');
    }
  }

  async findDocumentsByRequestId(
    requestId: string,
  ): Promise<OwnerDocumentModel[]> {
    try {
      const rows = await this.databaseService.query<OwnerDocumentSqlRow>(
        this.getRequestDocumentsSql(),
        [requestId],
      );
      return rows.map((row) => OwnerProcessSqlAdapter.toDocumentModel(row));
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
    input: ValidateOwnerDocumentsPersistenceInput,
  ): Promise<ValidatedOwnerDocumentPersistenceOutput[]> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const validatedAt = new Date();
          const outputs: ValidatedOwnerDocumentPersistenceOutput[] = [];

          for (const decision of input.decisions) {
            const isRejected =
              decision.validationStatus ===
              OwnerDocumentValidationDecisionEnum.RECHAZADO;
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
                message: `Documento ${decision.documentId} no encontrado en documents.documento.`,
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

          // Actualizar analista y motivo de rechazo en tramites.solicitud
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

          // Transición formal vía función centralizada si corresponde cambio de estado
          if (input.targetRequestStatus) {
            const historyExtra = {
              validado_por: input.validatorId,
              decisiones: input.decisions.map((d) => ({
                documentId: d.documentId,
                status: d.validationStatus,
                observation: d.observation,
              })),
            };

            await client.query(
              `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text, $5::jsonb)`,
              [
                input.requestId,
                input.targetRequestStatus,
                UUID_REGEX.test(input.validatorId) ? input.validatorId : null,
                input.transitionComment ??
                  `Validación documental completada: ${input.targetRequestStatus}`,
                JSON.stringify(historyExtra),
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
    input: ResubmitOwnerDocumentsPersistenceInput,
  ): Promise<ResubmitOwnerDocumentsPersistenceOutput> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          // Bloquear fila de solicitud para serializar reenvíos concurrentes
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

            // Verificar que el nuevo documento exista en documents.documento
            const newDocExists = await client.query<{ documento_id: string }>(
              `SELECT documento_id
               FROM documents.documento
               WHERE documento_id = $1::uuid
                 AND deleted_at IS NULL
               LIMIT 1`,
              [item.newDocumentId],
            );

            if (newDocExists.length === 0) {
              throw new RpcException({
                statusCode: statusCode.BAD_REQUEST,
                message: `El nuevo documento ${item.newDocumentId} no existe en documents.documento.`,
              });
            }

            if (item.replacedDocumentId) {
              // 1. Marcar documento rechazado anterior como EXPIRADO (conserva trazabilidad legal)
              const expiredPatch = {
                reemplazado_por: item.newDocumentId,
                fecha_reemplazo: nowIso,
                reemplazado_por_usuario: input.userId,
                solicitud_id: input.requestId,
              };

              await client.query(
                `UPDATE documents.documento
                 SET estado = 'EXPIRADO',
                     metadatos_extras = COALESCE(metadatos_extras, '{}'::jsonb) || $2::jsonb,
                     updated_at = NOW()
                 WHERE documento_id = $1::uuid
                   AND deleted_at IS NULL`,
                [item.replacedDocumentId, JSON.stringify(expiredPatch)],
              );

              // 2. Desvincular el documento expirado de relacion_solicitud para que
              //    fn_cambiar_propietario_acometida solo replique documentos vigentes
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

            // 3. Preparar nuevo documento en estado CARGADO con trazabilidad de subsanación
            const replacementMeta = {
              es_subsanacion: true,
              reemplaza_a: item.replacedDocumentId,
              fecha_subsanacion: nowIso,
              subsanado_por: input.userId,
              observacion_subsanacion: input.observation,
            };

            await client.query(
              `UPDATE documents.documento
               SET estado = 'CARGADO',
                   motivo_rechazo = NULL,
                   metadatos_extras = COALESCE(metadatos_extras, '{}'::jsonb) || $2::jsonb,
                   updated_at = NOW()
               WHERE documento_id = $1::uuid
                 AND deleted_at IS NULL`,
              [item.newDocumentId, JSON.stringify(replacementMeta)],
            );

            // 4. Vincular el documento corregido al expediente en documents.relacion_solicitud
            await client.query(
              `INSERT INTO documents.relacion_solicitud (documento_id, solicitud_id)
               VALUES ($1::uuid, $2::uuid)
               ON CONFLICT (documento_id) DO UPDATE
               SET solicitud_id = EXCLUDED.solicitud_id`,
              [item.newDocumentId, input.requestId],
            );
          }

          // 5. Consultar documentos vigentes del expediente tras la subsanación
          const activeDocRows = await client.query<OwnerDocumentSqlRow>(
            this.getRequestDocumentsSql(),
            [input.requestId],
          );

          const activeDocuments = activeDocRows.map((row) =>
            OwnerProcessSqlAdapter.toDocumentModel(row),
          );
          const remainingRejectedCount = activeDocuments.filter(
            (doc) => doc.status === OwnerDocumentStorageStatusEnum.RECHAZADO,
          ).length;

          let newStatus = previousStatus;
          let transitionedToSubmitted = false;

          // 6. Si ya no quedan documentos RECHAZADOS, volver automáticamente a DOCS_SUBMITTED
          if (remainingRejectedCount === 0) {
            // Resolver usuario válido para tramites.fn_validar_usuario_accion()
            let actionUserId: string | null = null;
            if (UUID_REGEX.test(input.userId)) {
              const validUserRows = await client.query<{ valid: boolean }>(
                `SELECT (
                   EXISTS (SELECT 1 FROM public.usuarios WHERE usuario_id = $1::uuid)
                   OR EXISTS (SELECT 1 FROM public.cliente_usuario WHERE cliente_usuario_id = $1::uuid)
                 ) AS valid`,
                [input.userId],
              );
              if (validUserRows[0]?.valid) {
                actionUserId = input.userId;
              }
            }
            if (!actionUserId) {
              actionUserId = analystId;
            }

            await client.query(
              `UPDATE tramites.solicitud
               SET motivo_rechazo = NULL,
                   updated_at = NOW()
               WHERE id_solicitud = $1::uuid`,
              [input.requestId],
            );

            const historyExtra = {
              subsanacion: true,
              reemplazos: input.replacements,
            };

            await client.query(
              `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text, $5::jsonb)`,
              [
                input.requestId,
                'DOCS_SUBMITTED',
                actionUserId,
                input.observation ||
                  'Documentación corregida y reenviada por el cliente para nueva validación',
                JSON.stringify(historyExtra),
              ],
            );

            newStatus = 'DOCS_SUBMITTED';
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

  async attachPaymentReceipt(
    input: AttachOwnerPaymentReceiptPersistenceInput,
  ): Promise<AttachOwnerPaymentReceiptPersistenceOutput> {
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

          if (!UUID_REGEX.test(input.newDocumentId)) {
            throw new RpcException({
              statusCode: statusCode.BAD_REQUEST,
              message: `Identificador de documento inválido: ${input.newDocumentId}`,
            });
          }

          const newDocExists = await client.query<{ documento_id: string }>(
            `SELECT documento_id
             FROM documents.documento
             WHERE documento_id = $1::uuid
               AND deleted_at IS NULL
             LIMIT 1`,
            [input.newDocumentId],
          );

          if (newDocExists.length === 0) {
            throw new RpcException({
              statusCode: statusCode.BAD_REQUEST,
              message: `El comprobante ${input.newDocumentId} no existe en documents.documento.`,
            });
          }

          // 1. Expirar comprobantes previos (si existían) conservando trazabilidad legal inmutable
          let replacedPreviousReceipt = false;
          for (const prevDocId of input.previousReceiptDocumentIds) {
            if (!UUID_REGEX.test(prevDocId)) continue;
            const expiredPatch = {
              reemplazado_por: input.newDocumentId,
              fecha_reemplazo: nowIso,
              reemplazado_por_usuario: input.userId,
              solicitud_id: input.requestId,
            };
            await client.query(
              `UPDATE documents.documento
               SET estado = 'EXPIRADO',
                   metadatos_extras = COALESCE(metadatos_extras, '{}'::jsonb) || $2::jsonb,
                   updated_at = NOW()
               WHERE documento_id = $1::uuid
                 AND deleted_at IS NULL`,
              [prevDocId, JSON.stringify(expiredPatch)],
            );
            await client.query(
              `DELETE FROM documents.relacion_solicitud
               WHERE solicitud_id = $1::uuid
                 AND documento_id = $2::uuid`,
              [input.requestId, prevDocId],
            );
            replacedPreviousReceipt = true;
          }

          // 2. Preparar nuevo comprobante en estado CARGADO con metadatos de auditoría
          const receiptMeta: Record<string, unknown> = {
            es_comprobante_pago: true,
            solicitud_id: input.requestId,
            subido_por: input.userId,
            fecha_carga_comprobante: nowIso,
            referencia_pago: input.paymentReference,
            observacion_carga: input.observation,
            reemplaza_a: input.previousReceiptDocumentIds[0] ?? null,
          };

          await client.query(
            `UPDATE documents.documento
             SET estado = 'CARGADO',
                 motivo_rechazo = NULL,
                 metadatos_extras = COALESCE(metadatos_extras, '{}'::jsonb) || $2::jsonb,
                 updated_at = NOW()
             WHERE documento_id = $1::uuid
               AND deleted_at IS NULL`,
            [input.newDocumentId, JSON.stringify(receiptMeta)],
          );

          // 3. Vincular el comprobante en documents.relacion_solicitud
          await client.query(
            `INSERT INTO documents.relacion_solicitud (documento_id, solicitud_id)
             VALUES ($1::uuid, $2::uuid)
             ON CONFLICT (documento_id) DO UPDATE
             SET solicitud_id = EXCLUDED.solicitud_id`,
            [input.newDocumentId, input.requestId],
          );

          // 4. Actualizar metadatos de pago en tramites.solicitud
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

          // 5. Registrar traza de auditoría en tramites.solicitud_historial (manteniendo PAGO_PENDIENTE)
          const actionUserId = await this.resolveValidActionUserId(
            client,
            input.userId,
            analystId,
          );
          const commentParts = [
            replacedPreviousReceipt
              ? 'Nuevo comprobante de pago adjuntado (reemplazo)'
              : 'Comprobante de pago adjuntado para verificación',
          ];
          if (input.paymentReference) {
            commentParts.push(`Ref: ${input.paymentReference}`);
          }
          if (input.observation) {
            commentParts.push(input.observation);
          }

          await client.query(
            `INSERT INTO tramites.solicitud_historial (
               id_solicitud,
               estado_anterior,
               estado_nuevo,
               id_usuario_accion,
               comentario,
               datos_extra,
               fecha_cambio
             ) VALUES (
               $1::uuid,
               $2::varchar,
               $2::varchar,
               $3::uuid,
               $4::text,
               $5::jsonb,
               NOW()
             )`,
            [
              input.requestId,
              currentStatus,
              actionUserId,
              commentParts.join(' · '),
              JSON.stringify({
                accion: 'CARGA_COMPROBANTE_PAGO',
                documento_id: input.newDocumentId,
                referencia_pago: input.paymentReference,
                reemplazo: replacedPreviousReceipt,
              }),
            ],
          );

          // 6. Consultar documentos activos actualizados
          const activeDocRows = await client.query<OwnerDocumentSqlRow>(
            this.getRequestDocumentsSql(),
            [input.requestId],
          );
          const activeDocuments = activeDocRows.map((row) =>
            OwnerProcessSqlAdapter.toDocumentModel(row),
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
    input: ValidateOwnerPaymentReceiptPersistenceInput,
  ): Promise<ValidateOwnerPaymentReceiptPersistenceOutput> {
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
            input.decision === OwnerDocumentValidationDecisionEnum.APROBADO;
          const rejectionReason = isApproved ? null : input.observation;
          const nowIso = new Date().toISOString();

          // 1. Actualizar estado y auditoría del documento COMPROBANTE_PAGO
          const docAuditPatch = {
            validado_por: input.validatorId,
            fecha_validacion: nowIso,
            observacion_validacion: input.observation,
            referencia_pago_verificada: resolvedReference,
          };

          const updatedDocRows = await client.query<{ documento_id: string }>(
            `UPDATE documents.documento
             SET estado = $1::varchar,
                 motivo_rechazo = $2::text,
                 metadatos_extras = COALESCE(metadatos_extras, '{}'::jsonb) || $3::jsonb,
                 updated_at = NOW()
             WHERE documento_id = $4::uuid
               AND deleted_at IS NULL
             RETURNING documento_id`,
            [
              input.decision,
              rejectionReason,
              JSON.stringify(docAuditPatch),
              input.documentId,
            ],
          );

          if (updatedDocRows.length === 0) {
            throw new RpcException({
              statusCode: statusCode.NOT_FOUND,
              message: `Comprobante de pago ${input.documentId} no encontrado en documents.documento.`,
            });
          }

          // 2. Actualizar metadatos de pago en tramites.solicitud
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

          // 3. Si el comprobante fue APROBADO, transicionar automáticamente a PAGO_CONFIRMADO
          if (isApproved) {
            const approveComment =
              input.observation ||
              (resolvedReference
                ? `Comprobante de pago validado y aprobado (Ref: ${resolvedReference})`
                : 'Comprobante de pago validado y aprobado por recaudación');

            await client.query(
              `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text, $5::jsonb)`,
              [
                input.requestId,
                'PAGO_CONFIRMADO',
                actionUserId,
                approveComment,
                JSON.stringify({
                  accion: 'VALIDACION_COMPROBANTE_PAGO',
                  decision: 'APROBADO',
                  documento_id: input.documentId,
                  referencia_pago: resolvedReference,
                  validado_por: input.validatorId,
                }),
              ],
            );
            newStatus = 'PAGO_CONFIRMADO';
          } else {
            // Si fue RECHAZADO, mantener PAGO_PENDIENTE y registrar auditoría clara en historial
            await client.query(
              `INSERT INTO tramites.solicitud_historial (
                 id_solicitud,
                 estado_anterior,
                 estado_nuevo,
                 id_usuario_accion,
                 comentario,
                 datos_extra,
                 fecha_cambio
               ) VALUES (
                 $1::uuid,
                 $2::varchar,
                 $2::varchar,
                 $3::uuid,
                 $4::text,
                 $5::jsonb,
                 NOW()
               )`,
              [
                input.requestId,
                previousStatus,
                actionUserId,
                `Comprobante de pago rechazado: ${rejectionReason}`,
                JSON.stringify({
                  accion: 'VALIDACION_COMPROBANTE_PAGO',
                  decision: 'RECHAZADO',
                  documento_id: input.documentId,
                  motivo_rechazo: rejectionReason,
                  validado_por: input.validatorId,
                }),
              ],
            );
          }

          // 4. Consultar expediente actualizado
          const activeDocRows = await client.query<OwnerDocumentSqlRow>(
            this.getRequestDocumentsSql(),
            [input.requestId],
          );
          const activeDocuments = activeDocRows.map((row) =>
            OwnerProcessSqlAdapter.toDocumentModel(row),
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

  async listOwnerChangeRequests(
    criteria: ListOwnerChangeRequestsCriteria,
  ): Promise<{ items: OwnerChangeRequestModel[]; total: number }> {
    try {
      const conditions: string[] = [
        's.id_tipo_solicitud = $1',
        's.is_deleted = FALSE',
      ];
      const params: Array<string | number> = [OWNER_CHANGE_REQUEST_TYPE_ID];

      if (criteria.status) {
        params.push(criteria.status.toUpperCase());
        conditions.push(`s.estado = $${params.length}::varchar`);
      }
      if (criteria.connectionId) {
        params.push(criteria.connectionId);
        conditions.push(`s.acometida_id = $${params.length}::varchar`);
      }
      if (criteria.clientId) {
        params.push(criteria.clientId);
        conditions.push(
          `(s.id_cliente = $${params.length}::varchar OR s.datos_adicionales->>'previousClientId' = ($${params.length}::varchar)::text)`,
        );
      }
      if (criteria.analystId) {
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

      const rows = await this.databaseService.query<OwnerChangeRequestSqlRow>(
        `${this.getRequestBaseSelectSql()}
         WHERE ${whereClause}
         ORDER BY s.created_at DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        listParams,
      );

      return {
        items: rows.map((row) => OwnerProcessSqlAdapter.toRequestModel(row)),
        total,
      };
    } catch (error) {
      this.handleDatabaseError(error, 'listOwnerChangeRequests');
    }
  }

  async advanceOwnerChangeStatus(
    input: AdvanceOwnerChangeStatusPersistenceInput,
  ): Promise<void> {
    try {
      await this.databaseService.transaction(async (client: IDatabaseClient) => {
        const metadataPatch: Record<string, unknown> = {
          ...(input.extraData ?? {}),
        };
        if (input.cutoffReading !== undefined && input.cutoffReading !== null) {
          metadataPatch['lectura_corte'] = input.cutoffReading;
        }
        if (input.supportDocument) {
          metadataPatch['documento_respaldo'] = input.supportDocument;
        }
        if (input.paymentReference) {
          metadataPatch['referencia_pago'] = input.paymentReference;
        }

        // Actualizar analista, motivo de rechazo y datos_adicionales ANTES del cambio de estado
        // para que el trigger trg_tramite_cambio_titular_completado disponga de lectura_corte y documento_respaldo.
        await client.query(
          `UPDATE tramites.solicitud
           SET id_analista = COALESCE(id_analista, $1::uuid),
               motivo_rechazo = COALESCE($2::text, motivo_rechazo),
               datos_adicionales = COALESCE(datos_adicionales, '{}'::jsonb) || $3::jsonb,
               fecha_finalizacion = CASE WHEN $4::varchar IN ('SUMINISTRO_ACTIVO', 'ANULADA') THEN NOW() ELSE fecha_finalizacion END,
               updated_at = NOW()
           WHERE id_solicitud = $5::uuid`,
          [
            UUID_REGEX.test(input.userId) ? input.userId : null,
            input.rejectionReason ?? null,
            JSON.stringify(metadataPatch),
            input.targetStatus,
            input.requestId,
          ],
        );

        await client.query(
          `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text, $5::jsonb)`,
          [
            input.requestId,
            input.targetStatus,
            input.userId,
            input.comment,
            JSON.stringify(metadataPatch),
          ],
        );
      });
    } catch (error) {
      this.handleDatabaseError(error, 'advanceOwnerChangeStatus');
    }
  }

  async executeDirectOwnerChange(
    input: ExecuteDirectOwnerChangePersistenceInput,
  ): Promise<string> {
    try {
      const rows = await this.databaseService.query<{
        nuevo_propietario_acometida_id: string;
      }>(
        `SELECT public.fn_cambiar_propietario_acometida(
           $1::varchar,
           $2::varchar,
           $3::uuid,
           $4::varchar,
           $5::varchar,
           $6::numeric,
           $7::text,
           $8::uuid,
           $9::uuid
         ) AS nuevo_propietario_acometida_id`,
        [
          input.connectionId,
          input.newClientId,
          UUID_REGEX.test(input.userId) ? input.userId : null,
          input.procedureNumber,
          input.supportDocument,
          input.cutoffReading,
          input.observation,
          input.documentId && UUID_REGEX.test(input.documentId)
            ? input.documentId
            : null,
          input.requestId && UUID_REGEX.test(input.requestId)
            ? input.requestId
            : null,
        ],
      );

      if (rows.length === 0 || !rows[0].nuevo_propietario_acometida_id) {
        throw new RpcException({
          statusCode: statusCode.INTERNAL_SERVER_ERROR,
          message: 'No se recibió identificador tras ejecutar cambio de propietario.',
        });
      }

      return rows[0].nuevo_propietario_acometida_id;
    } catch (error) {
      this.handleDatabaseError(error, 'executeDirectOwnerChange');
    }
  }

  async findCurrentOwnerByConnectionId(
    connectionId: string,
  ): Promise<CurrentOwnerModel | null> {
    try {
      const rows = await this.databaseService.query<CurrentOwnerSqlRow>(
        `SELECT
           a.acometida_id,
           a.clave_catastral,
           a.predio_clave_catastral,
           a.sector,
           a.cuenta,
           a.numero_medidor,
           a.cliente_id AS cliente_id_actual,
           COALESCE(
             e.razon_social,
             e.nombre_comercial,
             NULLIF(TRIM(CONCAT(ci.nombres, ' ', ci.apellidos)), ''),
             a.cliente_id
           ) AS nombre_cliente_actual,
           c.cliente_id_valido,
           pa.propietario_acometida_id,
           pa.fecha_desde AS fecha_inicio_titularidad,
           pa.lectura_corte AS lectura_inicial_titularidad,
           pa.numero_tramite,
           pa.documento_respaldo,
           pa.observacion,
           pa.documento_id,
           pa.id_solicitud
         FROM public.acometida a
         INNER JOIN public.cliente c ON c.cliente_id = a.cliente_id
         LEFT JOIN public.ciudadano ci ON ci.ciudadano_id = a.cliente_id
         LEFT JOIN public.empresa e ON e.cliente_id = a.cliente_id
         LEFT JOIN public.propietario_acometida pa
           ON pa.acometida_id = a.acometida_id
          AND pa.fecha_hasta IS NULL
         WHERE a.acometida_id = $1::varchar OR a.clave_catastral = $1::varchar
         LIMIT 1`,
        [connectionId],
      );
      if (rows.length === 0) return null;
      return OwnerProcessSqlAdapter.toCurrentOwnerModel(rows[0]);
    } catch (error) {
      this.handleDatabaseError(error, 'findCurrentOwnerByConnectionId');
    }
  }

  async findOwnerHistoryByConnectionId(
    connectionId: string,
  ): Promise<OwnerHistoryEntryModel[]> {
    try {
      const rows = await this.databaseService.query<OwnerHistoryEntrySqlRow>(
        `${this.getHistorySelectSql()}
         INNER JOIN public.acometida a ON a.acometida_id = pa.acometida_id
         WHERE a.acometida_id = $1::varchar OR a.clave_catastral = $1::varchar
         ORDER BY pa.fecha_desde DESC, pa.created_at DESC`,
        [connectionId],
      );
      return rows.map((row) => OwnerProcessSqlAdapter.toHistoryEntryModel(row));
    } catch (error) {
      this.handleDatabaseError(error, 'findOwnerHistoryByConnectionId');
    }
  }

  async findOwnerHistoryByClientId(
    clientId: string,
    limit: number,
    offset: number,
  ): Promise<{ items: OwnerHistoryEntryModel[]; total: number }> {
    try {
      const countRows = await this.databaseService.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM public.propietario_acometida
         WHERE cliente_id_actual = $1::varchar OR cliente_id_anterior = $1::varchar`,
        [clientId],
      );
      const total = Number(countRows[0]?.total ?? 0);

      const rows = await this.databaseService.query<OwnerHistoryEntrySqlRow>(
        `${this.getHistorySelectSql()}
         WHERE pa.cliente_id_actual = $1::varchar OR pa.cliente_id_anterior = $1::varchar
         ORDER BY pa.fecha_desde DESC, pa.created_at DESC
         LIMIT $2 OFFSET $3`,
        [clientId, limit, offset],
      );

      return {
        items: rows.map((row) =>
          OwnerProcessSqlAdapter.toHistoryEntryModel(row),
        ),
        total,
      };
    } catch (error) {
      this.handleDatabaseError(error, 'findOwnerHistoryByClientId');
    }
  }

  async findOwnerRecordById(
    ownerRecordId: string,
  ): Promise<OwnerHistoryEntryModel | null> {
    try {
      const rows = await this.databaseService.query<OwnerHistoryEntrySqlRow>(
        `${this.getHistorySelectSql()}
         WHERE pa.propietario_acometida_id = $1::uuid
         LIMIT 1`,
        [ownerRecordId],
      );
      if (rows.length === 0) return null;
      return OwnerProcessSqlAdapter.toHistoryEntryModel(rows[0]);
    } catch (error) {
      this.handleDatabaseError(error, 'findOwnerRecordById');
    }
  }

  async findActiveOwnerRecordByRequestId(
    requestId: string,
  ): Promise<OwnerHistoryEntryModel | null> {
    try {
      const rows = await this.databaseService.query<OwnerHistoryEntrySqlRow>(
        `${this.getHistorySelectSql()}
         WHERE pa.id_solicitud = $1::uuid
         ORDER BY pa.fecha_desde DESC
         LIMIT 1`,
        [requestId],
      );
      if (rows.length === 0) return null;
      return OwnerProcessSqlAdapter.toHistoryEntryModel(rows[0]);
    } catch (error) {
      this.handleDatabaseError(error, 'findActiveOwnerRecordByRequestId');
    }
  }

  async findNotificationRecipientBySolicitudId(
    requestId: string,
  ): Promise<string | null> {
    try {
      const rows = await this.databaseService.query<{ user_id: string }>(
        `SELECT COALESCE(cu.cliente_usuario_id::text, s.id_usuario::text, s.id_cliente) AS user_id
         FROM tramites.solicitud s
         LEFT JOIN public.cliente_usuario cu
           ON cu.cliente_id = s.id_cliente AND cu.deleted_at IS NULL
         WHERE s.id_solicitud = $1::uuid
         LIMIT 1`,
        [requestId],
      );
      return rows[0]?.user_id ?? null;
    } catch (error) {
      this.handleDatabaseError(error, 'findNotificationRecipientBySolicitudId');
    }
  }
}
