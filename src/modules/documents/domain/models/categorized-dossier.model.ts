/**
 * Domain Models — Expediente Documental Categorizado (Clean Architecture)
 *
 * Pure immutable domain types representing every document generated or uploaded
 * across the 14-phase Acometida lifecycle, grouped by operational category with
 * normalized status and completion metrics. Zero framework deps; zero `any`.
 */

export type DocumentCategoryCode =
  | 'REQUISITOS_INICIALES'
  | 'PAGOS_INSPECCION'
  | 'INSPECCION_TECNICA'
  | 'CONTRATOS_SERVICIO'
  | 'INSTALACION_CAMPO';

export type UnifiedDocumentStatus =
  | 'APROBADO'
  | 'FIRMADO_COMPLETO'
  | 'FIRMADO_PARCIAL'
  | 'GENERADO'
  | 'EN_REVISION'
  | 'PENDIENTE'
  | 'OBSERVADO'
  | 'RECHAZADO'
  | 'FALTANTE';

export type DocumentSourceEntity =
  | 'DOCUMENTO_ADJUNTO'
  | 'FACTURA_INSPECCION'
  | 'INFORME_INSPECCION'
  | 'CONTRATO_SERVICIO'
  | 'INFORME_INSTALACION';

export interface DossierStatusSummary {
  readonly total: number;
  readonly available: number;
  readonly approved: number;
  readonly pending: number;
  readonly inReview: number;
  readonly observed: number;
  readonly rejected: number;
  readonly missing: number;
  readonly completionPercentage: number;
}

export interface DossierDocumentItem {
  readonly id: string;
  readonly category: DocumentCategoryCode;
  readonly documentCode: string;
  readonly title: string;
  readonly subtitle: string | null;
  readonly fileName: string | null;
  readonly fileUrl: string | null;
  readonly mimeType: string | null;
  readonly sizeInBytes: number | null;
  readonly phaseLabel: string;
  readonly rawStatus: string;
  readonly status: UnifiedDocumentStatus;
  readonly statusLabel: string;
  readonly observation: string | null;
  readonly uploadedAt: string | null;
  readonly validatedAt: string | null;
  readonly isRequired: boolean;
  readonly sourceEntity: DocumentSourceEntity;
  readonly sourceEntityId: string | null;
}

export interface DossierCategoryGroup {
  readonly code: DocumentCategoryCode;
  readonly title: string;
  readonly description: string;
  readonly phaseRange: string;
  readonly order: number;
  readonly counts: DossierStatusSummary;
  readonly documents: readonly DossierDocumentItem[];
}

export interface CategorizedDocumentDossier {
  readonly solicitudId: string;
  readonly numeroSolicitud: string;
  readonly estadoSolicitud: string;
  readonly tipoAcometida: string;
  readonly clienteId: string;
  readonly generatedAt: string;
  readonly summary: DossierStatusSummary;
  readonly categories: readonly DossierCategoryGroup[];
}

// ── Raw persistence snapshot types (fed from ISP read repository into pure domain assembler) ──

export interface RawSolicitudHeaderSnapshot {
  readonly solicitudId: string;
  readonly numeroSolicitud: string;
  readonly estadoSolicitud: string;
  readonly tipoAcometida: string;
  readonly clienteId: string;
}

export interface RawAttachedDocumentSnapshot {
  readonly documentId: string;
  readonly documentTypeId: number;
  readonly catalogTypeName: string | null;
  readonly originalName: string;
  readonly fileUrl: string;
  readonly mimeType: string | null;
  readonly sizeInBytes: number | null;
  readonly validationStatus: string;
  readonly additionalDescription: string | null;
  readonly observation: string | null;
  readonly validationDate: Date | string | null;
  readonly createdAt: Date | string | null;
  readonly updatedAt: Date | string | null;
}

export interface RawInspectionInvoiceSnapshot {
  readonly invoiceId: string;
  readonly invoiceNumber: string;
  readonly amount: number;
  readonly status: string;
  readonly paymentMethod: string | null;
  readonly paymentReference: string | null;
  readonly proofOfPaymentUrl: string | null;
  readonly paymentDate: Date | string | null;
  readonly createdAt: Date | string | null;
  readonly updatedAt: Date | string | null;
}

export interface RawInspectionReportSnapshot {
  readonly reportId: string;
  readonly serviceType: string | null;
  readonly result: string | null;
  readonly signedReportUrl: string | null;
  readonly approved: boolean | null;
  readonly rejectionReason: string | null;
  readonly approvalDate: Date | string | null;
  readonly createdAt: Date | string | null;
  readonly updatedAt: Date | string | null;
}

export interface RawContractSnapshot {
  readonly contractId: string;
  readonly contractNumber: string;
  readonly signatureStatus: string;
  readonly signedContractUrl: string | null;
  readonly waterGeneratedContractUrl: string | null;
  readonly sewerGeneratedContractUrl: string | null;
  readonly waterSignedContractUrl: string | null;
  readonly sewerSignedContractUrl: string | null;
  readonly signatureObservation: string | null;
  readonly clientSignedAt: Date | string | null;
  readonly epaaSignedAt: Date | string | null;
  readonly createdAt: Date | string | null;
  readonly updatedAt: Date | string | null;
}

export interface RawInstallationReportSnapshot {
  readonly reportId: string;
  readonly serviceType: string | null;
  readonly result: string | null;
  readonly meterNumber: string | null;
  readonly clientSignatureUrl: string | null;
  readonly observations: string | null;
  readonly createdAt: Date | string | null;
  readonly updatedAt: Date | string | null;
}

export interface SolicitudDossierRawSnapshot {
  readonly header: RawSolicitudHeaderSnapshot;
  readonly attachedDocuments: readonly RawAttachedDocumentSnapshot[];
  readonly invoice: RawInspectionInvoiceSnapshot | null;
  readonly inspectionReport: RawInspectionReportSnapshot | null;
  readonly contract: RawContractSnapshot | null;
  readonly installationReport: RawInstallationReportSnapshot | null;
}
