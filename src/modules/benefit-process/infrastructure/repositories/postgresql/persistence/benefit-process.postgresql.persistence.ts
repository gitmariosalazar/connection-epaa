import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  DatabaseAbstract,
  IDatabaseClient,
} from '../../../../../../shared/connections/database/abstract/abstract.database';
import { statusCode } from '../../../../../../settings/environments/status-code';
import {
  BENEFIT_ALL_REQUEST_TYPE_IDS,
  BENEFIT_REQUEST_TYPE_IDS,
} from '../../../../domain/constants/benefit-process.constants';
import {
  AdvanceBenefitStatusPersistenceInput,
  BenefitConnectionContext,
  CreateBenefitRequestPersistenceInput,
  CreateBenefitRequestPersistenceOutput,
  ExecuteDirectBenefitPersistenceInput,
  IBenefitProcessRepository,
  ListBenefitRecordsCriteria,
  ListBenefitRequestsCriteria,
  ResubmitBenefitDocumentsPersistenceInput,
  ResubmitBenefitDocumentsPersistenceOutput,
  RevokeBenefitPersistenceInput,
  ValidatedBenefitDocumentPersistenceOutput,
  ValidateBenefitDocumentsPersistenceInput,
} from '../../../../domain/contracts/benefit-process.interface.repository';
import {
  BenefitDocumentStorageStatusEnum,
  BenefitDocumentValidationDecisionEnum,
  BenefitStatusEnum,
  BenefitTypeEnum,
} from '../../../../domain/enums/benefit-process.enums';
import { BenefitConnectionStatusModel } from '../../../../domain/schemas/models/benefit-connection-status.model';
import { BenefitDocumentModel } from '../../../../domain/schemas/models/benefit-document.model';
import { BenefitRecordModel } from '../../../../domain/schemas/models/benefit-record.model';
import { BenefitRequestModel } from '../../../../domain/schemas/models/benefit-request.model';
import { BenefitRequirementModel } from '../../../../domain/schemas/models/benefit-requirement.model';
import { BenefitProcessSqlAdapter } from '../../../adapters/benefit-process.sql.adapter';
import {
  BenefitConnectionContextSqlRow,
  BenefitConnectionStatusSqlRow,
  BenefitDocumentSqlRow,
  BenefitRecordSqlRow,
  BenefitRequestHistorySqlRow,
  BenefitRequestSqlRow,
  BenefitRequestStepperSqlRow,
  BenefitRequirementSqlRow,
} from '../../../interfaces/sql/benefit-process.sql.result';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PgErrorShape {
  code?: string;
  message?: string;
  detail?: string;
}

/**
 * BenefitProcessPostgreSQLPersistence — Adaptador de salida PostgreSQL (DIP).
 * Principio de No Invasión: únicamente gestiona `tramites.solicitud`, `documents.*` y `public.acometida_beneficio`
 * delegando la aplicación final a `public.fn_aplicar_beneficio_acometida` / `trg_tramite_beneficio_completado`.
 */
@Injectable()
export class BenefitProcessPostgreSQLPersistence implements IBenefitProcessRepository {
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

