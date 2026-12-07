import {
  SUSPENSION_DOCUMENT_CODES,
  SUSPENSION_STATE_IDS,
  SUSPENSION_WORK_ORDER_TYPE_IDS,
  SUSPENSION_WORK_ORDER_TYPE_LABELS,
} from '../constants/suspension-process.constants';
import {
  SuspensionDocumentStorageStatusEnum,
  SuspensionDocumentValidationDecisionEnum,
  SuspensionPersonTypeEnum,
  SuspensionStatusEnum,
  SuspensionTypeEnum,
} from '../enums/suspension-process.enums';

export interface SuspensionPolicyValidationResult {
  isValid: boolean;
  reason?: string;
}

export interface SuspensionDocumentDecisionInput {
  documentId: string;
  validationStatus: string;
  observation?: string | null;
}

/**
 * SuspensionDomainPolicy — Reglas puras de dominio (sin dependencias externas).
 * Garantiza todos los blindajes de negocio del Trámite 7 (SUSPENSION_SERVICIO: Temporal y Definitiva).
 */
export class SuspensionDomainPolicy {
  private static readonly ALLOWED_TRANSITIONS: Record<
    SuspensionStatusEnum,
    readonly SuspensionStatusEnum[]
  > = {
    [SuspensionStatusEnum.DRAFT]: [
      SuspensionStatusEnum.DOCS_SUBMITTED,
      SuspensionStatusEnum.ANULADA,
    ],
    [SuspensionStatusEnum.DOCS_SUBMITTED]: [
      SuspensionStatusEnum.DOCS_APPROVED,
      SuspensionStatusEnum.DOCS_REJECTED,
      SuspensionStatusEnum.ANULADA,
    ],
    [SuspensionStatusEnum.DOCS_REJECTED]: [
      SuspensionStatusEnum.DOCS_SUBMITTED,
      SuspensionStatusEnum.ANULADA,
    ],
    [SuspensionStatusEnum.DOCS_APPROVED]: [
      SuspensionStatusEnum.PAGO_PENDIENTE,
      SuspensionStatusEnum.PAGO_CONFIRMADO,
      SuspensionStatusEnum.OT_INSTALACION_EMITIDA,
      SuspensionStatusEnum.ANULADA,
    ],
    [SuspensionStatusEnum.PAGO_PENDIENTE]: [
      SuspensionStatusEnum.PAGO_CONFIRMADO,
      SuspensionStatusEnum.ANULADA,
    ],
    [SuspensionStatusEnum.PAGO_CONFIRMADO]: [
      SuspensionStatusEnum.OT_INSTALACION_EMITIDA,
      SuspensionStatusEnum.INSTALACION_EN_PROCESO,
      SuspensionStatusEnum.INSTALACION_COMPLETADA,
      SuspensionStatusEnum.SUMINISTRO_ACTIVO,
      SuspensionStatusEnum.ANULADA,
    ],
    [SuspensionStatusEnum.OT_INSTALACION_EMITIDA]: [
      SuspensionStatusEnum.INSTALACION_EN_PROCESO,
      SuspensionStatusEnum.INSTALACION_COMPLETADA,
      SuspensionStatusEnum.SUMINISTRO_ACTIVO,
      SuspensionStatusEnum.ANULADA,
    ],
    [SuspensionStatusEnum.INSTALACION_EN_PROCESO]: [
      SuspensionStatusEnum.INSTALACION_COMPLETADA,
      SuspensionStatusEnum.SUMINISTRO_ACTIVO,
      SuspensionStatusEnum.ANULADA,
    ],
    [SuspensionStatusEnum.INSTALACION_COMPLETADA]: [
      SuspensionStatusEnum.SUMINISTRO_ACTIVO,
      SuspensionStatusEnum.ANULADA,
    ],
    [SuspensionStatusEnum.SUMINISTRO_ACTIVO]: [],
    [SuspensionStatusEnum.ANULADA]: [],
  };

