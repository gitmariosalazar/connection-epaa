import {
  BENEFIT_ALL_REQUEST_TYPE_IDS,
  BENEFIT_DOCUMENT_CODES,
  BENEFIT_REQUEST_TYPE_IDS,
} from '../constants/benefit-process.constants';
import {
  BenefitDocumentStorageStatusEnum,
  BenefitDocumentValidationDecisionEnum,
  BenefitPersonTypeEnum,
  BenefitStatusEnum,
  BenefitTypeEnum,
} from '../enums/benefit-process.enums';

export interface BenefitPolicyValidationResult {
  isValid: boolean;
  reason?: string;
}

export interface BenefitDocumentDecisionInput {
  documentId: string;
  validationStatus: string;
  observation?: string | null;
}

/**
 * BenefitDomainPolicy — Reglas puras de dominio (sin dependencias de infraestructura).
 * Cubre los Trámites 5 (BENEFICIO_TERCERA_EDAD) y 6 (BENEFICIO_DISCAPACIDAD).
 */
export class BenefitDomainPolicy {
  private static readonly ALLOWED_TRANSITIONS: Record<
    BenefitStatusEnum,
    readonly BenefitStatusEnum[]
  > = {
    [BenefitStatusEnum.DRAFT]: [
      BenefitStatusEnum.DOCS_SUBMITTED,
      BenefitStatusEnum.ANULADA,
    ],
    [BenefitStatusEnum.DOCS_SUBMITTED]: [
      BenefitStatusEnum.DOCS_APPROVED,
      BenefitStatusEnum.DOCS_REJECTED,
      BenefitStatusEnum.ANULADA,
    ],
    [BenefitStatusEnum.DOCS_REJECTED]: [
      BenefitStatusEnum.DOCS_SUBMITTED,
      BenefitStatusEnum.ANULADA,
    ],
    [BenefitStatusEnum.DOCS_APPROVED]: [
      BenefitStatusEnum.SUMINISTRO_ACTIVO,
      BenefitStatusEnum.ANULADA,
    ],
    [BenefitStatusEnum.SUMINISTRO_ACTIVO]: [],
    [BenefitStatusEnum.ANULADA]: [],
  };

  public static isValidBenefitType(value: string): value is BenefitTypeEnum {
    return (
      value === BenefitTypeEnum.TERCERA_EDAD ||
      value === BenefitTypeEnum.DISCAPACIDAD
    );
  }

  public static isValidPersonType(
    value: string,
  ): value is BenefitPersonTypeEnum {
    return (
      value === BenefitPersonTypeEnum.NATURAL ||
      value === BenefitPersonTypeEnum.JURIDICA
    );
  }

  public static isValidStatus(value: string): value is BenefitStatusEnum {
    return Object.values(BenefitStatusEnum).includes(
      value as BenefitStatusEnum,
    );
  }

  public static isBenefitRequestTypeId(requestTypeId: number): boolean {
    return (BENEFIT_ALL_REQUEST_TYPE_IDS as readonly number[]).includes(
      requestTypeId,
    );
  }

  public static resolveRequestTypeId(
    benefitType: BenefitTypeEnum | 'TERCERA_EDAD' | 'DISCAPACIDAD',
  ): number {
    return benefitType === BenefitTypeEnum.DISCAPACIDAD
      ? BENEFIT_REQUEST_TYPE_IDS.DISCAPACIDAD
      : BENEFIT_REQUEST_TYPE_IDS.TERCERA_EDAD;
  }

  public static resolveBenefitTypeFromRequestTypeId(
    requestTypeId: number,
  ): 'TERCERA_EDAD' | 'DISCAPACIDAD' {
    return requestTypeId === BENEFIT_REQUEST_TYPE_IDS.DISCAPACIDAD
      ? 'DISCAPACIDAD'
      : 'TERCERA_EDAD';
  }

