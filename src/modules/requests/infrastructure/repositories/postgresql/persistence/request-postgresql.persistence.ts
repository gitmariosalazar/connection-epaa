import { Injectable } from '@nestjs/common';
import { InterfaceConnectionRequestRepository } from '../../../../domain/contracts/new-connection-request.interface.repository';
import { DatabaseAbstract } from '../../../../../../shared/connections/database/abstract/abstract.database';
import { RequestModel } from '../../../../domain/schemas/models/RequestModel';
import {
  DashboardKpisSqlResult,
  ExpedienteSqlResult,
  HistorialEstadoSqlResult,
  RequestDetailByClientSqlResult,
  RequestSqlResult,
  SolicitudOrdenTrabajoSqlResult,
  TrackingSolicitudSqlResult,
} from '../../../interfaces/sql/request.sql.result';
import { RequestAdapter } from '../../../adapters/request.adapter';
import {
  DashboardKpisResponse,
  ExpedienteResponse,
  HistorialEstadoResponse,
  RequestDetailByClientResponse,
  SolicitudOrdenTrabajoResponse,
  TrackingSolicitudResponse,
} from '../../../../application/dto/response/request-queries.response';
import {
  SubmitWithDocumentsRequest,
  SubmitWithDocumentsResponse,
} from '../../../../application/dto/request/submit-with-documents.request';
import { DocumentAdditionalDescriptionResolver } from '../../../../domain/services/document-additional-description.resolver';
import { CLIENT_RECIPIENT_BY_CLIENT_OR_USER_SQL } from '../../../../../../shared/persistence/client-recipient.query';
import { SolicitudIntakeChannelPolicy } from '../../../../domain/policies/solicitud-intake-channel.policy';
import { SubmitCorrectionsRequest } from '../../../../application/dto/request/submit-corrections.request';
import { UploadFileService } from '../../../../../documents/application/services/upload-file.service';

@Injectable()
export class RequestPostgreSQLPersistence implements InterfaceConnectionRequestRepository {
  constructor(
    private readonly databaseSService: DatabaseAbstract,
    private readonly uploadFileService: UploadFileService,
  ) {}

  async createConnectionRequest(
    request: RequestModel,
  ): Promise<RequestModel | null> {
    const requestTypeId = (request as any).requestTypeId ? Number((request as any).requestTypeId) : 1;
    const query: string = `
    INSERT INTO tramites.solicitud (
        id_tipo_solicitud, id_cliente, tipo_persona, tipo_acometida, uso_predio, direccion, clave_catastral, geom, datos_adicionales  
    ) VALUES (  
        $1, $2, $3, $4, $5, $6, $7, CASE WHEN CAST($8 AS text) IS NULL THEN NULL ELSE ST_GeomFromText(CAST($8 AS text), 4326) END, $9
    ) RETURNING
      id_solicitud AS request_id,
      id_cliente AS client_id,
      tipo_persona AS person_type,
      tipo_acometida AS connection_type,
      uso_predio AS property_use,
      direccion AS address,
      clave_catastral AS cadastral_key,
      ST_AsText(geom) AS geom,
      estado AS status,
      datos_adicionales AS additional_info,
      id_analista AS analystic_id,
      created_at,
      updated_at;
    `;

    const values = [
      requestTypeId,
      request.clientId,
      request.personType,
      request.connectionType,
      request.propertyUse,
      request.address,
      request.cadastralKey,
      request.geom,
      JSON.stringify(request.additionalInfo ?? {}),
    ];

    try {
      const result = await this.databaseSService.query<RequestSqlResult>(
        query,
        values,
      );
      if (result.length > 0) {
        const model: RequestModel = RequestAdapter.toRequestModelFromSqlResult(
          result[0],
        );
        return model;
      }
      return null;
    } catch (error) {
      console.error('Error creating new connection request:', error);
      throw error;
    }
  }

  async updateConnectionRequest(
    requestId: string,
    updateData: Partial<RequestModel>,
  ): Promise<RequestModel | null> {
    const existingRequest: RequestModel | null =
      await this.getConnectionRequestById(requestId);
    if (!existingRequest) {
      return null;
    }

    const updatedRequest: RequestModel = {
      ...existingRequest,
      ...updateData,
      updatedAt: new Date(),
    };

    const query: string = `
        UPDATE tramites.solicitud
        SET
          direccion = $1,
          clave_catastral = $2,
          geom = CASE WHEN CAST($3 AS text) IS NULL THEN NULL ELSE ST_GeomFromText(CAST($3 AS text), 4326) END,
          datos_adicionales = $4,
          id_analista = $5,
          updated_at = $6
        WHERE id_solicitud = $7 AND is_deleted = FALSE
        RETURNING
          id_solicitud AS request_id,
          id_cliente AS client_id,
          tipo_persona AS person_type,
          tipo_acometida AS connection_type,
          uso_predio AS property_use,
          direccion AS address,
          clave_catastral AS cadastral_key,
          ST_AsText(geom) AS geom,
          estado AS status,
          datos_adicionales AS additional_info,
          id_analista AS analystic_id,
          created_at,
          updated_at;
      `;

    const values = [
      updatedRequest.address,
      updatedRequest.cadastralKey,
      updatedRequest.geom,
      JSON.stringify(updatedRequest.additionalInfo ?? {}),
      updatedRequest.analysticId,
      updatedRequest.updatedAt,
      requestId,
    ];

    const result = await this.databaseSService.query<RequestSqlResult>(
      query,
      values,
    );

    if (result.length > 0) {
      const model: RequestModel = RequestAdapter.toRequestModelFromSqlResult(
        result[0],
      );
      return model;
    }
    return null;
  }

  async getConnectionRequestById(
    requestId: string,
  ): Promise<RequestModel | null> {
    const query: string = `
        SELECT
          id_solicitud AS request_id,
          id_cliente AS client_id,
          tipo_persona AS person_type,
          tipo_acometida AS connection_type,
          uso_predio AS property_use,
          direccion AS address,
          clave_catastral AS cadastral_key,
          ST_AsText(geom) AS geom,
          estado AS status,
          datos_adicionales AS additional_info,
          id_analista AS analystic_id,
          created_at,
          updated_at
        FROM tramites.solicitud
        WHERE id_solicitud = $1 AND is_deleted = FALSE;
      `;

    const result = await this.databaseSService.query<RequestSqlResult>(query, [
      requestId,
    ]);

    if (result.length > 0) {
      const model: RequestModel = RequestAdapter.toRequestModelFromSqlResult(
        result[0],
      );
      return model;
    }
    return null;
  }

  async findAllConnectionRequests(
    limit: number,
    offset: number,
    status?: string,
  ): Promise<RequestModel[]> {
    const query: string = `
        SELECT
          id_solicitud AS request_id,
          id_cliente AS client_id,
          tipo_persona AS person_type,
          tipo_acometida AS connection_type,
          uso_predio AS property_use,
          direccion AS address,
          clave_catastral AS cadastral_key,
          ST_AsText(geom) AS geom,
          estado AS status,
          datos_adicionales AS additional_info,
          id_analista AS analystic_id,
          created_at,
          updated_at
        FROM tramites.solicitud
        WHERE is_deleted = FALSE
          AND ($3::text IS NULL OR estado = $3)
        ORDER BY created_at DESC
        LIMIT $1 OFFSET $2;
      `;

    const result = await this.databaseSService.query<RequestSqlResult>(query, [
      limit,
      offset,
      status ?? null,
    ]);

    return result.map((row) => RequestAdapter.toRequestModelFromSqlResult(row));
  }

  async deleteConnectionRequest(requestId: string): Promise<boolean> {
    const query: string = `
      UPDATE tramites.solicitud
      SET 
        is_deleted = TRUE,
        deleted_at = NOW()
      WHERE id_solicitud = $1 AND is_deleted = FALSE;
      `;

    const result = await this.databaseSService.execute(query, [requestId]);
    return result.affectedRows > 0;
  }

  /**
   * Asignación MANUAL de analista, elegida desde el frontend. Solo tiene
   * efecto si la solicitud aún no tiene analista (no pisa la autoasignación/
   * round-robin de submitWithDocuments) y si el usuario indicado es
   * realmente un analista activo (mismas reglas que el round-robin).
   */
  async assignAnalystToRequest(
    solicitudId: string,
    analystId: string,
  ): Promise<{ solicitudId: string; analystId: string }> {
    return this.databaseSService.transaction(async (client) => {
      const solicitudRows = await client.query<{
        id_analista: string | null;
      }>(
        `SELECT id_analista FROM tramites.solicitud WHERE id_solicitud = $1 FOR UPDATE`,
        [solicitudId],
      );
      if (solicitudRows.length === 0) {
        throw new Error(`Solicitud ${solicitudId} no encontrada`);
      }
      if (solicitudRows[0].id_analista) {
        throw new Error(
          `La solicitud ${solicitudId} ya tiene un analista asignado`,
        );
      }

      const analystRows = await client.query<{ usuario_id: string }>(
        `SELECT e.usuario_id
         FROM public.empleados e
         INNER JOIN public.usuarios u ON u.usuario_id = e.usuario_id
         WHERE e.usuario_id = $1
           AND e.cargo_id = 14
           AND e.estado_empleado_id = 1
           AND u.activo = TRUE
         LIMIT 1`,
        [analystId],
      );
      if (analystRows.length === 0) {
        throw new Error(`El usuario ${analystId} no es un analista activo`);
      }

      await client.query(
        `UPDATE tramites.solicitud SET id_analista = $1 WHERE id_solicitud = $2`,
        [analystId, solicitudId],
      );

      return { solicitudId, analystId };
    });
  }