  public static isValidSuspensionType(
    value: string,
  ): value is SuspensionTypeEnum {
    return (
      value === SuspensionTypeEnum.TEMPORAL ||
      value === SuspensionTypeEnum.DEFINITIVA
    );
  }

  public static isValidPersonType(
    value: string,
  ): value is SuspensionPersonTypeEnum {
    return (
      value === SuspensionPersonTypeEnum.NATURAL ||
      value === SuspensionPersonTypeEnum.JURIDICA
    );
  }

  public static isValidStatus(value: string): value is SuspensionStatusEnum {
    return Object.values(SuspensionStatusEnum).includes(
      value as SuspensionStatusEnum,
    );
  }

  public static resolveTargetStateId(
    suspensionType: SuspensionTypeEnum,
  ): number {
    return suspensionType === SuspensionTypeEnum.DEFINITIVA
      ? SUSPENSION_STATE_IDS.RETIRADA
      : SUSPENSION_STATE_IDS.SUSPENDIDA_VOLUNTARIA;
  }

  /**
   * Valida que la acometida no se encuentre ya en el estado de suspensión solicitado.
   * Permite escalar de SUSPENDIDA_VOLUNTARIA (3) -> DEFINITIVA (15: RETIRADA).
   */
  public static validateConnectionCanBeSuspended(
    currentStateId: number,
    suspensionType: SuspensionTypeEnum,
  ): SuspensionPolicyValidationResult {
    if (
      suspensionType === SuspensionTypeEnum.TEMPORAL &&
      currentStateId === SUSPENSION_STATE_IDS.SUSPENDIDA_VOLUNTARIA
    ) {
      return {
        isValid: false,
        reason:
          'La acometida ya se encuentra en estado SUSPENDIDA_VOLUNTARIA (Suspensión Temporal).',
      };
    }

    if (
      currentStateId === SUSPENSION_STATE_IDS.RETIRADA ||
      currentStateId === SUSPENSION_STATE_IDS.CLAUSURADA
    ) {
      return {
        isValid: false,
        reason:
          'La acometida ya se encuentra en estado de Suspensión Definitiva (RETIRADA / CLAUSURADA).',
      };
    }

    return { isValid: true };
  }

  public static validateRequesterOwnsConnection(
    currentClientId: string,
    requesterClientId?: string | null,
  ): SuspensionPolicyValidationResult {
    const normalizedRequester = requesterClientId?.trim();
    if (!normalizedRequester) {
      return { isValid: true };
    }
    if (currentClientId.trim() !== normalizedRequester) {
      return {
        isValid: false,
        reason:
          'Solo el titular vigente de la acometida puede solicitar la suspensión del servicio desde el portal de clientes.',
      };
    }
    return { isValid: true };
  }

  public static validateRequesterParticipatesInRequest(
    clientId: string,
    requesterClientId?: string | null,
  ): SuspensionPolicyValidationResult {
    const normalizedRequester = requesterClientId?.trim();
    if (!normalizedRequester) {
      return { isValid: true };
    }
    if (clientId.trim() !== normalizedRequester) {
      return {
        isValid: false,
        reason:
          'No tiene permisos para operar sobre una solicitud de suspensión que no le pertenece.',
      };
    }
    return { isValid: true };
  }

  public static validateCutoffReading(
    cutoffReading?: number | null,
  ): SuspensionPolicyValidationResult {
    if (cutoffReading === undefined || cutoffReading === null) {
      return { isValid: true };
    }
    if (!Number.isFinite(cutoffReading) || cutoffReading < 0) {
      return {
        isValid: false,
        reason:
          'La lectura de corte debe ser un valor numérico mayor o igual a 0.',
      };
    }
    return { isValid: true };
  }