  public static validateRequesterOwnsConnection(
    connectionClientId: string,
    beneficiaryClientId: string,
    requesterClientId?: string | null,
  ): BenefitPolicyValidationResult {
    const normalizedRequester = requesterClientId?.trim();
    if (!normalizedRequester) {
      return { isValid: true };
    }
    const matchesOwner = connectionClientId.trim() === normalizedRequester;
    const matchesBeneficiary =
      beneficiaryClientId.trim() === normalizedRequester;
    if (!matchesOwner && !matchesBeneficiary) {
      return {
        isValid: false,
        reason:
          'Solo el titular o beneficiario asociado a la acometida puede solicitar el descuento social desde el portal de clientes.',
      };
    }
    return { isValid: true };
  }

  public static validateRequesterParticipatesInRequest(
    requestClientId: string,
    requesterClientId?: string | null,
  ): BenefitPolicyValidationResult {
    const normalizedRequester = requesterClientId?.trim();
    if (!normalizedRequester) {
      return { isValid: true };
    }
    if (requestClientId.trim() !== normalizedRequester) {
      return {
        isValid: false,
        reason:
          'No tiene permisos para operar sobre una solicitud de beneficio que no le pertenece.',
      };
    }
    return { isValid: true };
  }

  public static validateDisabilityMetadata(
    benefitType: BenefitTypeEnum | 'TERCERA_EDAD' | 'DISCAPACIDAD',
    conadisCard?: string | null,
    disabilityPercentage?: number | null,
    expirationDate?: string | null,
  ): BenefitPolicyValidationResult {
    if (benefitType !== BenefitTypeEnum.DISCAPACIDAD) {
      return { isValid: true };
    }

    if (!conadisCard || conadisCard.trim().length < 3) {
      return {
        isValid: false,
        reason:
          'Para el Beneficio por Discapacidad debe indicar el número de Carnet CONADIS o certificado del MSP.',
      };
    }

    if (
      disabilityPercentage === undefined ||
      disabilityPercentage === null ||
      !Number.isFinite(disabilityPercentage) ||
      disabilityPercentage < 1 ||
      disabilityPercentage > 100
    ) {
      return {
        isValid: false,
        reason:
          'El porcentaje de discapacidad debe ser un valor numérico válido entre 1% y 100%.',
      };
    }

    if (expirationDate && expirationDate.trim()) {
      const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!isoDateRegex.test(expirationDate.trim())) {
        return {
          isValid: false,
          reason:
            'La fecha de vencimiento del carnet debe tener formato YYYY-MM-DD.',
        };
      }
    }