  private getBenefitRecordSelectSql(): string {
    return `
      SELECT
        ab.id_acometida_beneficio,
        ab.acometida_id,
        ab.cliente_id,
        COALESCE(
          e.razon_social,
          e.nombre_comercial,
          NULLIF(TRIM(CONCAT(ci.nombres, ' ', ci.apellidos)), ''),
          ab.cliente_id
        ) AS nombre_cliente,
        ab.tipo_beneficio_id,
        tb.codigo AS tipo_beneficio_codigo,
        tb.nombre AS tipo_beneficio_nombre,
        ab.concepto_cobro_id,
        ab.grupo_beneficio,
        ab.es_acumulable,
        ab.numero_resolucion,
        ab.carnet_conadis,
        ab.porcentaje_discapacidad,
        ab.fecha_inicio,
        ab.fecha_vencimiento,
        ab.fecha_fin,
        ab.motivo_finalizacion,
        ab.estado,
        ab.id_solicitud,
        sol.numero_solicitud,
        ab.documento_soporte_id,
        d.nombre_original AS archivo_respaldo,
        d.storage_path AS ruta_minio,
        ab.created_at,
        ab.updated_at
      FROM public.acometida_beneficio ab
      INNER JOIN public.cat_tipo_beneficio tb
        ON tb.id_tipo_beneficio = ab.tipo_beneficio_id
      LEFT JOIN public.ciudadano ci ON ci.ciudadano_id = ab.cliente_id
      LEFT JOIN public.empresa e ON e.cliente_id = ab.cliente_id
      LEFT JOIN tramites.solicitud sol ON sol.id_solicitud = ab.id_solicitud
      LEFT JOIN documents.documento d ON d.documento_id = ab.documento_soporte_id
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

  async getRequirements(
    benefitType?: BenefitTypeEnum,
  ): Promise<BenefitRequirementModel[]> {
    try {
      const typeIds = benefitType
        ? [
            benefitType === BenefitTypeEnum.DISCAPACIDAD
              ? BENEFIT_REQUEST_TYPE_IDS.DISCAPACIDAD
              : BENEFIT_REQUEST_TYPE_IDS.TERCERA_EDAD,
          ]
        : [...BENEFIT_ALL_REQUEST_TYPE_IDS];

      const rows = await this.databaseService.query<BenefitRequirementSqlRow>(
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
         WHERE tr.id_tipo_solicitud = ANY($1::int[])
           AND tr.activo = TRUE
         ORDER BY tr.id_tipo_solicitud ASC, tr.orden ASC`,
        [typeIds],
      );
      return rows.map((row) =>
        BenefitProcessSqlAdapter.toRequirementModel(row),
      );
    } catch (error) {
      this.handleDatabaseError(error, 'getRequirements');
    }
  }

  async findConnectionContext(
    connectionId: string,
  ): Promise<BenefitConnectionContext | null> {
    try {
      const rows =
        await this.databaseService.query<BenefitConnectionContextSqlRow>(
          `SELECT
             a.acometida_id,
             a.cliente_id,
             COALESCE(a.clave_catastral, a.acometida_id) AS clave_catastral,
             a.sector,
             a.cuenta,
             a.direccion,
             a.numero_medidor,
             a.estado_id AS estado_acometida_id,
             cea.nombre AS estado_nombre,
             COALESCE(cea.id_estado = 1, false) AS es_servicio_activo
           FROM public.acometida a
           INNER JOIN public.cat_estados_acometida cea
             ON cea.id_estado = a.estado_id
           WHERE a.acometida_id = $1::varchar
              OR a.clave_catastral = $1::varchar
           LIMIT 1`,
          [connectionId],
        );
      if (rows.length === 0) return null;
      return BenefitProcessSqlAdapter.toConnectionContext(rows[0]);
    } catch (error) {
      this.handleDatabaseError(error, 'findConnectionContext');
    }
  }

  async clientExists(clientId: string): Promise<boolean> {
    try {
      const rows = await this.databaseService.query<{ exists_flag: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM public.cliente WHERE cliente_id = $1::varchar
         ) AS exists_flag`,
        [clientId],
      );
      return Boolean(rows[0]?.exists_flag);
    } catch (error) {
      this.handleDatabaseError(error, 'clientExists');
    }
  }

  async findConnectionBenefitStatus(
    connectionId: string,
  ): Promise<BenefitConnectionStatusModel | null> {
    try {
      const rows =
        await this.databaseService.query<BenefitConnectionStatusSqlRow>(
          `SELECT
             a.acometida_id,
             COALESCE(a.clave_catastral, a.acometida_id) AS clave_catastral,
             a.predio_clave_catastral,
             a.sector,
             a.cuenta,
             a.numero_medidor,
             a.direccion,
             a.cliente_id,
             COALESCE(
               e.razon_social,
               e.nombre_comercial,
               NULLIF(TRIM(CONCAT(ci.nombres, ' ', ci.apellidos)), ''),
               a.cliente_id
             ) AS nombre_cliente,
             a.estado_id AS estado_acometida_id,
             cea.nombre AS estado_nombre,
             COALESCE(cea.id_estado = 1, false) AS es_servicio_activo,
             (
               SELECT s.numero_solicitud
               FROM tramites.solicitud s
               WHERE s.id_tipo_solicitud = ANY($2::int[])
                 AND s.acometida_id = a.acometida_id
                 AND s.is_deleted = FALSE
                 AND s.estado NOT IN ('SUMINISTRO_ACTIVO', 'ANULADA')
               ORDER BY s.created_at DESC
               LIMIT 1
             ) AS solicitud_activa
           FROM public.acometida a
           INNER JOIN public.cat_estados_acometida cea
             ON cea.id_estado = a.estado_id
           LEFT JOIN public.ciudadano ci ON ci.ciudadano_id = a.cliente_id
           LEFT JOIN public.empresa e ON e.cliente_id = a.cliente_id
           WHERE a.acometida_id = $1::varchar
              OR a.clave_catastral = $1::varchar
           LIMIT 1`,
          [connectionId, [...BENEFIT_ALL_REQUEST_TYPE_IDS]],
        );

      if (rows.length === 0) return null;
      const baseRow = rows[0];

      const [activeBenefitRows, otherBenefitRows] = await Promise.all([
        this.databaseService.query<BenefitRecordSqlRow>(
          `${this.getBenefitRecordSelectSql()}
           WHERE ab.acometida_id = $1::varchar
             AND ab.estado = 'ACTIVO'
           ORDER BY ab.created_at DESC
           LIMIT 1`,
          [baseRow.acometida_id],
        ),
        this.databaseService.query<BenefitRecordSqlRow>(
          `${this.getBenefitRecordSelectSql()}
           WHERE ab.cliente_id = $1::varchar
             AND ab.acometida_id <> $2::varchar
             AND ab.estado = 'ACTIVO'
           ORDER BY ab.created_at DESC
           LIMIT 1`,
          [baseRow.cliente_id, baseRow.acometida_id],
        ),
      ]);

      const activeBenefit = activeBenefitRows[0]
        ? BenefitProcessSqlAdapter.toBenefitRecordModel(activeBenefitRows[0])
        : null;
      const otherBenefit = otherBenefitRows[0]
        ? BenefitProcessSqlAdapter.toBenefitRecordModel(otherBenefitRows[0])
        : null;

      return BenefitProcessSqlAdapter.toConnectionStatusModel(
        baseRow,
        activeBenefit,
        otherBenefit,
      );
    } catch (error) {
      this.handleDatabaseError(error, 'findConnectionBenefitStatus');
    }
  }

  async hasActiveBenefitRequest(connectionId: string): Promise<string | null> {
    try {
      const rows = await this.databaseService.query<{
        numero_solicitud: string;
      }>(
        `SELECT numero_solicitud
         FROM tramites.solicitud
         WHERE id_tipo_solicitud = ANY($1::int[])
           AND acometida_id = $2::varchar
           AND is_deleted = FALSE
           AND estado NOT IN ('SUMINISTRO_ACTIVO', 'ANULADA')
         ORDER BY created_at DESC
         LIMIT 1`,
        [[...BENEFIT_ALL_REQUEST_TYPE_IDS], connectionId],
      );
      return rows[0]?.numero_solicitud ?? null;
    } catch (error) {
      this.handleDatabaseError(error, 'hasActiveBenefitRequest');
    }
  }

  async createAndSubmitBenefitRequest(
    input: CreateBenefitRequestPersistenceInput,
  ): Promise<CreateBenefitRequestPersistenceOutput> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const internalUserId = await this.resolveInternalUserId(
            client,
            input.userId,
          );

          // 1. Insertar solicitud tipo 5 (Tercera Edad) o 6 (Discapacidad)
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
               $1::integer,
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
              input.requestTypeId,
              input.beneficiaryClientId,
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

          // 2. Asignar analista activo (autoasignación o round-robin)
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
          const transitionComment =
            input.observation ||
            `Solicitud de Beneficio ${input.benefitType === BenefitTypeEnum.DISCAPACIDAD ? 'Discapacidad' : 'Tercera Edad'} enviada con ${linkedCount} documento(s) de respaldo.`;

          await client.query(
            `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::varchar, $3::uuid, $4::text, $5::jsonb)`,
            [
              solicitudId,
              BenefitStatusEnum.DOCS_SUBMITTED,
              actionUserId,
              transitionComment,
              JSON.stringify({
                tipo_beneficio: input.benefitType,
                documentos_adjuntos: linkedCount,
              }),
            ],
          );

          return {
            requestId: solicitudId,
            requestNumber: numeroSolicitud,
            requestTypeId: input.requestTypeId,
            status: BenefitStatusEnum.DOCS_SUBMITTED,
            analystId,
            linkedDocumentsCount: linkedCount,
          };
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'createAndSubmitBenefitRequest');
    }
  }

  async findBenefitRequestSummary(
    requestId: string,
  ): Promise<BenefitRequestModel | null> {
    if (!UUID_REGEX.test(requestId)) return null;
    try {
      const rows = await this.databaseService.query<BenefitRequestSqlRow>(
        `${this.getRequestBaseSelectSql()}
         WHERE s.id_solicitud = $1::uuid
           AND s.id_tipo_solicitud = ANY($2::int[])
           AND s.is_deleted = FALSE
         LIMIT 1`,
        [requestId, [...BENEFIT_ALL_REQUEST_TYPE_IDS]],
      );
      if (rows.length === 0) return null;
      return BenefitProcessSqlAdapter.toRequestModel(rows[0]);
    } catch (error) {
      this.handleDatabaseError(error, 'findBenefitRequestSummary');
    }
  }

  async findBenefitRequestDetail(
    requestId: string,
  ): Promise<BenefitRequestModel | null> {
    if (!UUID_REGEX.test(requestId)) return null;
    try {
      const requestRows =
        await this.databaseService.query<BenefitRequestSqlRow>(
          `${this.getRequestBaseSelectSql()}
           WHERE s.id_solicitud = $1::uuid
             AND s.id_tipo_solicitud = ANY($2::int[])
             AND s.is_deleted = FALSE
           LIMIT 1`,
          [requestId, [...BENEFIT_ALL_REQUEST_TYPE_IDS]],
        );

      if (requestRows.length === 0) return null;
      const requestTypeId = Number(requestRows[0].id_tipo_solicitud);

      const [docRows, historyRows, stepperRows, benefitRows] =
        await Promise.all([
          this.databaseService.query<BenefitDocumentSqlRow>(
            this.getRequestDocumentsSql(),
            [requestId],
          ),
          this.databaseService.query<BenefitRequestHistorySqlRow>(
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
          this.databaseService.query<BenefitRequestStepperSqlRow>(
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
             WHERE id_tipo_solicitud = $1::integer
             ORDER BY orden_flujo ASC`,
            [requestTypeId],
          ),
          this.databaseService.query<BenefitRecordSqlRow>(
            `${this.getBenefitRecordSelectSql()}
             WHERE ab.id_solicitud = $1::uuid
             ORDER BY ab.created_at DESC
             LIMIT 1`,
            [requestId],
          ),
        ]);

      return BenefitProcessSqlAdapter.toRequestModel(
        requestRows[0],
        docRows.map((d) => BenefitProcessSqlAdapter.toDocumentModel(d)),
        historyRows.map((h) => BenefitProcessSqlAdapter.toStatusHistoryItem(h)),
        stepperRows.map((st) => BenefitProcessSqlAdapter.toStepperItem(st)),
        benefitRows[0]
          ? BenefitProcessSqlAdapter.toBenefitRecordModel(benefitRows[0])
          : null,
      );
    } catch (error) {
      this.handleDatabaseError(error, 'findBenefitRequestDetail');
    }
  }

  async findDocumentsByRequestId(
    requestId: string,
  ): Promise<BenefitDocumentModel[]> {
    try {
      const rows = await this.databaseService.query<BenefitDocumentSqlRow>(
        this.getRequestDocumentsSql(),
        [requestId],
      );
      return rows.map((row) => BenefitProcessSqlAdapter.toDocumentModel(row));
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
    input: ValidateBenefitDocumentsPersistenceInput,
  ): Promise<ValidatedBenefitDocumentPersistenceOutput[]> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const validatedAt = new Date();
          const outputs: ValidatedBenefitDocumentPersistenceOutput[] = [];

          for (const decision of input.decisions) {
            const isRejected =
              decision.validationStatus ===
              BenefitDocumentValidationDecisionEnum.RECHAZADO;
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
    input: ResubmitBenefitDocumentsPersistenceInput,
  ): Promise<ResubmitBenefitDocumentsPersistenceOutput> {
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

          const activeDocRows = await client.query<BenefitDocumentSqlRow>(
            this.getRequestDocumentsSql(),
            [input.requestId],
          );
          const activeDocuments = activeDocRows.map((row) =>
            BenefitProcessSqlAdapter.toDocumentModel(row),
          );
          const remainingRejectedCount = activeDocuments.filter(
            (doc) => doc.status === BenefitDocumentStorageStatusEnum.RECHAZADO,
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
                BenefitStatusEnum.DOCS_SUBMITTED,
                actionUserId,
                input.observation ||
                  'Documentación corregida y reenviada para nueva validación',
                JSON.stringify({
                  subsanacion: true,
                  reemplazos: input.replacements,
                }),
              ],
            );

            newStatus = BenefitStatusEnum.DOCS_SUBMITTED;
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

  async advanceBenefitStatus(
    input: AdvanceBenefitStatusPersistenceInput,
  ): Promise<void> {
    try {
      await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const patch: Record<string, unknown> = { ...(input.extraData ?? {}) };
          if (input.conadisCard) {
            patch.carnet_conadis = input.conadisCard;
          }
          if (
            input.disabilityPercentage !== undefined &&
            input.disabilityPercentage !== null
          ) {
            patch.porcentaje_discapacidad = input.disabilityPercentage;
          }
          if (input.expirationDate) {
            patch.fecha_vencimiento = input.expirationDate;
          }

          const internalUserId = await this.resolveInternalUserId(
            client,
            input.userId,
          );

          await client.query(
            `UPDATE tramites.solicitud
             SET id_analista = COALESCE(id_analista, $2::uuid),
                 datos_adicionales = COALESCE(datos_adicionales, '{}'::jsonb) || $3::jsonb,
                 motivo_rechazo = COALESCE($4::text, motivo_rechazo),
                 updated_at = NOW()
             WHERE id_solicitud = $1::uuid`,
            [
              input.requestId,
              internalUserId,
              JSON.stringify(patch),
              input.rejectionReason ?? null,
            ],
          );

          const actionUserId = await this.resolveValidActionUserId(
            client,
            input.userId,
            internalUserId,
          );

          // Al pasar a SUMINISTRO_ACTIVO dispara `trg_tramite_beneficio_completado`
          // que ejecuta `public.fn_aplicar_beneficio_acometida(...)` e inserta en `public.acometida_beneficio`.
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
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'advanceBenefitStatus');
    }
  }

  async executeDirectBenefit(
    input: ExecuteDirectBenefitPersistenceInput,
  ): Promise<string> {
    try {
      return await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const internalUserId = await this.resolveInternalUserId(
            client,
            input.userId,
          );

          const rows = await client.query<{ beneficio_id: string }>(
            `SELECT public.fn_aplicar_beneficio_acometida(
               p_acometida_id := $1::varchar,
               p_cliente_id := $2::varchar,
               p_tipo_beneficio_codigo := $3::varchar,
               p_usuario_id := $4::uuid,
               p_numero_resolucion := $5::varchar,
               p_carnet_conadis := $6::varchar,
               p_porcentaje_discapacidad := $7::numeric,
               p_fecha_inicio := COALESCE($8::date, CURRENT_DATE),
               p_fecha_vencimiento := $9::date,
               p_id_solicitud := $10::uuid,
               p_documento_id := $11::uuid
             ) AS beneficio_id`,
            [
              input.connectionId,
              input.beneficiaryClientId,
              input.benefitType,
              internalUserId,
              input.resolutionNumber,
              input.conadisCard,
              input.disabilityPercentage,
              input.startDate,
              input.expirationDate,
              input.requestId && UUID_REGEX.test(input.requestId)
                ? input.requestId
                : null,
              input.documentId && UUID_REGEX.test(input.documentId)
                ? input.documentId
                : null,
            ],
          );

          return rows[0].beneficio_id;
        },
      );
    } catch (error) {
      this.handleDatabaseError(error, 'executeDirectBenefit');
    }
  }

  async revokeBenefit(
    input: RevokeBenefitPersistenceInput,
  ): Promise<BenefitRecordModel> {
    if (!UUID_REGEX.test(input.benefitId)) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `Identificador de beneficio inválido: ${input.benefitId}`,
      });
    }
    try {
      await this.databaseService.transaction(
        async (client: IDatabaseClient) => {
          const updated = await client.query<{
            id_acometida_beneficio: string;
          }>(
            `UPDATE public.acometida_beneficio
             SET estado = 'REVOCADO',
                 fecha_fin = CURRENT_DATE,
                 motivo_finalizacion = $2::varchar,
                 updated_at = NOW()
             WHERE id_acometida_beneficio = $1::uuid
               AND estado = 'ACTIVO'
             RETURNING id_acometida_beneficio`,
            [input.benefitId, input.terminationReason],
          );

          if (updated.length === 0) {
            throw new RpcException({
              statusCode: statusCode.NOT_FOUND,
              message: `No se encontró un beneficio activo con ID ${input.benefitId}.`,
            });
          }
        },
      );

      const record = await this.findBenefitRecordById(input.benefitId);
      if (!record) {
        throw new RpcException({
          statusCode: statusCode.INTERNAL_SERVER_ERROR,
          message: `Beneficio ${input.benefitId} revocado pero no pudo recuperarse.`,
        });
      }
      return record;
    } catch (error) {
      this.handleDatabaseError(error, 'revokeBenefit');
    }
  }

  async listBenefitRequests(
    criteria: ListBenefitRequestsCriteria,
  ): Promise<{ items: BenefitRequestModel[]; total: number }> {
    try {
      const conditions: string[] = [
        's.id_tipo_solicitud = ANY($1::int[])',
        's.is_deleted = FALSE',
      ];
      const params: unknown[] = [[...BENEFIT_ALL_REQUEST_TYPE_IDS]];

      if (criteria.status) {
        params.push(criteria.status);
        conditions.push(`s.estado = $${params.length}::varchar`);
      }
      if (criteria.benefitType === 'TERCERA_EDAD') {
        params.push(BENEFIT_REQUEST_TYPE_IDS.TERCERA_EDAD);
        conditions.push(`s.id_tipo_solicitud = $${params.length}::integer`);
      } else if (criteria.benefitType === 'DISCAPACIDAD') {
        params.push(BENEFIT_REQUEST_TYPE_IDS.DISCAPACIDAD);
        conditions.push(`s.id_tipo_solicitud = $${params.length}::integer`);
      }
      if (criteria.connectionId) {
        params.push(`%${criteria.connectionId}%`);
        conditions.push(
          `(s.acometida_id ILIKE $${params.length} OR s.clave_catastral ILIKE $${params.length} OR s.numero_solicitud ILIKE $${params.length})`,
        );
      }
      if (criteria.clientId) {
        params.push(criteria.clientId);
        conditions.push(`s.id_cliente = $${params.length}::varchar`);
      }
      if (criteria.analystId && UUID_REGEX.test(criteria.analystId)) {
        params.push(criteria.analystId);
        conditions.push(`s.id_analista = $${params.length}::uuid`);
      }

      const whereClause = `WHERE ${conditions.join(' AND ')}`;
      const countRows = await this.databaseService.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM tramites.solicitud s ${whereClause}`,
        params,
      );
      const total = Number(countRows[0]?.total ?? 0);

      params.push(criteria.limit, criteria.offset);
      const limitIdx = params.length - 1;
      const offsetIdx = params.length;

      const rows = await this.databaseService.query<BenefitRequestSqlRow>(
        `${this.getRequestBaseSelectSql()}
         ${whereClause}
         ORDER BY s.created_at DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        params,
      );

      return {
        items: rows.map((row) => BenefitProcessSqlAdapter.toRequestModel(row)),
        total,
      };
    } catch (error) {
      this.handleDatabaseError(error, 'listBenefitRequests');
    }
  }

  async listBenefitRecords(
    criteria: ListBenefitRecordsCriteria,
  ): Promise<{ items: BenefitRecordModel[]; total: number }> {
    try {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (criteria.connectionId) {
        params.push(`%${criteria.connectionId}%`);
        conditions.push(
          `(ab.acometida_id ILIKE $${params.length} OR ab.numero_resolucion ILIKE $${params.length})`,
        );
      }
      if (criteria.clientId) {
        params.push(criteria.clientId);
        conditions.push(`ab.cliente_id = $${params.length}::varchar`);
      }
      if (criteria.benefitType === 'TERCERA_EDAD') {
        conditions.push(`tb.codigo = 'TERCERA_EDAD'`);
      } else if (criteria.benefitType === 'DISCAPACIDAD') {
        conditions.push(`tb.codigo = 'DISCAPACIDAD'`);
      }
      if (criteria.status) {
        params.push(criteria.status);
        conditions.push(`ab.estado = $${params.length}::varchar`);
      }

      const whereClause =
        conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      const countRows = await this.databaseService.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM public.acometida_beneficio ab
         INNER JOIN public.cat_tipo_beneficio tb
           ON tb.id_tipo_beneficio = ab.tipo_beneficio_id
         ${whereClause}`,
        params,
      );
      const total = Number(countRows[0]?.total ?? 0);

      params.push(criteria.limit, criteria.offset);
      const limitIdx = params.length - 1;
      const offsetIdx = params.length;

      const rows = await this.databaseService.query<BenefitRecordSqlRow>(
        `${this.getBenefitRecordSelectSql()}
         ${whereClause}
         ORDER BY ab.created_at DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        params,
      );

      return {
        items: rows.map((row) =>
          BenefitProcessSqlAdapter.toBenefitRecordModel(row),
        ),
        total,
      };
    } catch (error) {
      this.handleDatabaseError(error, 'listBenefitRecords');
    }
  }

  async findBenefitRecordById(
    benefitId: string,
  ): Promise<BenefitRecordModel | null> {
    if (!UUID_REGEX.test(benefitId)) return null;
    try {
      const rows = await this.databaseService.query<BenefitRecordSqlRow>(
        `${this.getBenefitRecordSelectSql()}
         WHERE ab.id_acometida_beneficio = $1::uuid
         LIMIT 1`,
        [benefitId],
      );
      if (rows.length === 0) return null;
      return BenefitProcessSqlAdapter.toBenefitRecordModel(rows[0]);
    } catch (error) {
      this.handleDatabaseError(error, 'findBenefitRecordById');
    }
  }

  async findBenefitRecordByRequestId(
    requestId: string,
  ): Promise<BenefitRecordModel | null> {
    if (!UUID_REGEX.test(requestId)) return null;
    try {
      const rows = await this.databaseService.query<BenefitRecordSqlRow>(
        `${this.getBenefitRecordSelectSql()}
         WHERE ab.id_solicitud = $1::uuid
         ORDER BY ab.created_at DESC
         LIMIT 1`,
        [requestId],
      );
      if (rows.length === 0) return null;
      return BenefitProcessSqlAdapter.toBenefitRecordModel(rows[0]);
    } catch (error) {
      this.handleDatabaseError(error, 'findBenefitRecordByRequestId');
    }
  }

  async findBenefitRecordsByConnectionId(
    connectionId: string,
  ): Promise<BenefitRecordModel[]> {
    try {
      const rows = await this.databaseService.query<BenefitRecordSqlRow>(
        `${this.getBenefitRecordSelectSql()}
         WHERE ab.acometida_id = $1::varchar
         ORDER BY ab.created_at DESC`,
        [connectionId],
      );
      return rows.map((row) =>
        BenefitProcessSqlAdapter.toBenefitRecordModel(row),
      );
    } catch (error) {
      this.handleDatabaseError(error, 'findBenefitRecordsByConnectionId');
    }
  }

  async findNotificationRecipientBySolicitudId(
    requestId: string,
  ): Promise<string | null> {
    if (!UUID_REGEX.test(requestId)) return null;
    try {
      const rows = await this.databaseService.query<{
        recipient_id: string | null;
      }>(
        `SELECT COALESCE(
           cu.cliente_usuario_id::text,
           s.id_usuario::text
         ) AS recipient_id
         FROM tramites.solicitud s
         LEFT JOIN public.cliente_usuario cu
           ON cu.cliente_id = s.id_cliente
          AND cu.activo = TRUE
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