  public static validateStatusTransition(
    currentStatus: string,
    targetStatus: string,
  ): SuspensionPolicyValidationResult {
    if (!this.isValidStatus(currentStatus)) {
      return {
        isValid: false,
        reason: `Estado actual desconocido para suspensión de servicio: ${currentStatus}`,
      };
    }
    if (!this.isValidStatus(targetStatus)) {
      return {
        isValid: false,
        reason: `Estado destino inválido para suspensión de servicio: ${targetStatus}`,
      };
    }
    if (currentStatus === targetStatus) {
      return {
        isValid: false,
        reason: `La solicitud ya se encuentra en estado ${targetStatus}.`,
      };
    }
    const allowed = this.ALLOWED_TRANSITIONS[currentStatus] ?? [];
    if (!allowed.includes(targetStatus)) {
      return {
        isValid: false,
        reason: `Transición inválida para trámite SUSPENSION_SERVICIO: ${currentStatus} -> ${targetStatus}. Permitidas: ${allowed.join(', ') || 'ninguna (estado terminal)'}.`,
      };
    }
    return { isValid: true };
  }

  /**
   * Requisitos mínimos obligatorios al ingresar la solicitud (DRAFT -> DOCS_SUBMITTED):
   * 1. Formulario Solicitud a Gerencia General (24: FORMULARIO_SUSPENSION_SERVICIO)
   * 2. Copia de cédula y papeleta (1: CEDULA)
   * 3. Copia de la última factura cancelada (2: PLANILLA_AGUA)
   * Nota: El comprobante de tasa ($25.00, 25: COMPROBANTE_TASA_SUSPENSION) puede adjuntarse
   * al inicio o posteriormente cuando se emite la orden de pago (PAGO_PENDIENTE).
   */
  public static getInitialRequiredDocumentCodes(): readonly string[] {
    return [
      SUSPENSION_DOCUMENT_CODES.FORMULARIO_SUSPENSION_SERVICIO,
      SUSPENSION_DOCUMENT_CODES.CEDULA,
      SUSPENSION_DOCUMENT_CODES.PLANILLA_AGUA,
    ];
  }

  public static validateRequiredDocumentsForSubmission(
    uploadedDocumentCodes: string[],
  ): SuspensionPolicyValidationResult {
    const normalizedUploaded = new Set(
      uploadedDocumentCodes
        .map((code) => code?.trim().toUpperCase())
        .filter(Boolean),
    );

    const required = this.getInitialRequiredDocumentCodes();
    const missing = required.filter((code) => !normalizedUploaded.has(code));

    if (missing.length > 0) {
      const labels: Record<string, string> = {
        [SUSPENSION_DOCUMENT_CODES.FORMULARIO_SUSPENSION_SERVICIO]:
          'Solicitud dirigida al Gerente General',
        [SUSPENSION_DOCUMENT_CODES.CEDULA]:
          'Copia de cédula y papeleta actualizada',
        [SUSPENSION_DOCUMENT_CODES.PLANILLA_AGUA]:
          'Copia de la última factura cancelada',
      };
      const missingReadable = missing.map((code) => labels[code] ?? code);
      return {
        isValid: false,
        reason: `Faltan documentos obligatorios para solicitar la suspensión: ${missingReadable.join(', ')}.`,
      };
    }

    return { isValid: true };
  }

  public static validateRequestAcceptsDocumentValidation(
    currentStatus: string,
  ): SuspensionPolicyValidationResult {
    if (currentStatus !== SuspensionStatusEnum.DOCS_SUBMITTED) {
      return {
        isValid: false,
        reason: `Solo se pueden validar documentos cuando la solicitud está en DOCS_SUBMITTED (estado actual: ${currentStatus}).`,
      };
    }
    return { isValid: true };
  }

  public static validateRequestAcceptsDocumentResubmission(
    currentStatus: string,
  ): SuspensionPolicyValidationResult {
    if (currentStatus !== SuspensionStatusEnum.DOCS_REJECTED) {
      return {
        isValid: false,
        reason: `Solo se permite reenviar documentos corregidos cuando la solicitud está en DOCS_REJECTED (estado actual: ${currentStatus}).`,
      };
    }
    return { isValid: true };
  }