  /**
   * Transición de estado segura: SIEMPRE via fn_cambiar_estado_solicitud.
   * Nunca usar UPDATE tramites.solicitud SET estado = ... directamente.
   */
  async changeRequestStatus(
    solicitudId: string,
    newStatus: string,
    userId: string,
    comment: string,
  ): Promise<void> {
    await this.databaseSService.query(
      `SELECT tramites.fn_cambiar_estado_solicitud($1, $2, $3, $4)`,
      [solicitudId, newStatus, userId, comment],
    );
  }

  async submitWithDocuments(
    dto: SubmitWithDocumentsRequest,
  ): Promise<SubmitWithDocumentsResponse> {
    return this.databaseSService.transaction(async (client) => {
      // PASO 1: Crear la solicitud (inicia en DRAFT automáticamente)
      const requestTypeId = dto.requestTypeId ? Number(dto.requestTypeId) : 1;

      // id_usuario en tramites.solicitud tiene FK hacia public.usuarios (empleados/analistas).
      // Si el trámite proviene del portal de clientes, el userId es de cliente_usuario, por lo que id_usuario debe ser NULL.
      let internalUserId: string | null = null;
      if (dto.userId) {
        const userExists = await client.query<{ usuario_id: string }>(
          `SELECT usuario_id FROM public.usuarios WHERE usuario_id = $1 LIMIT 1`,
          [dto.userId],
        );
        if (userExists.length > 0) {
          internalUserId = dto.userId;
        }
      }

      const intakeChannel = SolicitudIntakeChannelPolicy.resolve(
        dto.intakeChannel,
        internalUserId !== null,
      );
      const enrichedAdditionalInfo =
        SolicitudIntakeChannelPolicy.enrichAdditionalInfo(
          dto.additionalInfo,
          intakeChannel,
        );

      const solicitudRows = await client.query<{
        id_solicitud: string;
        numero_solicitud: string;
      }>(
        `INSERT INTO tramites.solicitud (
            id_tipo_solicitud, id_cliente, id_usuario, tipo_persona, tipo_acometida, uso_predio,
            direccion, clave_catastral, geom, datos_adicionales, acometida_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8,
            CASE WHEN $9::float IS NOT NULL AND $10::float IS NOT NULL
                 THEN ST_SetSRID(ST_MakePoint($9::float, $10::float), 4326)
                 ELSE NULL END,
            $11::jsonb,
            $12)
         RETURNING id_solicitud, numero_solicitud`,
        [
          requestTypeId,
          dto.clientId,
          internalUserId,
          dto.personType,
          dto.connectionType,
          dto.propertyUse,
          dto.address,
          dto.cadastralKey,
          dto.longitude ?? null,
          dto.latitude ?? null,
          JSON.stringify(enrichedAdditionalInfo),
          dto.acometidaId ?? null,
        ],
      );
      const solicitudId = solicitudRows[0].id_solicitud;
      const numeroSolicitud = solicitudRows[0].numero_solicitud; // SOL-EPAA-2026-0000035

      // PASO 2: Si el usuario autenticado es analista activo, se autoasigna.
      // En caso contrario, aplicar round-robin entre analistas activos.
      const loggedAnalystRows = await client.query<{ usuario_id: string }>(
        `SELECT e.usuario_id
         FROM public.empleados e
         INNER JOIN public.usuarios u ON u.usuario_id = e.usuario_id
         WHERE e.usuario_id = $1
           AND e.cargo_id IN (12, 14, 18, 19, 23)
           AND e.estado_empleado_id = 1
           AND u.activo = TRUE
         LIMIT 1`,
        [dto.userId],
      );

      let analistaId: string | null = loggedAnalystRows[0]?.usuario_id ?? null;

      if (!analistaId) {
        // Fallback concurrente seguro: round-robin con bloqueo de fila.
        // FOR UPDATE SKIP LOCKED evita que dos transacciones asignen al mismo analista al mismo tiempo.
        const analistaRows = await client.query<{ usuario_id: string }>(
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
        analistaId = analistaRows[0]?.usuario_id ?? null;

        // Si aún no hay analista, asignar el primer usuario analista o admin activo
        if (!analistaId) {
          const fallbackRows = await client.query<{ usuario_id: string }>(
            `SELECT usuario_id FROM public.usuarios WHERE activo = TRUE ORDER BY created_at ASC LIMIT 1`,
          );
          analistaId = fallbackRows[0]?.usuario_id ?? null;
        }
      }

      // PASO 3: Asignar el analista a la solicitud (misma transacción — atómico)
      if (analistaId) {
        await client.query(
          `UPDATE tramites.solicitud SET id_analista = $1 WHERE id_solicitud = $2`,
          [analistaId, solicitudId],
        );
      }

      // PASO 4: Resolver nombres oficiales de tipos de documento en un solo batch
      const docsToInsert = dto.documents ?? [];
      const numericTypeIds = Array.from(
        new Set(
          docsToInsert
            .map((doc) => Number(doc.documentTypeId))
            .filter((id) => Number.isInteger(id) && id > 0),
        ),
      );

      const documentTypeNameById = new Map<number, string>();
      if (numericTypeIds.length > 0) {
        const typeRows = await client.query<{
          readonly id: number;
          readonly nombre: string;
        }>(
          `SELECT id, nombre
           FROM acometidas.catalogo_tipo_documento
           WHERE id = ANY($1::int[])`,
          [numericTypeIds],
        );
        for (const row of typeRows) {
          documentTypeNameById.set(Number(row.id), row.nombre);
        }
      }

      // Guardar cada archivo en storage y hacer INSERT batch incluyendo descripcion_adicional
      for (const doc of docsToInsert) {
        // Si viene fileUrl ya no se vuelve a guardar: solo se registra la referencia
        const stored = await this.uploadFileService.uploadDocument({
          fileBase64: doc.fileBase64,
          fileUrl: doc.fileUrl,
          hashSha256: doc.hashSha256,
          originalName: doc.originalName,
          mimeType: doc.mimeType,
          sizeInBytes: doc.sizeInBytes,
        });

        const numericTypeId = Number(doc.documentTypeId);
        const catalogTypeName = Number.isInteger(numericTypeId)
          ? documentTypeNameById.get(numericTypeId)
          : undefined;
        const resolvedAdditionalDescription =
          DocumentAdditionalDescriptionResolver.resolve(
            catalogTypeName,
            doc.descriptionAdditional,
            doc.originalName,
          );

        await client.query(
          `INSERT INTO acometidas.documento_adjunto (
              id_solicitud, id_tipo_documento, url_archivo,
              nombre_original, mime_type, tamano_bytes, hash_sha256,
              descripcion_adicional
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            solicitudId,
            doc.documentTypeId,
            stored.fileUrl,
            doc.originalName,
            stored.mimeType,
            stored.sizeInBytes,
            stored.hashSha256,
            resolvedAdditionalDescription,
          ],
        );
      }

      // PASO 5: Transición DRAFT → DOCS_SUBMITTED
      // p_id_usuario espera UUID del usuario autenticado, NO el clientId (cédula)
      await client.query(
        `SELECT tramites.fn_cambiar_estado_solicitud($1, $2, $3, $4)`,
        [
          solicitudId,
          'DOCS_SUBMITTED',
          dto.userId,
          SolicitudIntakeChannelPolicy.buildInitialSubmissionComment(
            intakeChannel,
          ),
        ],
      );

      // Resolver cuenta web real del ciudadano (null si acudió presencialmente sin cuenta web)
      const clientRecipientRows = await client.query<{ user_id: string }>(
        CLIENT_RECIPIENT_BY_CLIENT_OR_USER_SQL,
        [dto.clientId, dto.userId ?? ''],
      );
      const clienteUsuarioId = clientRecipientRows[0]?.user_id ?? null;

      return {
        solicitudId,
        numeroSolicitud, // SOL-EPAA-2026-XXXXXXX — generado por el trigger
        estado: 'DOCS_SUBMITTED',
        documentosInsertados: dto.documents?.length ?? 0,
        analistaId,
        clienteUsuarioId,
        intakeChannel,
      };
    });
  }

  async submitCorrections(dto: SubmitCorrectionsRequest): Promise<void> {
    return this.databaseSService.transaction(async (client) => {
      // 1. Guardar cada archivo corregido y actualizar el registro existente en documento_adjunto
      for (const doc of dto.documents ?? []) {
        // Si viene fileUrl ya no se vuelve a guardar: solo se registra la referencia
        const stored = await this.uploadFileService.uploadDocument({
          fileBase64: doc.fileBase64,
          fileUrl: doc.fileUrl,
          hashSha256: doc.hashSha256,
          originalName: doc.originalName,
          mimeType: doc.mimeType,
          sizeInBytes: doc.sizeInBytes,
        });

        await client.query(
          `UPDATE acometidas.documento_adjunto
           SET url_archivo = $1,
               nombre_original = $2,
               mime_type = $3,
               tamano_bytes = $4,
               hash_sha256 = $5,
               estado_validacion = 'CORREGIDO',
               observacion = NULL,
               id_validador = NULL,
               updated_at = NOW()
           WHERE id_documento = $6`,
          [
            stored.fileUrl,
            doc.originalName,
            stored.mimeType,
            stored.sizeInBytes,
            stored.hashSha256,
            doc.documentId,
          ],
        );
      }

      // 2. Transición DOCS_REJECTED → DOCS_SUBMITTED (vuelve a revisión)
      await client.query(
        `SELECT tramites.fn_cambiar_estado_solicitud($1, $2, $3, $4)`,
        [
          dto.solicitudId,
          'DOCS_SUBMITTED',
          dto.userId,
          'Corrección de documentos enviada en lote por el cliente',
        ],
      );
    });
  }

  // ── Consultas enriquecidas para el frontend ──────────────────────────────

  async getExpedienteBySolicitudId(
    solicitudId: string,
  ): Promise<ExpedienteResponse | null> {
    const result = await this.databaseSService.query<ExpedienteSqlResult>(
      `
        SELECT
            s.id_solicitud AS solicitud_id,
            s.numero_solicitud AS solicitud_numero,
            s.estado,
            s.tipo_persona,
            s.tipo_acometida,
            s.uso_predio,
            s.direccion,
            s.clave_catastral,
            ST_AsText(s.geom) AS coordenadas,
            s.datos_adicionales,
            s.created_at AS fecha_solicitud,
            s.updated_at,
            EXTRACT(DAY FROM (NOW() - s.created_at))::INT AS dias_en_proceso,
            s.id_cliente AS cliente_id,
            a.username AS analista_username,
            concat(emp.nombres, ' ', emp.apellidos) AS analista_nombre,

            -- Documentos como JSON array
            COALESCE(
                (SELECT json_agg(jsonb_build_object(
                    'id', d.id_documento,
                    'tipodocumento', d.id_tipo_documento,
                    'descripcionAdicional', d.descripcion_adicional,
                    'url', d.url_archivo,
                    'estadoValidacion', d.estado_validacion,
                    'observacion', d.observacion
                ))
                 FROM acometidas.documento_adjunto d
                 WHERE d.id_solicitud = s.id_solicitud AND d.is_deleted = FALSE
                ),
                '[]'
            ) AS documentos,

            -- Factura
            f.id_factura,
            f.numero_factura,
            f.monto AS monto_factura,
            f.estado AS estado_pago,
            f.fecha_vencimiento,
            f.fecha_pago,
            f.metodo_pago,
            f.url_comprobante AS url_comprobante,

            -- Informe
            i.id_informe,
            i.resultado AS resultado_informe,
            i.costo_materiales,
            i.costo_mano_obra,
            i.costo_total,
            i.aprobado AS informe_aprobado,
            i.motivo_rechazo,
            i.url_informe_firmado,

            -- Contrato
            c.id_contrato,
            c.numero_contrato,
            c.estado_firma,
            c.valor_total,
            c.url_contrato_firmado,
            c.url_contrato_agua_generado,
            c.url_contrato_canalizacion_generado,
            c.url_contrato_agua_firmado,
            c.url_contrato_canalizacion_firmado,
            c.observacion_firma,

            -- Registro catastral
            r.numero_cuenta,
            r.numero_medidor,
            r.activo AS servicio_activo,
            r.fecha_activacion,
          -- Timeline (JSON ordenado)
          (SELECT jsonb_agg(
              jsonb_build_object(
                  'estado',         h.estado_nuevo,
                  'estadoLabel',    ces2.nombre,
                  'estadoAnterior', h.estado_anterior,
                  'fecha',          h.fecha_cambio,
                  'comentario',     h.comentario
              ) ORDER BY h.fecha_cambio
           )
           FROM tramites.solicitud_historial h
           JOIN tramites.cat_estado_solicitud ces2 ON ces2.codigo = h.estado_nuevo
           WHERE h.id_solicitud = s.id_solicitud
          ) AS historial
        FROM tramites.solicitud s
        LEFT JOIN public.usuarios a ON a.usuario_id = s.id_analista
        LEFT JOIN empleados emp ON a.usuario_id = emp.usuario_id
        LEFT JOIN acometidas.factura_inspeccion f ON f.id_solicitud = s.id_solicitud
        LEFT JOIN acometidas.informe_inspeccion i ON i.id_solicitud = s.id_solicitud AND i.is_deleted = FALSE
        LEFT JOIN acometidas.contrato_servicio c ON c.id_solicitud = s.id_solicitud AND c.is_deleted = FALSE
        LEFT JOIN acometidas.registro_catastral r ON r.id_solicitud = s.id_solicitud AND r.is_deleted = FALSE

        WHERE s.id_solicitud = $1
          AND s.is_deleted = FALSE;
      `,
      [solicitudId],
    );
    if (result.length === 0) return null;
    return RequestAdapter.toExpedienteResponseFromSqlResult(result[0]);
  }

  async getRequestDetailByRequestIdOrNumber(
    requestNumberOrId: string,
  ): Promise<RequestDetailByClientResponse | null> {
    const result =
      await this.databaseSService.query<RequestDetailByClientSqlResult>(
        `SELECT
            -- Datos básicos de la solicitud
            s.id_solicitud AS solicitud_id,
            s.numero_solicitud AS solicitud_numero,
            s.estado,
            s.tipo_persona,
            s.tipo_acometida,
            s.uso_predio,
            s.direccion,
            s.clave_catastral,
            ST_AsText(s.geom) AS coordenadas,
            s.datos_adicionales,
            s.created_at AS fecha_solicitud,
            s.updated_at,
            EXTRACT(DAY FROM (NOW() - s.created_at))::INT AS dias_en_proceso,
            s.id_cliente AS cliente_id,

            -- Analista asignado
            a.username AS analista_username,
            concat(emp.nombres, ' ', emp.apellidos) AS analista_nombre,

            -- Documentos agrupados como JSON array
            COALESCE(
                (SELECT json_agg(jsonb_build_object(
                    'id', d.id_documento,
                    'tipodocumento', d.id_tipo_documento,
                    'descripcionAdicional', d.descripcion_adicional,
                    'url', d.url_archivo,
                    'estadoValidacion', d.estado_validacion,
                    'observacion', d.observacion
                ))
                 FROM acometidas.documento_adjunto d
                 WHERE d.id_solicitud = s.id_solicitud AND d.is_deleted = FALSE
                ),
                '[]'
            ) AS documentos,

            -- Detalle de Factura
            f.id_factura,
            f.numero_factura,
            f.monto AS monto_factura,
            f.estado AS estado_pago,
            f.fecha_vencimiento,
            f.fecha_pago,
            f.metodo_pago,
            f.url_comprobante AS url_comprobante,

            -- Detalle del Informe de Inspección
            i.id_informe,
            i.resultado AS resultado_informe,
            i.costo_materiales,
            i.costo_mano_obra,
            i.costo_total,
            i.aprobado AS informe_aprobado,
            i.motivo_rechazo,
            i.url_informe_firmado,

            -- Detalle del Contrato
            c.id_contrato,
            c.numero_contrato AS numero_contrato,
            c.estado_firma,
            c.valor_total,
            c.url_contrato_firmado,
            c.url_contrato_agua_generado,
            c.url_contrato_canalizacion_generado,
            c.url_contrato_agua_firmado,
            c.url_contrato_canalizacion_firmado,
            c.observacion_firma,

            -- Detalle del Registro Catastral final
            r.numero_cuenta,
            r.numero_medidor,
            r.activo AS servicio_activo,
            r.fecha_activacion,

            -- Client Data (Empresa)
            CASE
                WHEN e.ruc IS NOT NULL THEN
                    jsonb_build_object(
                        'company_id', e.empresa_id,
                        'commercial_name', e.nombre_comercial,
                        'business_name', e.razon_social,
                        'ruc', e.ruc,
                        'address', e.direccion,
                        'parish_id', e.parroquia_id,
                        'country', e.pais,
                        'client_id', e.cliente_id,
                        'phones', cc.phones,
                        'emails', cc.correos
                    )
                ELSE NULL
            END AS company,

            -- Person Data (Ciudadano)
            CASE
                WHEN ci.ciudadano_id IS NOT NULL THEN
                    jsonb_build_object(
                        'person_id', ci.ciudadano_id,
                        'first_name', ci.nombres,
                        'last_name', ci.apellidos,
                        'birth_date', ci.fecha_nacimiento,
                        'is_deceased', ci.fallecido,
                        'gender_id', ci.sexo_id,
                        'civil_status_id', ci.estado_civil_id,
                        'profession_id', ci.profesion_id,
                        'parish_id', ci.parroquia_id,
                        'address', ci.direccion,
                        'country', ci.pais_origen,
                        'phones', cc.phones,
                        'emails', cc.correos
                    )
                ELSE NULL
            END AS person,
            -- Timeline (JSON ordenado)
            (SELECT jsonb_agg(
                jsonb_build_object(
                    'estado',         h.estado_nuevo,
                    'estadoLabel',    ces2.nombre,
                    'estadoAnterior', h.estado_anterior,
                    'fecha',          h.fecha_cambio,
                    'comentario',     h.comentario
                ) ORDER BY h.fecha_cambio
             )
             FROM tramites.solicitud_historial h
             JOIN tramites.cat_estado_solicitud ces2 ON ces2.codigo = h.estado_nuevo
             WHERE h.id_solicitud = s.id_solicitud
            ) AS historial

        FROM tramites.solicitud s
        LEFT JOIN public.usuarios a ON a.usuario_id = s.id_analista
        LEFT JOIN empleados emp ON a.usuario_id = emp.usuario_id
        LEFT JOIN acometidas.factura_inspeccion f
            ON f.id_solicitud = s.id_solicitud
        LEFT JOIN acometidas.informe_inspeccion i
            ON i.id_solicitud = s.id_solicitud
           AND i.is_deleted = FALSE
        LEFT JOIN acometidas.contrato_servicio c
            ON c.id_solicitud = s.id_solicitud
           AND c.is_deleted = FALSE
        LEFT JOIN acometidas.registro_catastral r
            ON r.id_solicitud = s.id_solicitud
           AND r.is_deleted = FALSE
        LEFT JOIN public.cliente_usuario cu ON cu.cliente_id = s.id_cliente
        LEFT JOIN ciudadano ci ON ci.ciudadano_id = cu.cliente_id
        LEFT JOIN empresa e ON e.ruc = cu.cliente_id
        LEFT JOIN cliente_contacto cc ON cc.cliente_id = cu.cliente_id

        WHERE (s.numero_solicitud::text = $1 OR s.id_solicitud::text = $1)
          AND s.is_deleted = FALSE;`,
        [requestNumberOrId],
      );

    if (result.length === 0) return null;
    return RequestAdapter.toRequestDetailByClientResponseFromSqlResult(
      result[0],
    );
  }

  async getHistorialBySolicitudId(
    solicitudId: string,
  ): Promise<HistorialEstadoResponse[]> {
    const result = await this.databaseSService.query<HistorialEstadoSqlResult>(
      `SELECT
          h.estado_anterior, h.estado_nuevo, h.comentario,
          h.fecha_cambio, u.username AS realizado_por
        FROM tramites.solicitud_historial h
        LEFT JOIN public.usuarios u ON u.usuario_id = h.id_usuario_accion
        WHERE h.id_solicitud = $1
        ORDER BY h.fecha_cambio ASC`,
      [solicitudId],
    );
    return result.map((row) =>
      RequestAdapter.toHistorialEstadoResponseFromSqlResult(row),
    );
  }

  async getExpedientesByClienteId(
    clienteId: string,
  ): Promise<ExpedienteResponse[]> {
    const result = await this.databaseSService.query<ExpedienteSqlResult>(
      `
        SELECT
            -- Datos básicos de la solicitud
            s.id_solicitud AS solicitud_id,
            s.numero_solicitud AS solicitud_numero,
            s.estado,
            s.tipo_persona,
            s.tipo_acometida,
            s.uso_predio,
            s.direccion,
            s.clave_catastral,
            ST_AsText(s.geom) AS coordenadas,
            s.datos_adicionales,
            s.created_at AS fecha_solicitud,
            s.updated_at,
            EXTRACT(DAY FROM (NOW() - s.created_at))::INT AS dias_en_proceso,
            s.id_cliente AS cliente_id,
            
            -- Analista asignado
            a.username AS analista_username,
            concat(emp.nombres, ' ', emp.apellidos) AS analista_nombre,
            
            -- Documentos agrupados como JSON array
            COALESCE(
                (SELECT json_agg(jsonb_build_object(
                    'id', d.id_documento,
                    'tipodocumento', d.id_tipo_documento,
                    'descripcionAdicional', d.descripcion_adicional,
                    'url', d.url_archivo,
                    'estadoValidacion', d.estado_validacion,
                    'observacion', d.observacion
                ))
                 FROM acometidas.documento_adjunto d
                 WHERE d.id_solicitud = s.id_solicitud AND d.is_deleted = FALSE
                ), 
                '[]'
            ) AS documentos,
            
            -- Detalle de Factura
            f.id_factura,
            f.numero_factura,
            f.monto AS monto_factura,
            f.estado AS estado_pago,
            f.fecha_vencimiento,
            f.fecha_pago,
            f.metodo_pago,
            f.url_comprobante AS url_comprobante,
            
            -- Detalle del Informe de Inspección
            i.id_informe,
            i.resultado AS resultado_informe,
            i.costo_materiales,
            i.costo_mano_obra,
            i.costo_total,
            i.aprobado AS informe_aprobado,
            i.motivo_rechazo,
            i.url_informe_firmado,
            
            -- Detalle del Contrato
            c.id_contrato,
            c.numero_contrato AS numero_contrato,
            c.estado_firma,
            c.valor_total,
            c.url_contrato_firmado,
            c.url_contrato_agua_generado,
            c.url_contrato_canalizacion_generado,
            c.url_contrato_agua_firmado,
            c.url_contrato_canalizacion_firmado,
            c.observacion_firma,
            
            -- Detalle del Registro Catastral final
            r.numero_cuenta,
            r.numero_medidor,
            r.activo AS servicio_activo,
            r.fecha_activacion,
          -- Timeline (JSON ordenado)
          (SELECT jsonb_agg(
              jsonb_build_object(
                  'estado',         h.estado_nuevo,
                  'estadoLabel',    ces2.nombre,
                  'estadoAnterior', h.estado_anterior,
                  'fecha',          h.fecha_cambio,
                  'comentario',     h.comentario
              ) ORDER BY h.fecha_cambio
           )
           FROM tramites.solicitud_historial h
           JOIN tramites.cat_estado_solicitud ces2 ON ces2.codigo = h.estado_nuevo
           WHERE h.id_solicitud = s.id_solicitud
          )                                                       AS historial
            
        FROM tramites.solicitud s
        LEFT JOIN public.usuarios a 
            ON a.usuario_id = s.id_analista
        LEFT JOIN empleados emp ON a.usuario_id = emp.usuario_id
        LEFT JOIN acometidas.factura_inspeccion f 
            ON f.id_solicitud = s.id_solicitud
        LEFT JOIN acometidas.informe_inspeccion i 
            ON i.id_solicitud = s.id_solicitud 
          AND i.is_deleted = FALSE
        LEFT JOIN acometidas.contrato_servicio c 
            ON c.id_solicitud = s.id_solicitud 
          AND c.is_deleted = FALSE
        LEFT JOIN acometidas.registro_catastral r 
            ON r.id_solicitud = s.id_solicitud 
          AND r.is_deleted = FALSE
        LEFT JOIN public.cliente_usuario cu 
            ON cu.cliente_id = s.id_cliente
            
        WHERE (s.id_cliente = $1 OR cu.cliente_usuario_id::text = $1)
          AND s.is_deleted = FALSE;
      `,
      [clienteId],
    );
    if (result.length === 0) return [];
    return result.map((row) =>
      RequestAdapter.toExpedienteResponseFromSqlResult(row),
    );
  }

  async getExpedientesByAnalistaId(
    analistaId: string,
  ): Promise<ExpedienteResponse[]> {
    const result = await this.databaseSService.query<ExpedienteSqlResult>(
      `
        SELECT
            -- Datos básicos de la solicitud
            s.id_solicitud AS solicitud_id,
            s.numero_solicitud AS solicitud_numero,
            s.estado,
            s.tipo_persona,
            s.tipo_acometida,
            s.uso_predio,
            s.direccion,
            s.clave_catastral,
            ST_AsText(s.geom) AS coordenadas,
            s.datos_adicionales,
            s.created_at AS fecha_solicitud,
            s.updated_at,
            EXTRACT(DAY FROM (NOW() - s.created_at))::INT AS dias_en_proceso,
            s.id_cliente AS cliente_id,
            
            -- Analista asignado
            a.username AS analista_username,
            concat(emp.nombres, ' ', emp.apellidos) AS analista_nombre,
            
            -- Documentos agrupados como JSON array
            COALESCE(
                (SELECT json_agg(jsonb_build_object(
                    'id', d.id_documento,
                    'tipodocumento', d.id_tipo_documento,
                    'descripcionAdicional', d.descripcion_adicional,
                    'url', d.url_archivo,
                    'estadoValidacion', d.estado_validacion,
                    'observacion', d.observacion
                ))
                 FROM acometidas.documento_adjunto d
                 WHERE d.id_solicitud = s.id_solicitud AND d.is_deleted = FALSE
                ), 
                '[]'
            ) AS documentos,
            
            -- Detalle de Factura
            f.id_factura,
            f.numero_factura,
            f.monto AS monto_factura,
            f.estado AS estado_pago,
            f.fecha_vencimiento,
            f.fecha_pago,
            f.metodo_pago,
            f.url_comprobante AS url_comprobante,
            
            -- Detalle del Informe de Inspección
            i.id_informe,
            i.resultado AS resultado_informe,
            i.costo_materiales,
            i.costo_mano_obra,
            i.costo_total,
            i.aprobado AS informe_aprobado,
            i.motivo_rechazo,
            i.url_informe_firmado,
            
            -- Detalle del Contrato
            c.id_contrato,
            c.numero_contrato AS numero_contrato,
            c.estado_firma,
            c.valor_total,
            c.url_contrato_firmado,
            c.url_contrato_agua_generado,
            c.url_contrato_canalizacion_generado,
            c.url_contrato_agua_firmado,
            c.url_contrato_canalizacion_firmado,
            c.observacion_firma,
            
            -- Detalle del Registro Catastral final
            r.numero_cuenta,
            r.numero_medidor,
            r.activo AS servicio_activo,
            r.fecha_activacion,
          -- Timeline (JSON ordenado)
          (SELECT jsonb_agg(
              jsonb_build_object(
                  'estado',         h.estado_nuevo,
                  'estadoLabel',    ces2.nombre,
                  'estadoAnterior', h.estado_anterior,
                  'fecha',          h.fecha_cambio,
                  'comentario',     h.comentario
              ) ORDER BY h.fecha_cambio
           )
           FROM tramites.solicitud_historial h
           JOIN tramites.cat_estado_solicitud ces2 ON ces2.codigo = h.estado_nuevo
           WHERE h.id_solicitud = s.id_solicitud
          )                                                       AS historial
            
        FROM tramites.solicitud s
        LEFT JOIN public.usuarios a 
            ON a.usuario_id = s.id_analista
        LEFT JOIN empleados emp ON a.usuario_id = emp.usuario_id
        LEFT JOIN acometidas.factura_inspeccion f 
            ON f.id_solicitud = s.id_solicitud
        LEFT JOIN acometidas.informe_inspeccion i 
            ON i.id_solicitud = s.id_solicitud 
          AND i.is_deleted = FALSE
        LEFT JOIN acometidas.contrato_servicio c 
            ON c.id_solicitud = s.id_solicitud 
          AND c.is_deleted = FALSE
        LEFT JOIN acometidas.registro_catastral r 
            ON r.id_solicitud = s.id_solicitud 
          AND r.is_deleted = FALSE
        LEFT JOIN public.cliente_usuario cu 
            ON cu.cliente_id = s.id_cliente
            
        WHERE (s.id_analista::text = $1 OR a.usuario_id::text = $1)
          AND s.is_deleted = FALSE;
      `,
      [analistaId],
    );
    if (result.length === 0) return [];
    return result.map((row) =>
      RequestAdapter.toExpedienteResponseFromSqlResult(row),
    );
  }

  /**
   * Mismo expediente enriquecido que getExpedientesByAnalistaId pero sin
   * restringir por analista asignado. Uso exclusivo para el rol
   * SUPER_ADMINISTRADOR, que debe poder ver todas las solicitudes.
   */
  async getAllExpedientes(): Promise<ExpedienteResponse[]> {
    const result = await this.databaseSService.query<ExpedienteSqlResult>(
      `
        SELECT
            -- Datos básicos de la solicitud
            s.id_solicitud AS solicitud_id,
            s.numero_solicitud AS solicitud_numero,
            s.estado,
            s.tipo_persona,
            s.tipo_acometida,
            s.uso_predio,
            s.direccion,
            s.clave_catastral,
            ST_AsText(s.geom) AS coordenadas,
            s.datos_adicionales,
            s.created_at AS fecha_solicitud,
            s.updated_at,
            EXTRACT(DAY FROM (NOW() - s.created_at))::INT AS dias_en_proceso,
            s.id_cliente AS cliente_id,
            
            -- Analista asignado
            a.username AS analista_username,
            concat(emp.nombres, ' ', emp.apellidos) AS analista_nombre,
            
            -- Documentos agrupados como JSON array
            COALESCE(
                (SELECT json_agg(jsonb_build_object(
                    'id', d.id_documento,
                    'tipodocumento', d.id_tipo_documento,
                    'descripcionAdicional', d.descripcion_adicional,
                    'url', d.url_archivo,
                    'estadoValidacion', d.estado_validacion,
                    'observacion', d.observacion
                ))
                 FROM acometidas.documento_adjunto d
                 WHERE d.id_solicitud = s.id_solicitud AND d.is_deleted = FALSE
                ), 
                '[]'
            ) AS documentos,
            
            -- Detalle de Factura
            f.id_factura,
            f.numero_factura,
            f.monto AS monto_factura,
            f.estado AS estado_pago,
            f.fecha_vencimiento,
            f.fecha_pago,
            f.metodo_pago,
            f.url_comprobante AS url_comprobante,
            
            -- Detalle del Informe de Inspección
            i.id_informe,
            i.resultado AS resultado_informe,
            i.costo_materiales,
            i.costo_mano_obra,
            i.costo_total,
            i.aprobado AS informe_aprobado,
            i.motivo_rechazo,
            i.url_informe_firmado,
            
            -- Detalle del Contrato
            c.id_contrato,
            c.numero_contrato AS numero_contrato,
            c.estado_firma,
            c.valor_total,
            c.url_contrato_firmado,
            c.url_contrato_agua_generado,
            c.url_contrato_canalizacion_generado,
            c.url_contrato_agua_firmado,
            c.url_contrato_canalizacion_firmado,
            c.observacion_firma,
            
            -- Detalle del Registro Catastral final
            r.numero_cuenta,
            r.numero_medidor,
            r.activo AS servicio_activo,
            r.fecha_activacion,
          -- Timeline (JSON ordenado)
          (SELECT jsonb_agg(
              jsonb_build_object(
                  'estado',         h.estado_nuevo,
                  'estadoLabel',    ces2.nombre,
                  'estadoAnterior', h.estado_anterior,
                  'fecha',          h.fecha_cambio,
                  'comentario',     h.comentario
              ) ORDER BY h.fecha_cambio
           )
           FROM tramites.solicitud_historial h
           JOIN tramites.cat_estado_solicitud ces2 ON ces2.codigo = h.estado_nuevo
           WHERE h.id_solicitud = s.id_solicitud
          )                                                       AS historial
            
        FROM tramites.solicitud s
        LEFT JOIN public.usuarios a 
            ON a.usuario_id = s.id_analista
        LEFT JOIN empleados emp ON a.usuario_id = emp.usuario_id
        LEFT JOIN acometidas.factura_inspeccion f 
            ON f.id_solicitud = s.id_solicitud
        LEFT JOIN acometidas.informe_inspeccion i 
            ON i.id_solicitud = s.id_solicitud 
          AND i.is_deleted = FALSE
        LEFT JOIN acometidas.contrato_servicio c 
            ON c.id_solicitud = s.id_solicitud 
          AND c.is_deleted = FALSE
        LEFT JOIN acometidas.registro_catastral r 
            ON r.id_solicitud = s.id_solicitud 
          AND r.is_deleted = FALSE
        LEFT JOIN public.cliente_usuario cu 
            ON cu.cliente_id = s.id_cliente
            
        WHERE s.is_deleted = FALSE;
      `,
      [],
    );
    if (result.length === 0) return [];
    return result.map((row) =>
      RequestAdapter.toExpedienteResponseFromSqlResult(row),
    );
  }

  async getDashboardKpis(): Promise<DashboardKpisResponse> {
    const result = await this.databaseSService.query<DashboardKpisSqlResult>(
      `SELECT
          COUNT(*) FILTER (WHERE is_deleted = FALSE) AS total_solicitudes,
          COUNT(*) FILTER (WHERE estado = 'DRAFT' AND is_deleted = FALSE) AS en_borrador,
          COUNT(*) FILTER (WHERE estado IN (
            'DOCS_SUBMITTED','DOCS_APPROVED','FACTURA_INSPECCION_EMITIDA',
            'PAGO_CONFIRMADO','ORDEN_INSPECCION_EMITIDA','INSPECCION_EN_PROCESO',
            'INFORME_EN_REVISION','INFORME_APROBADO','CONTRATO_GENERADO',
            'CONTRATO_FIRMADO','OT_INSTALACION_EMITIDA','INSTALACION_EN_PROCESO',
            'REGISTRO_CATASTRAL_PENDIENTE'
          ) AND is_deleted = FALSE) AS en_proceso,
          COUNT(*) FILTER (WHERE estado = 'SUMINISTRO_ACTIVO' AND is_deleted = FALSE) AS completadas,
          COUNT(*) FILTER (WHERE estado IN ('DOCS_REJECTED','RECHAZADA_TECNICA','ANULADA') AND is_deleted = FALSE) AS rechazadas,
          ROUND(AVG(EXTRACT(DAY FROM (updated_at - created_at)))
            FILTER (WHERE estado = 'SUMINISTRO_ACTIVO'), 1) AS promedio_dias_proceso
        FROM tramites.solicitud`,
      [],
    );
    return RequestAdapter.toDashboardKpisResponseFromSqlResult(result[0]);
  }

  async getDashboardKpisByClienteId(
    clienteId: string,
  ): Promise<DashboardKpisResponse> {
    const result = await this.databaseSService.query<DashboardKpisSqlResult>(
      `
        SELECT
          COUNT(*) FILTER (WHERE s.is_deleted = FALSE) AS total_solicitudes,
          COUNT(*) FILTER (WHERE s.estado = 'DRAFT' AND s.is_deleted = FALSE) AS en_borrador,
          COUNT(*) FILTER (WHERE s.estado IN (
            'DOCS_SUBMITTED','DOCS_APPROVED','FACTURA_INSPECCION_EMITIDA',
            'PAGO_CONFIRMADO','ORDEN_INSPECCION_EMITIDA','INSPECCION_EN_PROCESO',
            'INFORME_EN_REVISION','INFORME_APROBADO','CONTRATO_GENERADO',
            'CONTRATO_FIRMADO','OT_INSTALACION_EMITIDA','INSTALACION_EN_PROCESO',
            'REGISTRO_CATASTRAL_PENDIENTE'
          ) AND s.is_deleted = FALSE) AS en_proceso,
          COUNT(*) FILTER (WHERE s.estado = 'SUMINISTRO_ACTIVO' AND s.is_deleted = FALSE) AS completadas,
          COUNT(*) FILTER (WHERE s.estado IN ('DOCS_REJECTED','RECHAZADA_TECNICA','ANULADA') AND s.is_deleted = FALSE) AS rechazadas,

          -- AQUÍ SE CORRIGE EL ERROR AGREGANDO EL ALIAS 's.' --
          ROUND(AVG(EXTRACT(DAY FROM (s.updated_at - s.created_at)))
            FILTER (WHERE s.estado = 'SUMINISTRO_ACTIVO'), 1) AS promedio_dias_proceso

        FROM tramites.solicitud s
        INNER JOIN cliente_usuario cu ON cu.cliente_id = s.id_cliente
        WHERE cu.cliente_usuario_id::text = $1 AND s.is_deleted = FALSE;
      `,
      [clienteId],
    );
    return RequestAdapter.toDashboardKpisResponseFromSqlResult(result[0]);
  }

  async getOrdenesTrabajoBysSolicitudId(
    solicitudId: string,
  ): Promise<SolicitudOrdenTrabajoResponse[]> {
    const result =
      await this.databaseSService.query<SolicitudOrdenTrabajoSqlResult>(
        `SELECT
          sot.id_orden_trabajo AS work_order_id,
          sot.tipo_orden,
          ot.codigo_orden,
          COALESCE(ot.metadata ->> 'descripcion', '') AS descripcion,
          eot.nombre AS estado_ot,
          pot.nivel AS prioridad,
          ot.fecha_creacion, ot.fecha_asignacion, ot.fecha_completada,
          u.username AS tecnico_asignado,
          concat(e.nombres, ' ', e.apellidos) AS tecnico_nombre
        FROM tramites.solicitud_orden_trabajo sot
        JOIN work_orders.orden_trabajo ot ON ot.id_orden_trabajo = sot.id_orden_trabajo
        JOIN work_orders.cat_estado_orden eot ON eot.codigo = ot.estado
        JOIN work_orders.prioridad_orden_trabajo pot ON pot.id_prioridad = ot.id_prioridad
        LEFT JOIN public.usuarios u ON u.usuario_id = ot.usuario_asignado
        LEFT JOIN empleados e ON u.usuario_id = e.usuario_id
        WHERE sot.id_solicitud = $1
        ORDER BY ot.fecha_creacion ASC`,
        [solicitudId],
      );
    return result.map((row) =>
      RequestAdapter.toSolicitudOrdenTrabajoResponseFromSqlResult(row),
    );
  }

  // ── Mapa de estado → fase del wizard ────────────────────────────────────────

  private static readonly STEP_MAP: Record<
    string,
    { step: string; index: number }
  > = {
    DRAFT: { step: 'solicitud', index: 0 },
    DOCS_SUBMITTED: { step: 'documentos', index: 1 },
    DOCS_REJECTED: { step: 'documentos', index: 1 },
    DOCS_APPROVED: { step: 'documentos', index: 1 },
    FACTURA_INSPECCION_EMITIDA: { step: 'pago', index: 2 },
    PAGO_PENDIENTE: { step: 'pago', index: 2 },
    PAGO_CONFIRMADO: { step: 'pago', index: 2 },
    ORDEN_INSPECCION_EMITIDA: { step: 'inspeccion', index: 3 },
    INSPECCION_EN_PROCESO: { step: 'inspeccion', index: 3 },
    INFORME_EN_REVISION: { step: 'inspeccion', index: 3 },
    INFORME_APROBADO: { step: 'inspeccion', index: 3 },
    RECHAZADA_TECNICA: { step: 'rechazada', index: -1 },
    CONTRATO_GENERADO: { step: 'contrato', index: 4 },
    CONTRATO_FIRMADO: { step: 'contrato', index: 4 },
    OT_INSTALACION_EMITIDA: { step: 'instalacion', index: 5 },
    INSTALACION_EN_PROCESO: { step: 'instalacion', index: 5 },
    INSTALACION_FALLIDA: { step: 'instalacion', index: 5 },
    INSTALACION_COMPLETADA: { step: 'instalacion', index: 5 },
    REGISTRO_CATASTRAL_PENDIENTE: { step: 'catastro', index: 6 },
    SUMINISTRO_ACTIVO: { step: 'completado', index: 6 },
    ANULADA: { step: 'anulada', index: -1 },
  };

  async getTrackingByClienteId(
    clienteId: string,
  ): Promise<TrackingSolicitudResponse[]> {
    // ── Query principal de tracking ────────────────────────────────────────────
    const rows = await this.databaseSService.query<TrackingSolicitudSqlResult>(
      `SELECT
          -- Identificación
          s.id_solicitud,
          COALESCE(s.numero_solicitud, 'SOL-EPAA-' ||
              TO_CHAR(s.created_at, 'YYYY') || '-' ||
              LPAD(ROW_NUMBER() OVER (ORDER BY s.created_at)::TEXT, 7, '0')
          )                                                       AS numero_solicitud,
          s.tipo_acometida,
          s.uso_predio,
          s.direccion,
          s.clave_catastral,

          -- Fecha creación en español
          LPAD(EXTRACT(DAY FROM s.created_at)::TEXT, 2, '0') ||
          ' de ' ||
          CASE EXTRACT(MONTH FROM s.created_at)
              WHEN 1  THEN 'enero'      WHEN 2  THEN 'febrero'  WHEN 3  THEN 'marzo'
              WHEN 4  THEN 'abril'      WHEN 5  THEN 'mayo'     WHEN 6  THEN 'junio'
              WHEN 7  THEN 'julio'      WHEN 8  THEN 'agosto'   WHEN 9  THEN 'septiembre'
              WHEN 10 THEN 'octubre'    WHEN 11 THEN 'noviembre' WHEN 12 THEN 'diciembre'
          END ||
          ', ' || EXTRACT(YEAR FROM s.created_at)::TEXT          AS fecha_creacion,

          -- Estado actual
          s.estado                                                AS estado_codigo,
          ces.nombre                                              AS estado_actual_label,

          -- Métricas
          EXTRACT(DAY FROM (NOW() - s.created_at))::INT          AS dias_en_proceso,

          -- Último movimiento
          (SELECT h.fecha_cambio
           FROM tramites.solicitud_historial h
           WHERE h.id_solicitud = s.id_solicitud
           ORDER BY h.fecha_cambio DESC LIMIT 1)                 AS ultimo_movimiento,
          (SELECT h.comentario
           FROM tramites.solicitud_historial h
           WHERE h.id_solicitud = s.id_solicitud
           ORDER BY h.fecha_cambio DESC LIMIT 1)                 AS ultimo_comentario,

          -- Documentos
          (SELECT COUNT(*) FROM acometidas.documento_adjunto d
           WHERE d.id_solicitud = s.id_solicitud AND d.is_deleted = FALSE
          )::INT                                                  AS docs_total,
          (SELECT COUNT(*) FROM acometidas.documento_adjunto d
           WHERE d.id_solicitud = s.id_solicitud
             AND d.estado_validacion = 'VALIDO' AND d.is_deleted = FALSE
          )::INT                                                  AS docs_aprobados,
          (SELECT COUNT(*) FROM acometidas.documento_adjunto d
           WHERE d.id_solicitud = s.id_solicitud
             AND d.estado_validacion = 'INVALIDO' AND d.is_deleted = FALSE
          )::INT                                                  AS docs_rechazados,

          -- Factura
          fi.numero_factura,
          fi.monto                                                AS monto_inspeccion,
          fi.estado                                               AS estado_pago,
          fi.fecha_vencimiento,
          fi.fecha_pago,
          fi.metodo_pago,

          -- Inspección (via orden de trabajo)
          ii.resultado                                            AS resultado_inspeccion,
          ii.distancia_red_m,
          ii.costo_total                                          AS costo_estimado,
          ii.aprobado                                             AS informe_aprobado,
          ii.observaciones                                        AS obs_inspeccion,

          -- Contrato
          cs.numero_contrato,
          cs.valor_total                                          AS valor_contrato,
          cs.estado_firma,
          cs.fecha_firma_usuario,
          cs.fecha_firma_epaa,

          -- Instalación / Catastro
          rc.numero_medidor,
          rc.numero_cuenta,
          rc.activo                                               AS servicio_activo,
          rc.fecha_activacion,

          -- Analista
          u.username                                              AS analista,
          concat(emp.nombres, ' ', emp.apellidos)                     AS analista_nombre,

          -- Timeline (JSON ordenado)
          (SELECT jsonb_agg(
              jsonb_build_object(
                  'estado',         h.estado_nuevo,
                  'estadoLabel',    ces2.nombre,
                  'estadoAnterior', h.estado_anterior,
                  'fecha',          h.fecha_cambio,
                  'comentario',     h.comentario
              ) ORDER BY h.fecha_cambio
           )
           FROM tramites.solicitud_historial h
           JOIN tramites.cat_estado_solicitud ces2 ON ces2.codigo = h.estado_nuevo
           WHERE h.id_solicitud = s.id_solicitud
          )                                                       AS historial,

          s.created_at,
          s.updated_at

      FROM tramites.solicitud s
      JOIN tramites.cat_estado_solicitud  ces ON ces.codigo = s.estado
      LEFT JOIN public.usuarios             u   ON u.usuario_id   = s.id_analista
      LEFT JOIN empleados                   emp   ON u.usuario_id   = emp.usuario_id
      LEFT JOIN acometidas.factura_inspeccion fi ON fi.id_solicitud = s.id_solicitud
      -- Informe: via orden de trabajo tipo INSPECCION
      LEFT JOIN tramites.solicitud_orden_trabajo sot
             ON sot.id_solicitud = s.id_solicitud
            AND sot.tipo_orden   = 'INSPECCION'
      LEFT JOIN acometidas.informe_inspeccion ii
             ON ii.id_orden_trabajo = sot.id_orden_trabajo
            AND ii.is_deleted = FALSE
      LEFT JOIN acometidas.contrato_servicio cs
             ON cs.id_solicitud = s.id_solicitud
            AND cs.is_deleted   = FALSE
      LEFT JOIN acometidas.registro_catastral rc
             ON rc.id_solicitud = s.id_solicitud
            AND rc.is_deleted   = FALSE
      LEFT JOIN public.cliente_usuario cu ON cu.cliente_id = s.id_cliente
      WHERE (s.id_cliente = $1 OR cu.cliente_usuario_id::text = $1)
        AND s.is_deleted = FALSE
      ORDER BY s.created_at DESC`,
      [clienteId],
    );

    return rows.map((row): TrackingSolicitudResponse => {
      const phaseInfo = RequestPostgreSQLPersistence.STEP_MAP[
        row.estado_codigo
      ] ?? { step: 'solicitud', index: 0 };
      return RequestAdapter.toTrackingSolicitudResponseFromSqlResult(
        row,
        phaseInfo,
      );
    });
  }

  async getTrackingByAnalistaId(
    analistaId: string,
  ): Promise<TrackingSolicitudResponse[]> {
    // Reutilizar lógica de tracking por cliente, filtrando por analista en la consulta principal
    const rows = await this.databaseSService.query<TrackingSolicitudSqlResult>(
      `SELECT
          -- Identificación
          s.id_solicitud,
          COALESCE(s.numero_solicitud, 'SOL-EPAA-' ||
              TO_CHAR(s.created_at, 'YYYY') || '-' ||
              LPAD(ROW_NUMBER() OVER (ORDER BY s.created_at)::TEXT, 7, '0')
          )                                                       AS numero_solicitud,
          s.tipo_acometida,
          s.uso_predio,
          s.direccion,
          s.clave_catastral,

          -- Fecha creación en español
          LPAD(EXTRACT(DAY FROM s.created_at)::TEXT, 2, '0') ||
          ' de ' ||
          CASE EXTRACT(MONTH FROM s.created_at)
              WHEN 1  THEN 'enero'      WHEN 2  THEN 'febrero'  WHEN 3  THEN 'marzo'
              WHEN 4  THEN 'abril'      WHEN 5  THEN 'mayo'     WHEN 6  THEN 'junio'
              WHEN 7  THEN 'julio'      WHEN 8  THEN 'agosto'   WHEN 9  THEN 'septiembre'
              WHEN 10 THEN 'octubre'    WHEN 11 THEN 'noviembre' WHEN 12 THEN 'diciembre'
          END ||
          ', ' || EXTRACT(YEAR FROM s.created_at)::TEXT          AS fecha_creacion,

          -- Estado actual
          s.estado                                                AS estado_codigo,
          ces.nombre                                              AS estado_actual_label,

          -- Métricas
          EXTRACT(DAY FROM (NOW() - s.created_at))::INT          AS dias_en_proceso,

          -- Último movimiento
          (SELECT h.fecha_cambio
           FROM tramites.solicitud_historial h
           WHERE h.id_solicitud = s.id_solicitud
           ORDER BY h.fecha_cambio DESC LIMIT 1)                 AS ultimo_movimiento,
          (SELECT h.comentario
           FROM tramites.solicitud_historial h
           WHERE h.id_solicitud = s.id_solicitud
           ORDER BY h.fecha_cambio DESC LIMIT 1)                 AS ultimo_comentario,

          -- Documentos
          (SELECT COUNT(*) FROM acometidas.documento_adjunto d
           WHERE d.id_solicitud = s.id_solicitud AND d.is_deleted = FALSE
          )::INT                                                  AS docs_total,
          (SELECT COUNT(*) FROM acometidas.documento_adjunto d
           WHERE d.id_solicitud = s.id_solicitud
             AND d.estado_validacion = 'VALIDO' AND d.is_deleted = FALSE
          )::INT                                                  AS docs_aprobados,
          (SELECT COUNT(*) FROM acometidas.documento_adjunto d
           WHERE d.id_solicitud = s.id_solicitud
             AND d.estado_validacion = 'INVALIDO' AND d.is_deleted = FALSE
          )::INT                                                  AS docs_rechazados,

          -- Factura
          fi.numero_factura,
          fi.monto                                                AS monto_inspeccion,
          fi.estado                                               AS estado_pago,
          fi.fecha_vencimiento,
          fi.fecha_pago,
          fi.metodo_pago,

          -- Inspección (via orden de trabajo tipo INSPECCION)
          ii.resultado                                            AS resultado_inspeccion,
          ii.distancia_red_m,
          ii.costo_total                                          AS costo_estimado,
          ii.aprobado                                             AS informe_aprobado,
          ii.observaciones                                        AS obs_inspeccion,

          -- Contrato
          cs.numero_contrato,
          cs.valor_total                                          AS valor_contrato,
          cs.estado_firma,
          cs.fecha_firma_usuario,
          cs.fecha_firma_epaa,

          -- Instalación / Catastro
          rc.numero_medidor,
          rc.numero_cuenta,
          rc.activo                                               AS servicio_activo,
          rc.fecha_activacion,

          -- Analista
          u.username                                              AS analista,
          concat(emp.nombres, ' ', emp.apellidos)                     AS analista_nombre,

          -- Timeline (JSON ordenado)
          (SELECT jsonb_agg(
              jsonb_build_object(
                  'estado',         h.estado_nuevo,
                  'estadoLabel',    ces2.nombre,
                  'estadoAnterior', h.estado_anterior,
                  'fecha',          h.fecha_cambio,
                  'comentario',     h.comentario
              ) ORDER BY h.fecha_cambio
           )
           FROM tramites.solicitud_historial h
           JOIN tramites.cat_estado_solicitud ces2 ON ces2.codigo = h.estado_nuevo
           WHERE h.id_solicitud = s.id_solicitud
          )                                                       AS historial,

          s.created_at,
          s.updated_at

      FROM tramites.solicitud s
      JOIN tramites.cat_estado_solicitud  ces ON ces.codigo = s.estado
      LEFT JOIN public.usuarios             u   ON u.usuario_id   = s.id_analista
      LEFT JOIN empleados                   emp   ON u.usuario_id   = emp.usuario_id
      LEFT JOIN acometidas.factura_inspeccion fi ON fi.id_solicitud = s.id_solicitud
      -- Informe: via orden de trabajo tipo INSPECCION
      LEFT JOIN tramites.solicitud_orden_trabajo sot
             ON sot.id_solicitud = s.id_solicitud
            AND sot.tipo_orden   = 'INSPECCION'
      LEFT JOIN acometidas.informe_inspeccion ii
             ON ii.id_orden_trabajo = sot.id_orden_trabajo
            AND ii.is_deleted = FALSE
      LEFT JOIN acometidas.contrato_servicio cs
             ON cs.id_solicitud = s.id_solicitud
            AND cs.is_deleted   = FALSE
      LEFT JOIN acometidas.registro_catastral rc
             ON rc.id_solicitud = s.id_solicitud
            AND rc.is_deleted   = FALSE
      LEFT JOIN public.cliente_usuario cu ON cu.cliente_id = s.id_cliente
      WHERE (s.id_analista::text = $1 OR u.usuario_id::text = $1)
        AND s.is_deleted = FALSE
      ORDER BY s.created_at DESC`,
      [analistaId],
    );

    // Reutilizar lógica de mapeo a TrackingSolicitudResponse
    return rows.map((row): TrackingSolicitudResponse => {
      const phaseInfo = RequestPostgreSQLPersistence.STEP_MAP[
        row.estado_codigo
      ] ?? { step: 'solicitud', index: 0 };
      return RequestAdapter.toTrackingSolicitudResponseFromSqlResult(
        row,
        phaseInfo,
      );
    });
  }

  async getTrackingForSuperAdmin(): Promise<TrackingSolicitudResponse[]> {
    const rows = await this.databaseSService.query<TrackingSolicitudSqlResult>(
      `SELECT
          -- Identificación
          s.id_solicitud,
          COALESCE(s.numero_solicitud, 'SOL-EPAA-' ||
              TO_CHAR(s.created_at, 'YYYY') || '-' ||
              LPAD(ROW_NUMBER() OVER (ORDER BY s.created_at)::TEXT, 7, '0')
          )                                                       AS numero_solicitud,
          s.tipo_acometida,
          s.uso_predio,
          s.direccion,
          s.clave_catastral,

          -- Fecha creación en español
          LPAD(EXTRACT(DAY FROM s.created_at)::TEXT, 2, '0') ||
          ' de ' ||
          CASE EXTRACT(MONTH FROM s.created_at)
              WHEN 1  THEN 'enero'      WHEN 2  THEN 'febrero'  WHEN 3  THEN 'marzo'
              WHEN 4  THEN 'abril'      WHEN 5  THEN 'mayo'     WHEN 6  THEN 'junio'
              WHEN 7  THEN 'julio'      WHEN 8  THEN 'agosto'   WHEN 9  THEN 'septiembre'
              WHEN 10 THEN 'octubre'    WHEN 11 THEN 'noviembre' WHEN 12 THEN 'diciembre'
          END ||
          ', ' || EXTRACT(YEAR FROM s.created_at)::TEXT          AS fecha_creacion,

          -- Estado actual
          s.estado                                                AS estado_codigo,
          ces.nombre                                              AS estado_actual_label,

          -- Métricas
          EXTRACT(DAY FROM (NOW() - s.created_at))::INT          AS dias_en_proceso,

          -- Último movimiento
          (SELECT h.fecha_cambio
           FROM tramites.solicitud_historial h
           WHERE h.id_solicitud = s.id_solicitud
           ORDER BY h.fecha_cambio DESC LIMIT 1)                 AS ultimo_movimiento,
          (SELECT h.comentario
           FROM tramites.solicitud_historial h
           WHERE h.id_solicitud = s.id_solicitud
           ORDER BY h.fecha_cambio DESC LIMIT 1)                 AS ultimo_comentario,

          -- Documentos
          (SELECT COUNT(*) FROM acometidas.documento_adjunto d
           WHERE d.id_solicitud = s.id_solicitud AND d.is_deleted = FALSE
          )::INT                                                  AS docs_total,
          (SELECT COUNT(*) FROM acometidas.documento_adjunto d
           WHERE d.id_solicitud = s.id_solicitud
             AND d.estado_validacion = 'VALIDO' AND d.is_deleted = FALSE
          )::INT                                                  AS docs_aprobados,
          (SELECT COUNT(*) FROM acometidas.documento_adjunto d
           WHERE d.id_solicitud = s.id_solicitud
             AND d.estado_validacion = 'INVALIDO' AND d.is_deleted = FALSE
          )::INT                                                  AS docs_rechazados,

          -- Factura
          fi.numero_factura,
          fi.monto                                                AS monto_inspeccion,
          fi.estado                                               AS estado_pago,
          fi.fecha_vencimiento,
          fi.fecha_pago,
          fi.metodo_pago,

          -- Inspección (via orden de trabajo tipo INSPECCION)
          ii.resultado                                            AS resultado_inspeccion,
          ii.distancia_red_m,
          ii.costo_total                                          AS costo_estimado,
          ii.aprobado                                             AS informe_aprobado,
          ii.observaciones                                        AS obs_inspeccion,

          -- Contrato
          cs.numero_contrato,
          cs.valor_total                                          AS valor_contrato,
          cs.estado_firma,
          cs.fecha_firma_usuario,
          cs.fecha_firma_epaa,

          -- Instalación / Catastro
          rc.numero_medidor,
          rc.numero_cuenta,
          rc.activo                                               AS servicio_activo,
          rc.fecha_activacion,

          -- Analista
          u.username                                              AS analista,
          concat(emp.nombres, ' ', emp.apellidos)                     AS analista_nombre,

          -- Timeline (JSON ordenado)
          (SELECT jsonb_agg(
              jsonb_build_object(
                  'estado',         h.estado_nuevo,
                  'estadoLabel',    ces2.nombre,
                  'estadoAnterior', h.estado_anterior,
                  'fecha',          h.fecha_cambio,
                  'comentario',     h.comentario
              ) ORDER BY h.fecha_cambio
           )
           FROM tramites.solicitud_historial h
           JOIN tramites.cat_estado_solicitud ces2 ON ces2.codigo = h.estado_nuevo
           WHERE h.id_solicitud = s.id_solicitud
          )                                                       AS historial,

          s.created_at,
          s.updated_at

      FROM tramites.solicitud s
      JOIN tramites.cat_estado_solicitud  ces ON ces.codigo = s.estado
      LEFT JOIN public.usuarios             u   ON u.usuario_id   = s.id_analista
      LEFT JOIN empleados                   emp   ON u.usuario_id   = emp.usuario_id
      LEFT JOIN acometidas.factura_inspeccion fi ON fi.id_solicitud = s.id_solicitud
      -- Informe: via orden de trabajo tipo INSPECCION
      LEFT JOIN tramites.solicitud_orden_trabajo sot
             ON sot.id_solicitud = s.id_solicitud
            AND sot.tipo_orden   = 'INSPECCION'
      LEFT JOIN acometidas.informe_inspeccion ii
             ON ii.id_orden_trabajo = sot.id_orden_trabajo
            AND ii.is_deleted = FALSE
      LEFT JOIN acometidas.contrato_servicio cs
             ON cs.id_solicitud = s.id_solicitud
            AND cs.is_deleted   = FALSE
      LEFT JOIN acometidas.registro_catastral rc
             ON rc.id_solicitud = s.id_solicitud
            AND rc.is_deleted   = FALSE
      LEFT JOIN public.cliente_usuario cu ON cu.cliente_id = s.id_cliente
      WHERE s.is_deleted = FALSE
      ORDER BY s.created_at DESC`,
    );

    return rows.map((row): TrackingSolicitudResponse => {
      const phaseInfo = RequestPostgreSQLPersistence.STEP_MAP[
        row.estado_codigo
      ] ?? { step: 'solicitud', index: 0 };
      return RequestAdapter.toTrackingSolicitudResponseFromSqlResult(
        row,
        phaseInfo,
      );
    });
  }

  async getTrackingBySolicitudId(
    solicitudId: string,
  ): Promise<TrackingSolicitudResponse | null> {
    const result =
      await this.databaseSService.query<TrackingSolicitudSqlResult>(
        `SELECT
          -- Identificación
          s.id_solicitud,
          COALESCE(s.numero_solicitud, 'SOL-EPAA-' ||
              TO_CHAR(s.created_at, 'YYYY') || '-' ||
              LPAD(ROW_NUMBER() OVER (ORDER BY s.created_at)::TEXT, 7, '0')
          )                                                       AS numero_solicitud,
          s.tipo_acometida,
          s.uso_predio,
          s.direccion,
          s.clave_catastral,

          -- Fecha creación en español
          LPAD(EXTRACT(DAY FROM s.created_at)::TEXT, 2, '0') ||
          ' de ' ||
          CASE EXTRACT(MONTH FROM s.created_at)
              WHEN 1  THEN 'enero'      WHEN 2  THEN 'febrero'  WHEN 3  THEN 'marzo'
              WHEN 4  THEN 'abril'      WHEN 5  THEN 'mayo'     WHEN 6  THEN 'junio'
              WHEN 7  THEN 'julio'      WHEN 8  THEN 'agosto'   WHEN 9  THEN 'septiembre'
              WHEN 10 THEN 'octubre'    WHEN 11 THEN 'noviembre' WHEN 12 THEN 'diciembre'
          END ||
          ', ' || EXTRACT(YEAR FROM s.created_at)::TEXT          AS fecha_creacion,

          -- Estado actual
          s.estado                                                AS estado_codigo,
          ces.nombre                                              AS estado_actual_label,

          -- Métricas
          EXTRACT(DAY FROM (NOW() - s.created_at))::INT          AS dias_en_proceso,

          -- Último movimiento
          (SELECT h.fecha_cambio
           FROM tramites.solicitud_historial h
           WHERE h.id_solicitud = s.id_solicitud
           ORDER BY h.fecha_cambio DESC LIMIT 1)                 AS ultimo_movimiento,
          (SELECT h.comentario
           FROM tramites.solicitud_historial h
           WHERE h.id_solicitud = s.id_solicitud
           ORDER BY h.fecha_cambio DESC LIMIT 1)                 AS ultimo_comentario,

          -- Documentos
          (SELECT COUNT(*) FROM acometidas.documento_adjunto d
           WHERE d.id_solicitud = s.id_solicitud AND d.is_deleted = FALSE
          )::INT                                                  AS docs_total,
          (SELECT COUNT(*) FROM acometidas.documento_adjunto d
           WHERE d.id_solicitud = s.id_solicitud
             AND d.estado_validacion = 'VALIDO' AND d.is_deleted = FALSE
          )::INT                                                  AS docs_aprobados,
          (SELECT COUNT(*) FROM acometidas.documento_adjunto d
           WHERE d.id_solicitud = s.id_solicitud
             AND d.estado_validacion = 'INVALIDO' AND d.is_deleted = FALSE
          )::INT                                                  AS docs_rechazados,

          -- Factura
          fi.numero_factura,
          fi.monto                                                AS monto_inspeccion,
          fi.estado                                               AS estado_pago,
          fi.fecha_vencimiento,
          fi.fecha_pago,
          fi.metodo_pago,

          -- Inspección (via orden de trabajo tipo INSPECCION)
          ii.resultado                                            AS resultado_inspeccion,
          ii.distancia_red_m,
          ii.costo_total                                          AS costo_estimado,
          ii.aprobado                                             AS informe_aprobado,
          ii.observaciones                                        AS obs_inspeccion,

          -- Contrato
          cs.numero_contrato,
          cs.valor_total                                          AS valor_contrato,
          cs.estado_firma,
          cs.fecha_firma_usuario,
          cs.fecha_firma_epaa,

          -- Instalación / Catastro
          rc.numero_medidor,
          rc.numero_cuenta,
          rc.activo                                               AS servicio_activo,
          rc.fecha_activacion,

          -- Analista
          u.username                                              AS analista,
          concat(emp.nombres, ' ', emp.apellidos)                     AS analista_nombre,

          -- Timeline (JSON ordenado)
          (SELECT jsonb_agg(
              jsonb_build_object(
                  'estado',         h.estado_nuevo,
                  'estadoLabel',    ces2.nombre,
                  'estadoAnterior', h.estado_anterior,
                  'fecha',          h.fecha_cambio,
                  'comentario',     h.comentario
              ) ORDER BY h.fecha_cambio
           )
           FROM tramites.solicitud_historial h
           JOIN tramites.cat_estado_solicitud ces2 ON ces2.codigo = h.estado_nuevo
           WHERE h.id_solicitud = s.id_solicitud
          )                                                       AS historial,

          s.created_at,
          s.updated_at

      FROM tramites.solicitud s
      JOIN tramites.cat_estado_solicitud  ces ON ces.codigo = s.estado
      LEFT JOIN public.usuarios             u   ON u.usuario_id   = s.id_analista
      LEFT JOIN empleados                   emp   ON u.usuario_id   = emp.usuario_id
      LEFT JOIN acometidas.factura_inspeccion fi ON fi.id_solicitud = s.id_solicitud
      -- Informe: via orden de trabajo tipo INSPECCION
      LEFT JOIN tramites.solicitud_orden_trabajo sot
             ON sot.id_solicitud = s.id_solicitud
            AND sot.tipo_orden   = 'INSPECCION'
      LEFT JOIN acometidas.informe_inspeccion ii
             ON ii.id_orden_trabajo = sot.id_orden_trabajo
            AND ii.is_deleted = FALSE
      LEFT JOIN acometidas.contrato_servicio cs
             ON cs.id_solicitud = s.id_solicitud
            AND cs.is_deleted   = FALSE
      LEFT JOIN acometidas.registro_catastral rc
             ON rc.id_solicitud = s.id_solicitud
            AND rc.is_deleted   = FALSE
      LEFT JOIN public.cliente_usuario cu ON cu.cliente_id = s.id_cliente
      WHERE s.id_solicitud = $1
        AND s.is_deleted = FALSE`,
        [solicitudId],
      );

    if (result.length === 0) return null;

    // Reutilizar lógica de mapeo a TrackingSolicitudResponse (tomando el primer resultado)
    const row = result[0];
    const phaseInfo = RequestPostgreSQLPersistence.STEP_MAP[
      row.estado_codigo
    ] ?? { step: 'solicitud', index: 0 };
    return RequestAdapter.toTrackingSolicitudResponseFromSqlResult(
      row,
      phaseInfo,
    );
  }
}
