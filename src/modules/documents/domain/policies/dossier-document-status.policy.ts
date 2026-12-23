import type {
  DossierDocumentItem,
  DossierStatusSummary,
  UnifiedDocumentStatus,
} from '../models/categorized-dossier.model';

/**
 * DOMAIN POLICY (SRP + OCP) — DossierDocumentStatusPolicy
 *
 * Pure status normalization, human-readable Spanish labels, ISO date
 * formatting, and summary metric calculations for the categorized dossier.
 * Zero framework deps; zero `any`.
 */

const STATUS_LABELS: Readonly<Record<UnifiedDocumentStatus, string>> =
  Object.freeze({
    APROBADO: 'Aprobado',
    FIRMADO_COMPLETO: 'Firmado Completo (Cliente + EPAA)',
    FIRMADO_PARCIAL: 'Firmado Parcial (Pendiente Contrafirma)',
    GENERADO: 'Generado (Listo para Firma)',
    EN_REVISION: 'En Revisión',
    PENDIENTE: 'Pendiente',
    OBSERVADO: 'Observado (Requiere Corrección)',
    RECHAZADO: 'Rechazado',
    FALTANTE: 'Pendiente de Carga',
  });

export class DossierDocumentStatusPolicy {
  static getLabel(status: UnifiedDocumentStatus): string {
    return STATUS_LABELS[status];
  }

  static toIsoString(value: Date | string | null | undefined): string | null {
    if (!value) return null;
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value.toISOString();
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
  }

  static normalizeAttachmentValidationStatus(
    rawStatus: string | null | undefined,
  ): UnifiedDocumentStatus {
    switch ((rawStatus ?? '').trim().toUpperCase()) {
      case 'APROBADO':
      case 'VALIDO':
        return 'APROBADO';
      case 'RECHAZADO':
      case 'INVALIDO':
        return 'RECHAZADO';
      case 'CORREGIDO':
        return 'EN_REVISION';
      default:
        return 'PENDIENTE';
    }
  }

  static normalizeInvoicePaymentStatus(
    rawStatus: string | null | undefined,
    hasProofUrl: boolean,
  ): UnifiedDocumentStatus {
    const normalized = (rawStatus ?? '').trim().toUpperCase();
    if (normalized === 'PAGADO' || normalized === 'CONFIRMADO') {
      return 'APROBADO';
    }
    if (normalized === 'RECHAZADO') {
      return 'RECHAZADO';
    }
    if (hasProofUrl) {
      return 'EN_REVISION';
    }
    return 'FALTANTE';
  }

  static normalizeSignedContractStatus(
    rawStatus: string | null | undefined,
    hasSignedUrl: boolean,
    hasObservation: boolean,
  ): UnifiedDocumentStatus {
    if (hasObservation) {
      return 'OBSERVADO';
    }
    const normalized = (rawStatus ?? '').trim().toUpperCase();
    if (normalized === 'COMPLETO') {
      return hasSignedUrl ? 'FIRMADO_COMPLETO' : 'FALTANTE';
    }
    if (
      normalized === 'FIRMADO_USUARIO' ||
      normalized === 'FIRMADO_CLIENTE' ||
      normalized === 'FIRMADO_EPAA'
    ) {
      return hasSignedUrl ? 'FIRMADO_PARCIAL' : 'FALTANTE';
    }
    return hasSignedUrl ? 'EN_REVISION' : 'FALTANTE';
  }

  static computeSummary(
    documents: readonly DossierDocumentItem[],
  ): DossierStatusSummary {
    let available = 0;
    let approved = 0;
    let pending = 0;
    let inReview = 0;
    let observed = 0;
    let rejected = 0;
    let missing = 0;

    for (const doc of documents) {
      if (doc.fileUrl?.trim()) {
        available += 1;
      }

      switch (doc.status) {
        case 'APROBADO':
        case 'FIRMADO_COMPLETO':
        case 'GENERADO':
          approved += 1;
          break;
        case 'EN_REVISION':
        case 'FIRMADO_PARCIAL':
          inReview += 1;
          break;
        case 'OBSERVADO':
          observed += 1;
          break;
        case 'RECHAZADO':
          rejected += 1;
          break;
        case 'FALTANTE':
          missing += 1;
          break;
        case 'PENDIENTE':
        default:
          pending += 1;
          break;
      }
    }

    const total = documents.length;
    const completionPercentage =
      total === 0 ? 0 : Math.round((approved / total) * 100);

    return {
      total,
      available,
      approved,
      pending,
      inReview,
      observed,
      rejected,
      missing,
      completionPercentage,
    };
  }
}