  public static validateDocumentDecisions(
    decisions: SuspensionDocumentDecisionInput[],
    requestDocumentIds: readonly string[],
  ): SuspensionPolicyValidationResult {
    if (!Array.isArray(decisions) || decisions.length === 0) {
      return {
        isValid: false,
        reason: 'Debe enviar al menos una decisión de validación documental.',
      };
    }

    const validIds = new Set(requestDocumentIds);
    const seenIds = new Set<string>();

    for (const item of decisions) {
      const docId = item.documentId?.trim();
      if (!docId || !validIds.has(docId)) {
        return {
          isValid: false,
          reason: `El documento ${item.documentId} no pertenece al expediente activo de la solicitud.`,
        };
      }
      if (seenIds.has(docId)) {
        return {
          isValid: false,
          reason: `El documento ${docId} está duplicado en la lista de decisiones.`,
        };
      }
      seenIds.add(docId);

      const status = item.validationStatus?.trim().toUpperCase();
      if (
        status !== SuspensionDocumentValidationDecisionEnum.APROBADO &&
        status !== SuspensionDocumentValidationDecisionEnum.RECHAZADO
      ) {
        return {
          isValid: false,
          reason: `Estado de validación inválido para documento ${docId}: "${item.validationStatus}". Permitidos: APROBADO, RECHAZADO.`,
        };
      }
      if (
        status === SuspensionDocumentValidationDecisionEnum.RECHAZADO &&
        !item.observation?.trim()
      ) {
        return {
          isValid: false,
          reason: `Debe especificar el motivo de rechazo para el documento ${docId}.`,
        };
      }
    }

    return { isValid: true };
  }

  public static computeNextStatusAfterValidation(
    resultingStatuses: readonly string[],
  ): SuspensionStatusEnum | null {
    if (resultingStatuses.length === 0) return null;
    const normalized = resultingStatuses.map((s) => s.toUpperCase());
    if (normalized.includes(SuspensionDocumentStorageStatusEnum.RECHAZADO)) {
      return SuspensionStatusEnum.DOCS_REJECTED;
    }
    if (
      normalized.every((s) => s === SuspensionDocumentStorageStatusEnum.APROBADO)
    ) {
      return SuspensionStatusEnum.DOCS_APPROVED;
    }
    return null;
  }

  public static validateRequestAcceptsPaymentReceiptUpload(
    currentStatus: string,
  ): SuspensionPolicyValidationResult {
    if (currentStatus !== SuspensionStatusEnum.PAGO_PENDIENTE) {
      return {
        isValid: false,
        reason: `Solo se puede adjuntar comprobante de pago de tasa cuando la solicitud está en PAGO_PENDIENTE (estado actual: ${currentStatus}).`,
      };
    }
    return { isValid: true };
  }

