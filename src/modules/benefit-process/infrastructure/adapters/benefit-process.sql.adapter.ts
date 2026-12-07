import { BenefitDomainPolicy } from '../../domain/services/benefit-domain.policy';
import { BenefitConnectionContext } from '../../domain/contracts/benefit-process.interface.repository';
import { BenefitConnectionStatusModel } from '../../domain/schemas/models/benefit-connection-status.model';
import { BenefitDocumentModel } from '../../domain/schemas/models/benefit-document.model';
import { BenefitRecordModel } from '../../domain/schemas/models/benefit-record.model';
import {
  BenefitRequestModel,
  BenefitStatusHistoryItem,
  BenefitStepperItem,
} from '../../domain/schemas/models/benefit-request.model';
import { BenefitRequirementModel } from '../../domain/schemas/models/benefit-requirement.model';
import {
  BenefitConnectionContextSqlRow,
  BenefitConnectionStatusSqlRow,
  BenefitDocumentSqlRow,
  BenefitRecordSqlRow,
  BenefitRequestHistorySqlRow,
  BenefitRequestSqlRow,
  BenefitRequestStepperSqlRow,
  BenefitRequirementSqlRow,
} from '../interfaces/sql/benefit-process.sql.result';

export class BenefitProcessSqlAdapter {
  private static parseExtensions(raw: string[] | string | null): string[] {
    if (!raw) return ['pdf', 'jpg', 'jpeg', 'png'];
    if (Array.isArray(raw)) return raw.map((e) => String(e));
    const trimmed = raw.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      return trimmed
        .slice(1, -1)
        .split(',')
        .map((item) => item.replace(/"/g, '').trim())
        .filter(Boolean);
    }
    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  public static toRequirementModel(
    row: BenefitRequirementSqlRow,
  ): BenefitRequirementModel {
    const requestTypeId = Number(row.id_tipo_solicitud);
    return {
      requirementId: row.id_requisito,
      requestTypeId,
      benefitType:
        BenefitDomainPolicy.resolveBenefitTypeFromRequestTypeId(requestTypeId),
      documentTypeId: Number(row.tipo_documento_id),
      documentTypeCode: row.doc_code,
      documentTypeName: row.doc_name,
      description: row.descripcion,
      requirementType: row.tipo,
      isMandatory: Boolean(row.es_obligatorio),
      cost: Number(row.costo ?? 0),
      note: row.nota ?? null,
      order: Number(row.orden ?? 0),
      allowedExtensions: this.parseExtensions(row.extensiones_permitidas),
      maxSizeMb: Number(row.tamano_maximo_mb ?? 5),
    };
  }

  public static toConnectionContext(
    row: BenefitConnectionContextSqlRow,
  ): BenefitConnectionContext {
    return {
      connectionId: row.acometida_id,
      clientId: row.cliente_id,
      cadastralKey: row.clave_catastral,
      sector: Number(row.sector),
      account: Number(row.cuenta),
      address: row.direccion ?? null,
      meterNumber: row.numero_medidor ?? null,
      currentStateId: Number(row.estado_acometida_id),
      currentStateName: row.estado_nombre,
      isServiceActive: Boolean(row.es_servicio_activo),
    };
  }

  public static toBenefitRecordModel(
    row: BenefitRecordSqlRow,
  ): BenefitRecordModel {
    const normalizedCode = (row.tipo_beneficio_codigo ?? '').toUpperCase();
    const benefitTypeCode: 'TERCERA_EDAD' | 'DISCAPACIDAD' =
      normalizedCode.includes('DISCAP') || Number(row.tipo_beneficio_id) === 2
        ? 'DISCAPACIDAD'
        : 'TERCERA_EDAD';

    return {
      benefitId: row.id_acometida_beneficio,
      connectionId: row.acometida_id,
      clientId: row.cliente_id,
      clientName: row.nombre_cliente,
      benefitTypeId: Number(row.tipo_beneficio_id),
      benefitTypeCode,
      benefitTypeName: row.tipo_beneficio_nombre,
      chargeConceptId: Number(row.concepto_cobro_id),
      benefitGroup: row.grupo_beneficio,
      isAccumulable: Boolean(row.es_acumulable),
      resolutionNumber: row.numero_resolucion ?? null,
      conadisCard: row.carnet_conadis ?? null,
      disabilityPercentage:
        row.porcentaje_discapacidad !== null &&
        row.porcentaje_discapacidad !== undefined
          ? Number(row.porcentaje_discapacidad)
          : null,
      startDate: new Date(row.fecha_inicio),
      expirationDate: row.fecha_vencimiento
        ? new Date(row.fecha_vencimiento)
        : null,
      endDate: row.fecha_fin ? new Date(row.fecha_fin) : null,
      terminationReason: row.motivo_finalizacion ?? null,
      status: row.estado,
      requestId: row.id_solicitud ?? null,
      requestNumber: row.numero_solicitud ?? null,
      supportDocumentId: row.documento_soporte_id ?? null,
      supportDocumentName: row.archivo_respaldo ?? null,
      supportDocumentStoragePath: row.ruta_minio ?? null,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }

  public static toConnectionStatusModel(
    row: BenefitConnectionStatusSqlRow,
    activeBenefit: BenefitRecordModel | null,
    clientActiveBenefitOtherConnection: BenefitRecordModel | null,
  ): BenefitConnectionStatusModel {
    const hasPendingReq = Boolean(row.solicitud_activa);
    const hasActiveTercera =
      activeBenefit?.benefitTypeCode === 'TERCERA_EDAD';
    const hasActiveDiscap =
      activeBenefit?.benefitTypeCode === 'DISCAPACIDAD';

    return {
      connectionId: row.acometida_id,
      cadastralKey: row.clave_catastral,
      propertyCadastralKey: row.predio_clave_catastral ?? null,
      sector: Number(row.sector),
      account: Number(row.cuenta),
      meterNumber: row.numero_medidor ?? null,
      address: row.direccion ?? null,
      clientId: row.cliente_id,
      clientName: row.nombre_cliente,
      currentStateId: Number(row.estado_acometida_id),
      currentStateName: row.estado_nombre,
      isServiceActive: Boolean(row.es_servicio_activo),
      activeBenefit,
      clientActiveBenefitOtherConnection,
      activeRequestNumber: row.solicitud_activa ?? null,
      canApplyTerceraEdad: !hasPendingReq && !hasActiveTercera,
      canApplyDiscapacidad: !hasPendingReq && !hasActiveDiscap,
    };
  }

  public static toDocumentModel(
    row: BenefitDocumentSqlRow,
  ): BenefitDocumentModel {
    const extra = row.metadatos_extras ?? {};
    const validatedBy =
      typeof extra['validado_por'] === 'string' ? extra['validado_por'] : null;
    const validatedAtRaw =
      typeof extra['fecha_validacion'] === 'string'
        ? extra['fecha_validacion']
        : null;
    const replacedDocumentId =
      typeof extra['reemplaza_a'] === 'string' ? extra['reemplaza_a'] : null;

    return {
      documentId: row.documento_id,
      documentTypeId: Number(row.tipo_documento_id),
      documentTypeCode: row.tipo_documento_codigo,
      documentTypeName: row.tipo_documento_nombre,
      originalName: row.nombre_original,
      storagePath: row.storage_path,
      mimeType: row.mime_type,
      fileSizeBytes: Number(row.file_size_bytes ?? 0),
      fileHashSha256: row.file_hash_sha256,
      status: row.estado,
      rejectionReason: row.motivo_rechazo ?? null,
      validatedBy,
      validatedAt: validatedAtRaw ? new Date(validatedAtRaw) : null,
      replacedDocumentId,
      createdAt: new Date(row.created_at),
    };
  }

  public static toStatusHistoryItem(
    row: BenefitRequestHistorySqlRow,
  ): BenefitStatusHistoryItem {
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
    row: BenefitRequestStepperSqlRow,
  ): BenefitStepperItem {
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
    row: BenefitRequestSqlRow,
    documents: BenefitDocumentModel[] = [],
    statusHistory: BenefitStatusHistoryItem[] = [],
    stepper: BenefitStepperItem[] = [],
    appliedBenefit: BenefitRecordModel | null = null,
  ): BenefitRequestModel {
    const requestTypeId = Number(row.id_tipo_solicitud);
    const additionalData = row.datos_adicionales ?? {};

    const conadisCard =
      typeof additionalData['carnet_conadis'] === 'string' &&
      additionalData['carnet_conadis'].trim().length > 0
        ? additionalData['carnet_conadis'].trim()
        : null;

    const rawPct = additionalData['porcentaje_discapacidad'];
    const disabilityPercentage =
      typeof rawPct === 'number' && Number.isFinite(rawPct)
        ? rawPct
        : typeof rawPct === 'string' && rawPct.trim().length > 0
          ? Number(rawPct)
          : null;

    const expirationDate =
      typeof additionalData['fecha_vencimiento'] === 'string' &&
      additionalData['fecha_vencimiento'].trim().length > 0
        ? additionalData['fecha_vencimiento'].trim()
        : null;

    const observation =
      typeof additionalData['observacion_solicitud'] === 'string' &&
      additionalData['observacion_solicitud'].trim().length > 0
        ? additionalData['observacion_solicitud'].trim()
        : null;

    return {
      requestId: row.id_solicitud,
      requestNumber: row.numero_solicitud,
      requestTypeId,
      benefitType:
        BenefitDomainPolicy.resolveBenefitTypeFromRequestTypeId(requestTypeId),
      connectionId: row.acometida_id ?? null,
      clientId: row.id_cliente,
      clientName: row.nombre_cliente ?? null,
      personType: row.tipo_persona,
      status: row.estado,
      channel: row.canal_atencion_codigo,
      address: row.direccion,
      cadastralKey: row.clave_catastral ?? null,
      analystId: row.id_analista ?? null,
      rejectionReason: row.motivo_rechazo ?? null,
      conadisCard,
      disabilityPercentage:
        disabilityPercentage !== null && Number.isFinite(disabilityPercentage)
          ? disabilityPercentage
          : null,
      expirationDate,
      observation,
      additionalData,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      documents,
      statusHistory,
      stepper,
      appliedBenefit,
    };
  }
}
