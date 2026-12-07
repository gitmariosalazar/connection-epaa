import {
  OWNER_CHANGE_DOCUMENT_CODES,
} from '../constants/owner-process.constants';
import {
  OwnerChangeStatusEnum,
  OwnerDocumentStorageStatusEnum,
  OwnerDocumentValidationDecisionEnum,
  OwnerPersonTypeEnum,
} from '../enums/owner-process.enums';

export interface PolicyValidationResult {
  isValid: boolean;
  reason?: string;
}

export interface OwnerDocumentDecisionInput {
  documentId: string;
  validationStatus: string;
  observation?: string | null;
}

/**
 * OwnerChangeDomainPolicy — Reglas puras de dominio (sin dependencias externas).
 * Garantiza los blindajes de negocio del Trámite 3 (CAMBIO_TITULAR) antes de tocar la BD.
 */
export class OwnerChangeDomainPolicy {
  private static readonly ALLOWED_TRANSITIONS: Record<
    OwnerChangeStatusEnum,
    readonly OwnerChangeStatusEnum[]
  > = {
    [OwnerChangeStatusEnum.DRAFT]: [
      OwnerChangeStatusEnum.DOCS_SUBMITTED,
      OwnerChangeStatusEnum.ANULADA,
    ],
    [OwnerChangeStatusEnum.DOCS_SUBMITTED]: [
      OwnerChangeStatusEnum.DOCS_APPROVED,
      OwnerChangeStatusEnum.DOCS_REJECTED,
      OwnerChangeStatusEnum.ANULADA,
    ],
    [OwnerChangeStatusEnum.DOCS_REJECTED]: [
      OwnerChangeStatusEnum.DOCS_SUBMITTED,
      OwnerChangeStatusEnum.ANULADA,
    ],
    [OwnerChangeStatusEnum.DOCS_APPROVED]: [
      OwnerChangeStatusEnum.PAGO_PENDIENTE,
      OwnerChangeStatusEnum.PAGO_CONFIRMADO,
      OwnerChangeStatusEnum.SUMINISTRO_ACTIVO,
      OwnerChangeStatusEnum.ANULADA,
    ],
    [OwnerChangeStatusEnum.PAGO_PENDIENTE]: [
      OwnerChangeStatusEnum.PAGO_CONFIRMADO,
      OwnerChangeStatusEnum.ANULADA,
    ],
    [OwnerChangeStatusEnum.PAGO_CONFIRMADO]: [
      OwnerChangeStatusEnum.SUMINISTRO_ACTIVO,
      OwnerChangeStatusEnum.ANULADA,
    ],
    [OwnerChangeStatusEnum.SUMINISTRO_ACTIVO]: [],
    [OwnerChangeStatusEnum.ANULADA]: [],
  };

  public static isValidPersonType(value: string): value is OwnerPersonTypeEnum {
    return (
      value === OwnerPersonTypeEnum.NATURAL ||
      value === OwnerPersonTypeEnum.JURIDICA
    );
  }

  public static isValidStatus(value: string): value is OwnerChangeStatusEnum {
    return Object.values(OwnerChangeStatusEnum).includes(
      value as OwnerChangeStatusEnum,
    );
  }

  public static validateDistinctOwners(
    currentClientId: string,
    newClientId: string,
  ): PolicyValidationResult {
    if (currentClientId.trim() === newClientId.trim()) {
      return {
        isValid: false,
        reason: `El cliente ${newClientId.trim()} ya es el propietario vigente de la acometida.`,
      };
    }
    return { isValid: true };
  }

  /**
   * Cuando la solicitud proviene del portal ciudadano (`requesterClientId` presente),
   * únicamente el propietario vigente de la acometida puede iniciar el traspaso.
   */
  public static validateRequesterOwnsConnection(
    currentClientId: string,
    requesterClientId?: string | null,
  ): PolicyValidationResult {
    const normalizedRequester = requesterClientId?.trim();
    if (!normalizedRequester) {
      return { isValid: true };
    }
    if (currentClientId.trim() !== normalizedRequester) {
      return {
        isValid: false,
        reason:
          'Solo el propietario actual de la acometida puede solicitar el traspaso de titularidad desde el portal de clientes.',
      };
    }
    return { isValid: true };
  }