    return { isValid: true };
  }

  public static getRequiredDocumentCodes(
    benefitType: BenefitTypeEnum | 'TERCERA_EDAD' | 'DISCAPACIDAD',
  ): readonly string[] {
    if (benefitType === BenefitTypeEnum.DISCAPACIDAD) {
      return [
        BENEFIT_DOCUMENT_CODES.CEDULA,
        BENEFIT_DOCUMENT_CODES.CARNET_DISCAPACIDAD,
        BENEFIT_DOCUMENT_CODES.PLANILLA_AGUA,
        BENEFIT_DOCUMENT_CODES.FORMULARIO_BENEFICIO_DISCAPACIDAD,
      ];
    }
    return [
      BENEFIT_DOCUMENT_CODES.CEDULA,
      BENEFIT_DOCUMENT_CODES.PLANILLA_AGUA,
      BENEFIT_DOCUMENT_CODES.FORMULARIO_BENEFICIO_TERCERA_EDAD,
    ];
  }

  public static validateRequiredDocumentsForSubmission(
    benefitType: BenefitTypeEnum | 'TERCERA_EDAD' | 'DISCAPACIDAD',
    uploadedDocumentCodes: string[],
  ): BenefitPolicyValidationResult {
    const normalizedUploaded = new Set(
      uploadedDocumentCodes
        .map((code) => code?.trim().toUpperCase())
        .filter(Boolean),
    );

    const required = this.getRequiredDocumentCodes(benefitType);
    const missing = required.filter((code) => !normalizedUploaded.has(code));

    if (missing.length > 0) {
      const labels: Record<string, string> = {
        [BENEFIT_DOCUMENT_CODES.CEDULA]: 'Copia de cédula de identidad vigente',
        [BENEFIT_DOCUMENT_CODES.PLANILLA_AGUA]:
          'Última factura de consumo de agua cancelada',
        [BENEFIT_DOCUMENT_CODES.CARNET_DISCAPACIDAD]:
          'Carnet de CONADIS o certificado del Ministerio de Salud',
        [BENEFIT_DOCUMENT_CODES.FORMULARIO_BENEFICIO_TERCERA_EDAD]:
          'Formulario de solicitud de descuento por tercera edad ($1.00)',
        [BENEFIT_DOCUMENT_CODES.FORMULARIO_BENEFICIO_DISCAPACIDAD]:
          'Formulario de solicitud de descuento por discapacidad ($1.00)',
      };
      const missingReadable = missing.map((code) => labels[code] ?? code);
      return {
        isValid: false,
        reason: `Faltan documentos obligatorios para solicitar el beneficio: ${missingReadable.join(', ')}.`,
      };
    }

    return { isValid: true };
  }

  public static validateStatusTransition(
    currentStatus: string,
    targetStatus: string,
  ): BenefitPolicyValidationResult {
    if (!this.isValidStatus(currentStatus)) {
      return {
        isValid: false,
        reason: `Estado actual desconocido para trámite de beneficio: ${currentStatus}`,
      };
    }
    if (!this.isValidStatus(targetStatus)) {
      return {
        isValid: false,
        reason: `Estado destino inválido para trámite de beneficio: ${targetStatus}`,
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
        reason: `Transición inválida para trámite de Beneficio Social: ${currentStatus} -> ${targetStatus}. Permitidas: ${allowed.join(', ') || 'ninguna (estado terminal)'}.`,
      };
    }
    return { isValid: true };
  }

  public static validateRequestAcceptsDocumentValidation(
    currentStatus: string,
  ): BenefitPolicyValidationResult {
    if (currentStatus !== BenefitStatusEnum.DOCS_SUBMITTED) {
      return {
        isValid: false,
        reason: `Solo se pueden validar documentos cuando la solicitud está en DOCS_SUBMITTED (estado actual: ${currentStatus}).`,
      };
    }
    return { isValid: true };
  }

  public static validateRequestAcceptsDocumentResubmission(
    currentStatus: string,
  ): BenefitPolicyValidationResult {
    if (currentStatus !== BenefitStatusEnum.DOCS_REJECTED) {
      return {
        isValid: false,
        reason: `Solo se permite subsanar documentos cuando la solicitud está en DOCS_REJECTED (estado actual: ${currentStatus}).`,
      };
    }
    return { isValid: true };
  }

  public static validateDocumentDecisions(
    decisions: BenefitDocumentDecisionInput[],
    requestDocumentIds: readonly string[],
  ): BenefitPolicyValidationResult {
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
        status !== BenefitDocumentValidationDecisionEnum.APROBADO &&
        status !== BenefitDocumentValidationDecisionEnum.RECHAZADO
      ) {
        return {
          isValid: false,
          reason: `Decisión de validación inválida para documento ${docId}: "${item.validationStatus}". Permitidos: APROBADO, RECHAZADO.`,
        };
      }
      if (
        status === BenefitDocumentValidationDecisionEnum.RECHAZADO &&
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
  ): BenefitStatusEnum | null {
    if (resultingStatuses.length === 0) return null;
    const normalized = resultingStatuses.map((s) => s.toUpperCase());
    if (normalized.includes(BenefitDocumentStorageStatusEnum.RECHAZADO)) {
      return BenefitStatusEnum.DOCS_REJECTED;
    }
    if (
      normalized.every((s) => s === BenefitDocumentStorageStatusEnum.APROBADO)
    ) {
      return BenefitStatusEnum.DOCS_APPROVED;
    }
    return null;
  }
}
