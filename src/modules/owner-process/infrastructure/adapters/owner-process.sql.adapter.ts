import { CurrentOwnerModel } from '../../domain/schemas/models/current-owner.model';
import {
  OwnerChangeRequestModel,
  OwnerRequestStatusHistoryItem,
  OwnerRequestStepperItem,
} from '../../domain/schemas/models/owner-change-request.model';
import { OwnerDocumentModel } from '../../domain/schemas/models/owner-document.model';
import { OwnerHistoryEntryModel } from '../../domain/schemas/models/owner-history-entry.model';
import { OwnerRequirementModel } from '../../domain/schemas/models/owner-requirement.model';
import {
  CurrentOwnerSqlRow,
  OwnerChangeRequestSqlRow,
  OwnerDocumentSqlRow,
  OwnerHistoryEntrySqlRow,
  OwnerRequestStatusHistorySqlRow,
  OwnerRequestStepperSqlRow,
  OwnerRequirementSqlRow,
} from '../interfaces/sql/owner-process.sql.result';

/**
 * OwnerProcessSqlAdapter — Traduce filas SQL nativas a Modelos de Dominio puros (Zero `any`).
 */
export class OwnerProcessSqlAdapter {
  private static parseExtensions(raw: string[] | string | null): string[] {
    if (Array.isArray(raw)) {
      return raw.map((item) => String(item).trim()).filter(Boolean);
    }
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          return parsed.map((item) => String(item).trim()).filter(Boolean);
        }
      } catch {
        return raw
          .replace(/^\{|\}$/g, '')
          .split(',')
          .map((item) => item.replace(/"/g, '').trim())
          .filter(Boolean);
      }
    }
    return ['pdf', 'jpg', 'jpeg', 'png'];
  }

  public static toRequirementModel(
    row: OwnerRequirementSqlRow,
  ): OwnerRequirementModel {
    return new OwnerRequirementModel(
      row.id_requisito,
      Number(row.id_tipo_solicitud),
      Number(row.tipo_documento_id),
      row.tipo_documento_codigo,
      row.tipo_documento_nombre,
      row.descripcion,
      row.tipo,
      Boolean(row.es_obligatorio),
      Number(row.costo ?? 0),
      row.nota ?? null,
      Number(row.orden ?? 1),
      this.parseExtensions(row.extensiones_permitidas),
      Number(row.tamano_maximo_mb ?? 5),
    );
  }

  public static toCurrentOwnerModel(row: CurrentOwnerSqlRow): CurrentOwnerModel {
    return new CurrentOwnerModel(
      row.acometida_id,
      row.clave_catastral,
      row.predio_clave_catastral ?? null,
      Number(row.sector),
      Number(row.cuenta),
      row.numero_medidor ?? null,
      row.cliente_id_actual,
      row.nombre_cliente_actual,
      row.cliente_id_valido ?? null,
      row.propietario_acometida_id ?? null,
      row.fecha_inicio_titularidad
        ? new Date(row.fecha_inicio_titularidad)
        : null,
      row.lectura_inicial_titularidad !== null &&
      row.lectura_inicial_titularidad !== undefined
        ? Number(row.lectura_inicial_titularidad)
        : null,
      row.numero_tramite ?? null,
      row.documento_respaldo ?? null,
      row.observacion ?? null,
      row.documento_id ?? null,
      row.id_solicitud ?? null,
    );
  }

  public static toHistoryEntryModel(
    row: OwnerHistoryEntrySqlRow,
  ): OwnerHistoryEntryModel {
    return new OwnerHistoryEntryModel(
      row.propietario_acometida_id,
      row.acometida_id,
      row.cliente_id_anterior ?? null,
      row.nombre_dueno_anterior ?? null,
      row.cliente_id_actual,
      row.nombre_dueno_actual,
      new Date(row.fecha_desde),
      row.fecha_hasta ? new Date(row.fecha_hasta) : null,
      row.fecha_hasta === null,
      row.numero_medidor ?? null,
      row.lectura_corte !== null && row.lectura_corte !== undefined
        ? Number(row.lectura_corte)
        : null,
      row.numero_tramite ?? null,
      row.documento_respaldo ?? null,
      row.predio_clave_catastral ?? null,
      row.usuario_id ?? null,
      row.observacion ?? null,
      row.documento_id ?? null,
      row.id_solicitud ?? null,
      row.archivo_documento ?? null,
      row.ruta_minio ?? null,
      row.file_hash_sha256 ?? null,
      new Date(row.created_at),
    );
  }

  public static toDocumentModel(row: OwnerDocumentSqlRow): OwnerDocumentModel {
    const metadata = row.metadatos_extras ?? {};
    const validatedByRaw = metadata['validado_por'];
    const validatedAtRaw = metadata['fecha_validacion'];
    const replacedDocRaw = metadata['reemplaza_a'];

    const validatedBy =
      typeof validatedByRaw === 'string' && validatedByRaw.trim()
        ? validatedByRaw.trim()
        : null;
    const validatedAt =
      typeof validatedAtRaw === 'string' && !Number.isNaN(Date.parse(validatedAtRaw))
        ? new Date(validatedAtRaw)
        : null;
    const replacedDocumentId =
      typeof replacedDocRaw === 'string' && replacedDocRaw.trim()
        ? replacedDocRaw.trim()
        : null;

    return new OwnerDocumentModel(
      row.documento_id,
      Number(row.tipo_documento_id),
      row.tipo_documento_codigo,
      row.tipo_documento_nombre,
      row.nombre_original,
      row.storage_path,
      row.mime_type,
      Number(row.file_size_bytes ?? 0),
      row.file_hash_sha256,
      row.estado,
      new Date(row.created_at),
      row.motivo_rechazo ?? null,
      validatedBy,
      validatedAt,
      replacedDocumentId,
    );
  }

  public static toStatusHistoryItem(
    row: OwnerRequestStatusHistorySqlRow,
  ): OwnerRequestStatusHistoryItem {
    return {
      historyId: row.id_historial,
      previousStatus: row.estado_anterior ?? null,
      newStatus: row.estado_nuevo,
      actionUserId: row.id_usuario_accion ?? null,
      comment: row.comentario ?? null,
      changedAt: new Date(row.fecha_cambio),
    };
  }

  public static toStepperItem(
    row: OwnerRequestStepperSqlRow,
  ): OwnerRequestStepperItem {
    return {
      stepOrder: Number(row.orden_flujo),
      statusCode: row.estado_codigo,
      label: row.etiqueta_personalizada,
      description: row.descripcion_paso ?? null,
      isInitial: Boolean(row.es_inicial),
      isTerminal: Boolean(row.es_terminal),
      color: row.color ?? null,
      icon: row.icono ?? null,
    };
  }

  public static toRequestModel(
    row: OwnerChangeRequestSqlRow,
    documents: OwnerDocumentModel[] = [],
    statusHistory: OwnerRequestStatusHistoryItem[] = [],
    stepper: OwnerRequestStepperItem[] = [],
  ): OwnerChangeRequestModel {
    return new OwnerChangeRequestModel(
      row.id_solicitud,
      row.numero_solicitud,
      Number(row.id_tipo_solicitud),
      row.acometida_id ?? null,
      row.id_cliente,
      row.nombre_cliente_nuevo ?? null,
      row.cliente_id_anterior ?? null,
      row.nombre_cliente_anterior ?? null,
      row.tipo_persona,
      row.direccion,
      row.clave_catastral ?? null,
      row.estado,
      row.id_analista ?? null,
      row.canal_atencion_codigo ?? null,
      row.motivo_rechazo ?? null,
      row.datos_adicionales ?? {},
      new Date(row.created_at),
      new Date(row.updated_at),
      documents,
      statusHistory,
      stepper,
    );
  }
}
