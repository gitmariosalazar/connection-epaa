import { SUSPENSION_STATE_IDS } from '../../domain/constants/suspension-process.constants';
import { SuspensionConnectionStatusModel } from '../../domain/schemas/models/suspension-connection-status.model';
import { SuspensionDocumentModel } from '../../domain/schemas/models/suspension-document.model';
import { SuspensionHistoryEntryModel } from '../../domain/schemas/models/suspension-history-entry.model';
import {
  SuspensionRequestModel,
  SuspensionStatusHistoryItem,
  SuspensionStepperItem,
} from '../../domain/schemas/models/suspension-request.model';
import { SuspensionRequirementModel } from '../../domain/schemas/models/suspension-requirement.model';
import {
  SuspensionConnectionContextSqlRow,
  SuspensionDocumentSqlRow,
  SuspensionHistoryEntrySqlRow,
  SuspensionRequestSqlRow,
  SuspensionRequestStatusHistorySqlRow,
  SuspensionRequestStepperSqlRow,
  SuspensionRequirementSqlRow,
} from '../interfaces/sql/suspension-process.sql.result';

export class SuspensionProcessSqlAdapter {
  static toRequirementModel(
    row: SuspensionRequirementSqlRow,
  ): SuspensionRequirementModel {
    return new SuspensionRequirementModel(
      row.id_requisito,
      Number(row.id_tipo_solicitud),
      Number(row.tipo_documento_id),
      row.doc_code,
      row.doc_name,
      row.descripcion,
      row.tipo,
      Boolean(row.es_obligatorio),
      Number(row.costo ?? 0),
      row.nota ?? null,
      Number(row.orden),
      Array.isArray(row.extensiones_permitidas)
        ? row.extensiones_permitidas
        : ['pdf', 'jpg', 'jpeg', 'png'],
      Number(row.tamano_maximo_mb ?? 5),
    );
  }

  static toConnectionStatusModel(
    row: SuspensionConnectionContextSqlRow,
  ): SuspensionConnectionStatusModel {
    const stateId = Number(row.estado_id);
    const isFinalSuspended =
      stateId === SUSPENSION_STATE_IDS.RETIRADA ||
      stateId === SUSPENSION_STATE_IDS.CLAUSURADA;
    const isTempSuspended = stateId === SUSPENSION_STATE_IDS.SUSPENDIDA_VOLUNTARIA;

    return new SuspensionConnectionStatusModel(
      row.acometida_id,
      row.clave_catastral,
      row.predio_clave_catastral ?? null,
      Number(row.sector ?? 0),
      Number(row.cuenta ?? 0),
      row.numero_medidor ?? null,
      row.direccion ?? null,
      row.cliente_id,
      row.nombre_titular,
      stateId,
      row.estado_nombre,
      Boolean(row.estado_activo),
      Boolean(row.permite_facturar),
      Boolean(row.permite_lectura),
      !isTempSuspended && !isFinalSuspended,
      !isFinalSuspended,
      row.solicitud_activa_numero ?? null,
    );
  }

  static toDocumentModel(
    row: SuspensionDocumentSqlRow,
  ): SuspensionDocumentModel {
    const meta = row.metadatos_extras ?? {};
    const validatedBy =
      typeof meta['validado_por'] === 'string' ? meta['validado_por'] : null;
    const validatedAtRaw =
      typeof meta['fecha_validacion'] === 'string'
        ? meta['fecha_validacion']
        : null;
    const replacedDocumentId =
      typeof meta['reemplaza_a'] === 'string' ? meta['reemplaza_a'] : null;

    return new SuspensionDocumentModel(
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
      row.motivo_rechazo ?? null,
      validatedBy,
      validatedAtRaw ? new Date(validatedAtRaw) : null,
      replacedDocumentId,
      new Date(row.created_at),
    );
  }

  static toStatusHistoryItem(
    row: SuspensionRequestStatusHistorySqlRow,
  ): SuspensionStatusHistoryItem {
    return {
      historyId: row.id_historial,
      previousStatus: row.estado_anterior ?? null,
      newStatus: row.estado_nuevo,
      actionUserId: row.id_usuario_accion ?? null,
      comment: row.comentario ?? null,
      changedAt: new Date(row.fecha_cambio),
    };
  }

  static toStepperItem(
    row: SuspensionRequestStepperSqlRow,
  ): SuspensionStepperItem {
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

  static toRequestModel(
    row: SuspensionRequestSqlRow,
    documents: SuspensionDocumentModel[] = [],
    statusHistory: SuspensionStatusHistoryItem[] = [],
    stepper: SuspensionStepperItem[] = [],
  ): SuspensionRequestModel {
    const extra = row.datos_adicionales ?? {};
    const rawType = String(extra['tipo_suspension'] ?? 'TEMPORAL')
      .trim()
      .toUpperCase();
    const suspensionType: 'TEMPORAL' | 'DEFINITIVA' =
      rawType === 'DEFINITIVA' ? 'DEFINITIVA' : 'TEMPORAL';
    const reason =
      typeof extra['motivo'] === 'string' ? extra['motivo'] : null;

    return new SuspensionRequestModel(
      row.id_solicitud,
      row.numero_solicitud,
      Number(row.id_tipo_solicitud),
      row.acometida_id ?? null,
      row.id_cliente,
      row.nombre_cliente ?? null,
      row.tipo_persona,
      suspensionType,
      reason,
      row.estado,
      row.canal_atencion_codigo,
      row.direccion,
      row.clave_catastral ?? null,
      row.id_analista ?? null,
      row.motivo_rechazo ?? null,
      extra,
      new Date(row.created_at),
      new Date(row.updated_at),
      documents,
      statusHistory,
      stepper,
    );
  }

  static toHistoryEntryModel(
    row: SuspensionHistoryEntrySqlRow,
  ): SuspensionHistoryEntryModel {
    const newStateId = Number(row.estado_nuevo_id);
    const suspensionType: 'TEMPORAL' | 'DEFINITIVA' =
      newStateId === SUSPENSION_STATE_IDS.RETIRADA ||
      newStateId === SUSPENSION_STATE_IDS.CLAUSURADA
        ? 'DEFINITIVA'
        : 'TEMPORAL';

    return new SuspensionHistoryEntryModel(
      Number(row.historial_id),
      row.acometida_id,
      row.identificacion_titular,
      row.nombre_titular,
      row.estado_anterior_id !== null ? Number(row.estado_anterior_id) : null,
      row.estado_previo ?? null,
      newStateId,
      row.estado_nuevo,
      suspensionType,
      new Date(row.fecha_cambio),
      new Date(row.fecha_efectiva),
      row.motivo,
      row.numero_tramite ?? null,
      row.observaciones ?? null,
      row.usuario_id ?? null,
      row.usuario_operador ?? null,
      row.origen,
      row.documento_id ?? null,
      row.archivo_respaldo ?? null,
      row.ruta_minio ?? null,
      row.file_hash_sha256 ?? null,
    );
  }
}