  /**
   * Valida que un cliente autenticado del portal ciudadano sea parte legítima
   * de la solicitud (titular saliente o nuevo titular) antes de subir comprobante.
   */
  public static validateRequesterParticipatesInRequest(
    newClientId: string,
    previousClientId: string | null | undefined,
    requesterClientId?: string | null,
  ): PolicyValidationResult {
    const normalizedRequester = requesterClientId?.trim();
    if (!normalizedRequester) {
      return { isValid: true };
    }
    const isNewOwner = newClientId.trim() === normalizedRequester;
    const isPreviousOwner =
      (previousClientId ?? '').trim() === normalizedRequester;
    if (!isNewOwner && !isPreviousOwner) {
      return {
        isValid: false,
        reason:
          'No tiene permisos para adjuntar comprobantes en una solicitud que no le pertenece.',
      };
    }
    return { isValid: true };
  }

  /**
   * Regla de dominio: solo se permite subir/reemplazar comprobante de pago
   * cuando la solicitud tiene orden de pago emitida (PAGO_PENDIENTE).
   */
  public static validateRequestAcceptsPaymentReceiptUpload(
    currentStatus: string,
  ): PolicyValidationResult {
    if (currentStatus !== OwnerChangeStatusEnum.PAGO_PENDIENTE) {
      return {
        isValid: false,
        reason: `Solo se puede adjuntar comprobante de pago cuando la solicitud está en estado PAGO_PENDIENTE (estado actual: ${currentStatus}).`,
      };
    }
    return { isValid: true };
  }

  /**
   * Regla de dominio: solo un empleado puede validar o rechazar un comprobante
   * mientras la solicitud está en PAGO_PENDIENTE.
   */
  public static validateRequestAcceptsPaymentReceiptValidation(
    currentStatus: string,
  ): PolicyValidationResult {
    if (currentStatus !== OwnerChangeStatusEnum.PAGO_PENDIENTE) {
      return {
        isValid: false,
        reason: `Solo se puede validar o rechazar el comprobante de pago cuando la solicitud está en PAGO_PENDIENTE (estado actual: ${currentStatus}).`,
      };
    }
    return { isValid: true };
  }