  /**
   * Extrae el UUID del comprobante de pago específicamente asociado a la orden de pago
   * actual (`PAGO_PENDIENTE`), evitando confundirlo con documentos subidos en la fase inicial.
   */
  public static resolvePaymentOrderReceiptDocumentId(
    additionalData: Record<string, unknown> | undefined | null,
  ): string | null {
    if (!additionalData) return null;
    const raw = additionalData['comprobante_pago_documento_id'];
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  public static validateRequestAcceptsPaymentReceiptValidation(
    currentStatus: string,
  ): SuspensionPolicyValidationResult {
    if (currentStatus !== SuspensionStatusEnum.PAGO_PENDIENTE) {
      return {
        isValid: false,
        reason: `Solo se puede validar o rechazar el comprobante de pago cuando la solicitud está en PAGO_PENDIENTE (estado actual: ${currentStatus}).`,
      };
    }
    return { isValid: true };
  }

  public static validatePaymentReceiptDecision(
    decision: string,
    observation?: string | null,
  ): SuspensionPolicyValidationResult {
    const normalized = decision?.trim().toUpperCase();
    if (
      normalized !== SuspensionDocumentValidationDecisionEnum.APROBADO &&
      normalized !== SuspensionDocumentValidationDecisionEnum.RECHAZADO
    ) {
      return {
        isValid: false,
        reason: `Decisión inválida para comprobante de pago: "${decision}". Permitidos: APROBADO, RECHAZADO.`,
      };
    }
    if (
      normalized === SuspensionDocumentValidationDecisionEnum.RECHAZADO &&
      !observation?.trim()
    ) {
      return {
        isValid: false,
        reason:
          'Debe indicar un motivo u observación obligatoria al rechazar el comprobante de pago.',
      };
    }
    return { isValid: true };
  }

  public static validateRequestAcceptsFieldEvidenceUpload(
    currentStatus: string,
  ): SuspensionPolicyValidationResult {
    const allowed: readonly string[] = [
      SuspensionStatusEnum.PAGO_CONFIRMADO,
      SuspensionStatusEnum.OT_INSTALACION_EMITIDA,
      SuspensionStatusEnum.INSTALACION_EN_PROCESO,
      SuspensionStatusEnum.INSTALACION_COMPLETADA,
    ];
    if (!allowed.includes(currentStatus)) {
      return {
        isValid: false,
        reason: `Solo se puede adjuntar el acta o fotografía de suspensión en campo a partir de PAGO_CONFIRMADO / Orden de Corte (estado actual: ${currentStatus}).`,
      };
    }
    return { isValid: true };
  }

  public static resolveWorkOrderTypeId(
    suspensionType: SuspensionTypeEnum | 'TEMPORAL' | 'DEFINITIVA',
  ): number {
    return suspensionType === SuspensionTypeEnum.DEFINITIVA
      ? SUSPENSION_WORK_ORDER_TYPE_IDS.DEFINITIVA
      : SUSPENSION_WORK_ORDER_TYPE_IDS.TEMPORAL;
  }

  public static resolveWorkOrderTypeLabel(
    suspensionType: SuspensionTypeEnum | 'TEMPORAL' | 'DEFINITIVA',
  ): string {
    return suspensionType === SuspensionTypeEnum.DEFINITIVA
      ? SUSPENSION_WORK_ORDER_TYPE_LABELS.DEFINITIVA
      : SUSPENSION_WORK_ORDER_TYPE_LABELS.TEMPORAL;
  }

  public static resolveLinkedWorkOrderCode(
    additionalData: Record<string, unknown> | undefined | null,
  ): string | null {
    if (!additionalData) return null;
    const raw = additionalData['orden_trabajo_codigo'];
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  public static validateWorkOrderPriority(
    priorityId?: number | null,
  ): SuspensionPolicyValidationResult {
    if (priorityId === undefined || priorityId === null) {
      return { isValid: true };
    }
    if (!Number.isInteger(priorityId) || priorityId < 1 || priorityId > 5) {
      return {
        isValid: false,
        reason:
          'La prioridad de la Orden de Trabajo debe ser un entero entre 1 (Emergencia) y 5 (Baja).',
      };
    }
    return { isValid: true };
  }

  public static validateRequestAcceptsCutOrderIssuance(
    currentStatus: string,
    additionalData?: Record<string, unknown> | null,
  ): SuspensionPolicyValidationResult {
    const allowed: readonly string[] = [
      SuspensionStatusEnum.PAGO_CONFIRMADO,
      SuspensionStatusEnum.DOCS_APPROVED,
    ];
    if (!allowed.includes(currentStatus)) {
      return {
        isValid: false,
        reason: `Solo se puede emitir la Orden de Corte a Cuadrilla desde PAGO_CONFIRMADO o DOCS_APPROVED (estado actual: ${currentStatus}).`,
      };
    }

    const existingOrderCode = this.resolveLinkedWorkOrderCode(additionalData);
    if (existingOrderCode) {
      return {
        isValid: false,
        reason: `La solicitud ya tiene una Orden de Trabajo de corte emitida (${existingOrderCode}).`,
      };
    }

    return { isValid: true };
  }
}