  /**
   * Regla de dominio: la decisión sobre el comprobante de pago debe ser
   * APROBADO o RECHAZADO, y el rechazo exige motivo obligatorio.
   */
  public static validatePaymentReceiptDecision(
    decision: string,
    observation?: string | null,
  ): PolicyValidationResult {
    const normalized = decision?.trim().toUpperCase();
    if (
      normalized !== OwnerDocumentValidationDecisionEnum.APROBADO &&
      normalized !== OwnerDocumentValidationDecisionEnum.RECHAZADO
    ) {
      return {
        isValid: false,
        reason: `Decisión inválida para comprobante de pago: "${decision}". Valores permitidos: APROBADO, RECHAZADO.`,
      };
    }
    if (
      normalized === OwnerDocumentValidationDecisionEnum.RECHAZADO &&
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

  public static validateCutoffReading(
    cutoffReading?: number | null,
  ): PolicyValidationResult {
    if (cutoffReading === undefined || cutoffReading === null) {
      return { isValid: true };
    }
    if (!Number.isFinite(cutoffReading) || cutoffReading < 0) {
      return {
        isValid: false,
        reason: 'La lectura de corte debe ser un valor numérico mayor o igual a 0.',
      };
    }
    return { isValid: true };
  }

  public static validateStatusTransition(
    currentStatus: string,
    targetStatus: string,
  ): PolicyValidationResult {
    if (!this.isValidStatus(currentStatus)) {
      return {
        isValid: false,
        reason: `Estado actual desconocido para cambio de titular: ${currentStatus}`,
      };
    }
    if (!this.isValidStatus(targetStatus)) {
      return {
        isValid: false,
        reason: `Estado destino inválido para cambio de titular: ${targetStatus}`,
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
        reason: `Transición inválida para trámite CAMBIO_TITULAR: ${currentStatus} -> ${targetStatus}. Permitidas: ${allowed.join(', ') || 'ninguna (estado terminal)'}.`,
      };
    }
    return { isValid: true };
  }

  /**
   * Retorna los códigos de documentos exigidos según tipo de persona
   * (Sección 1.B y 10.1 de propietario_acometida.md).
   */
  public static getRequiredDocumentCodes(
    personType: OwnerPersonTypeEnum,
  ): readonly string[] {
    const base = [
      OWNER_CHANGE_DOCUMENT_CODES.CEDULA,
      OWNER_CHANGE_DOCUMENT_CODES.PLANILLA_AGUA,
      OWNER_CHANGE_DOCUMENT_CODES.ESCRITURA_PROPIEDAD,
      OWNER_CHANGE_DOCUMENT_CODES.PAGO_PREDIAL,
    ];

    if (personType === OwnerPersonTypeEnum.JURIDICA) {
      return [
        ...base,
        OWNER_CHANGE_DOCUMENT_CODES.FORMULARIO_CAMBIO_TITULAR_PJ,
        OWNER_CHANGE_DOCUMENT_CODES.NOMBRAMIENTO_REPRESENTANTE,
      ];
    }

    return [...base, OWNER_CHANGE_DOCUMENT_CODES.FORMULARIO_CAMBIO_TITULAR_PN];
  }

  /**
   * Filtra los códigos de requisitos aplicables según tipo de persona para la vista de requisitos.
   */
  public static appliesToPersonType(
    documentTypeCode: string,
    personType?: OwnerPersonTypeEnum,
  ): boolean {
    if (!personType) return true;
    if (personType === OwnerPersonTypeEnum.NATURAL) {
      return (
        documentTypeCode !==
          OWNER_CHANGE_DOCUMENT_CODES.FORMULARIO_CAMBIO_TITULAR_PJ &&
        documentTypeCode !==
          OWNER_CHANGE_DOCUMENT_CODES.NOMBRAMIENTO_REPRESENTANTE
      );
    }
    return (
      documentTypeCode !==
      OWNER_CHANGE_DOCUMENT_CODES.FORMULARIO_CAMBIO_TITULAR_PN
    );
  }

  /**
   * Determina si un requisito es obligatorio para el tipo de persona seleccionado.
   * En BD `ct-05`, `ct-06` y `ct-07` figuran con es_obligatorio=false porque dependen
   * de si es Persona Natural o Jurídica; una vez elegido personType son obligatorios.
   */
  public static isRequirementMandatoryForPersonType(
    documentTypeCode: string,
    personType: OwnerPersonTypeEnum | undefined,
    dbMandatoryFlag: boolean,
  ): boolean {
    if (!personType) return dbMandatoryFlag;
    return this.getRequiredDocumentCodes(personType).includes(documentTypeCode);
  }

  private static readonly REQUIRED_DOC_LABELS: Readonly<
    Record<string, string>
  > = {
    [OWNER_CHANGE_DOCUMENT_CODES.CEDULA]:
      'Copia de cédula y papeleta de votación',
    [OWNER_CHANGE_DOCUMENT_CODES.PLANILLA_AGUA]:
      'Última factura de consumo pagada',
    [OWNER_CHANGE_DOCUMENT_CODES.ESCRITURA_PROPIEDAD]:
      'Escrituras públicas inscritas en el Registro de la Propiedad',
    [OWNER_CHANGE_DOCUMENT_CODES.PAGO_PREDIAL]:
      'Pago del impuesto predial del año en curso',
    [OWNER_CHANGE_DOCUMENT_CODES.FORMULARIO_CAMBIO_TITULAR_PN]:
      'Formulario de solicitud de cambio de titular (Persona Natural)',
    [OWNER_CHANGE_DOCUMENT_CODES.FORMULARIO_CAMBIO_TITULAR_PJ]:
      'Formulario de solicitud de cambio de titular (Persona Jurídica)',
    [OWNER_CHANGE_DOCUMENT_CODES.NOMBRAMIENTO_REPRESENTANTE]:
      'Nombramiento de Representante Legal vigente',
  };

  /**
   * Valida que el expediente inicial contenga TODOS los documentos obligatorios
   * exigidos para el tipo de persona (5 para NATURAL, 6 para JURIDICA).
   */
  public static validateRequiredDocumentsForSubmission(
    personType: OwnerPersonTypeEnum,
    providedDocumentCodes: readonly string[],
  ): PolicyValidationResult {
    const normalizedProvided = new Set(
      providedDocumentCodes.map((c) => c.trim().toUpperCase()).filter(Boolean),
    );
    const requiredCodes = this.getRequiredDocumentCodes(personType);
    const missingCodes = requiredCodes.filter(
      (code) => !normalizedProvided.has(code),
    );

    if (missingCodes.length > 0) {
      const missingLabels = missingCodes.map(
        (code) => this.REQUIRED_DOC_LABELS[code] ?? code,
      );
      return {
        isValid: false,
        reason: `Faltan documentos obligatorios para ${personType}: ${missingLabels.join('; ')}.`,
      };
    }

    return { isValid: true };
  }

  public static isValidDocumentDecision(
    value: string,
  ): value is OwnerDocumentValidationDecisionEnum {
    return (
      value === OwnerDocumentValidationDecisionEnum.APROBADO ||
      value === OwnerDocumentValidationDecisionEnum.RECHAZADO ||
      value === OwnerDocumentValidationDecisionEnum.PENDIENTE
    );
  }

  public static validateRequestAcceptsDocumentValidation(
    currentStatus: string,
  ): PolicyValidationResult {
    if (currentStatus !== OwnerChangeStatusEnum.DOCS_SUBMITTED) {
      return {
        isValid: false,
        reason: `Solo se pueden validar documentos cuando la solicitud está en estado DOCS_SUBMITTED (estado actual: ${currentStatus}). Si está en DOCS_REJECTED, el cliente debe reenviar los documentos corregidos primero.`,
      };
    }
    return { isValid: true };
  }

  public static validateRequestAcceptsDocumentResubmission(
    currentStatus: string,
  ): PolicyValidationResult {
    if (currentStatus !== OwnerChangeStatusEnum.DOCS_REJECTED) {
      return {
        isValid: false,
        reason: `Solo se permite subsanar o reenviar documentos cuando la solicitud está en estado DOCS_REJECTED (estado actual: ${currentStatus}).`,
      };
    }
    return { isValid: true };
  }

  public static validateDocumentDecisions(
    decisions: readonly OwnerDocumentDecisionInput[],
  ): PolicyValidationResult {
    if (!Array.isArray(decisions) || decisions.length === 0) {
      return {
        isValid: false,
        reason: 'Debe enviar al menos una decisión de validación documental.',
      };
    }

    const seen = new Set<string>();
    for (const decision of decisions) {
      const normalizedId = decision.documentId?.trim();
      if (!normalizedId) {
        return {
          isValid: false,
          reason: 'Cada decisión debe especificar un documentId válido.',
        };
      }
      if (seen.has(normalizedId)) {
        return {
          isValid: false,
          reason: `El documento ${normalizedId} aparece duplicado en las decisiones de validación.`,
        };
      }
      seen.add(normalizedId);

      if (!this.isValidDocumentDecision(decision.validationStatus)) {
        return {
          isValid: false,
          reason: `Estado de validación inválido "${decision.validationStatus}" para documento ${normalizedId}. Valores permitidos: APROBADO, RECHAZADO, PENDIENTE.`,
        };
      }

      if (
        decision.validationStatus ===
          OwnerDocumentValidationDecisionEnum.RECHAZADO &&
        !decision.observation?.trim()
      ) {
        return {
          isValid: false,
          reason: `El documento ${normalizedId} fue marcado como RECHAZADO y requiere una observación obligatoria explicando el motivo.`,
        };
      }
    }

    return { isValid: true };
  }

  /**
   * Evalúa el estado resultante del expediente tras aplicar las decisiones:
   * - Si existe al menos un documento en RECHAZADO -> DOCS_REJECTED
   * - Si todos los documentos activos están en APROBADO -> DOCS_APPROVED
   * - Si aún quedan documentos en CARGADO/EN_VALIDACION -> null (mantiene estado actual sin aprobar prematuramente)
   */
  public static resolvePostValidationRequestStatus(
    finalDocumentStatuses: readonly string[],
  ): OwnerChangeStatusEnum | null {
    if (finalDocumentStatuses.length === 0) {
      return null;
    }
    if (
      finalDocumentStatuses.some(
        (st) => st === OwnerDocumentStorageStatusEnum.RECHAZADO,
      )
    ) {
      return OwnerChangeStatusEnum.DOCS_REJECTED;
    }
    if (
      finalDocumentStatuses.every(
        (st) => st === OwnerDocumentStorageStatusEnum.APROBADO,
      )
    ) {
      return OwnerChangeStatusEnum.DOCS_APPROVED;
    }
    return null;
  }
}
