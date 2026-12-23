import type {
  CategorizedDocumentDossier,
  DocumentCategoryCode,
  DossierCategoryGroup,
  DossierDocumentItem,
  SolicitudDossierRawSnapshot,
  UnifiedDocumentStatus,
} from '../models/categorized-dossier.model';
import { DossierDocumentStatusPolicy } from './dossier-document-status.policy';

/**
 * Strategy Port (OCP + ISP) — IDossierCategoryBuilder
 *
 * Each document category in the BPMN lifecycle is assembled by its own focused
 * strategy class. Adding a new category (e.g. Catastro / Garantías) requires
 * adding one new strategy without touching existing builders.
 */
export interface IDossierCategoryBuilder {
  readonly code: DocumentCategoryCode;
  readonly title: string;
  readonly description: string;
  readonly phaseRange: string;
  readonly order: number;
  buildDocuments(
    snapshot: SolicitudDossierRawSnapshot,
  ): readonly DossierDocumentItem[];
}

const formatCurrency = (amount: number): string =>
  `$${Number.isFinite(amount) ? amount.toFixed(2) : '0.00'}`;

/** Category 1: Requisitos y Documentación Inicial (Fases 1–3) */
class InitialRequirementsCategoryBuilder implements IDossierCategoryBuilder {
  readonly code: DocumentCategoryCode = 'REQUISITOS_INICIALES';
  readonly title = 'Requisitos y Solicitud Inicial';
  readonly description =
    'Documentación habilitante del solicitante y formulario oficial EPAA-SERV con croquis.';
  readonly phaseRange = 'Fases 1–3';
  readonly order = 1;

  buildDocuments(
    snapshot: SolicitudDossierRawSnapshot,
  ): readonly DossierDocumentItem[] {
    return snapshot.attachedDocuments.map((doc): DossierDocumentItem => {
      const status =
        DossierDocumentStatusPolicy.normalizeAttachmentValidationStatus(
          doc.validationStatus,
        );
      const displayTitle =
        doc.additionalDescription?.trim() ||
        doc.catalogTypeName?.trim() ||
        doc.originalName ||
        `Documento Tipo #${doc.documentTypeId}`;

      return {
        id: `doc-${doc.documentId}`,
        category: this.code,
        documentCode: `REQ-${doc.documentTypeId}`,
        title: displayTitle,
        subtitle:
          doc.catalogTypeName && doc.catalogTypeName !== displayTitle
            ? doc.catalogTypeName
            : doc.originalName,
        fileName: doc.originalName || null,
        fileUrl: doc.fileUrl?.trim() || null,
        mimeType: doc.mimeType ?? null,
        sizeInBytes: doc.sizeInBytes ?? null,
        phaseLabel: 'Fases 1–3',
        rawStatus: doc.validationStatus || 'PENDIENTE',
        status,
        statusLabel: DossierDocumentStatusPolicy.getLabel(status),
        observation: doc.observation?.trim() || null,
        uploadedAt: DossierDocumentStatusPolicy.toIsoString(doc.createdAt),
        validatedAt: DossierDocumentStatusPolicy.toIsoString(
          doc.validationDate,
        ),
        isRequired: true,
        sourceEntity: 'DOCUMENTO_ADJUNTO',
        sourceEntityId: doc.documentId,
      };
    });
  }
}

/** Category 2: Facturación y Comprobante de Pago de Inspección (Fases 4–5) */
class InspectionPaymentCategoryBuilder implements IDossierCategoryBuilder {
  readonly code: DocumentCategoryCode = 'PAGOS_INSPECCION';
  readonly title = 'Pago de Inspección Técnica';
  readonly description =
    'Comprobante de pago por tasa de inspección técnica emitido y validado por Recaudación.';
  readonly phaseRange = 'Fases 4–5';
  readonly order = 2;

  buildDocuments(
    snapshot: SolicitudDossierRawSnapshot,
  ): readonly DossierDocumentItem[] {
    const invoice = snapshot.invoice;
    if (!invoice) return [];

    const proofUrl = invoice.proofOfPaymentUrl?.trim() || null;
    const status = DossierDocumentStatusPolicy.normalizeInvoicePaymentStatus(
      invoice.status,
      Boolean(proofUrl),
    );
    const subtitleParts = [
      `Factura ${invoice.invoiceNumber}`,
      formatCurrency(invoice.amount),
      invoice.paymentMethod ? `Método: ${invoice.paymentMethod}` : null,
      invoice.paymentReference ? `Ref: ${invoice.paymentReference}` : null,
    ].filter((part): part is string => Boolean(part));

    return [
      {
        id: `payment-${invoice.invoiceId}`,
        category: this.code,
        documentCode: 'COMPROBANTE_PAGO_INSPECCION',
        title: 'Comprobante de Pago de Inspección',
        subtitle: subtitleParts.join(' · '),
        fileName: proofUrl
          ? `comprobante-${invoice.invoiceNumber}.pdf`
          : null,
        fileUrl: proofUrl,
        mimeType: proofUrl ? 'application/pdf' : null,
        sizeInBytes: null,
        phaseLabel: 'Fases 4–5',
        rawStatus: invoice.status,
        status,
        statusLabel: DossierDocumentStatusPolicy.getLabel(status),
        observation: !proofUrl
          ? 'Factura emitida pendiente de carga de comprobante de pago.'
          : null,
        uploadedAt: DossierDocumentStatusPolicy.toIsoString(
          invoice.paymentDate ?? invoice.updatedAt ?? invoice.createdAt,
        ),
        validatedAt:
          status === 'APROBADO'
            ? DossierDocumentStatusPolicy.toIsoString(
                invoice.paymentDate ?? invoice.updatedAt,
              )
            : null,
        isRequired: true,
        sourceEntity: 'FACTURA_INSPECCION',
        sourceEntityId: invoice.invoiceId,
      },
    ];
  }
}

/** Category 3: Inspección Técnica y Hoja EPAA-SERV Firmada (Fases 6–9) */
class TechnicalInspectionCategoryBuilder implements IDossierCategoryBuilder {
  readonly code: DocumentCategoryCode = 'INSPECCION_TECNICA';
  readonly title = 'Inspección Técnica y Dictamen';
  readonly description =
    'Hoja Oficial EPAA-SERV con las 4 firmas departamentales requerida antes del dictamen.';
  readonly phaseRange = 'Fases 6–9';
  readonly order = 3;

  buildDocuments(
    snapshot: SolicitudDossierRawSnapshot,
  ): readonly DossierDocumentItem[] {
    const report = snapshot.inspectionReport;
    if (!report) return [];

    const signedUrl = report.signedReportUrl?.trim() || null;
    let status: UnifiedDocumentStatus;
    let rawStatus: string;

    if (!signedUrl) {
      status = 'FALTANTE';
      rawStatus = 'SIN_PDF_FIRMADO';
    } else if (report.approved === true) {
      status = 'APROBADO';
      rawStatus = 'INFORME_APROBADO';
    } else if (report.approved === false) {
      status = 'RECHAZADO';
      rawStatus = 'INFORME_RECHAZADO';
    } else {
      status = 'EN_REVISION';
      rawStatus = 'INFORME_EN_REVISION';
    }

    const subtitleParts = [
      report.serviceType ? `Servicio: ${report.serviceType}` : null,
      report.result ? `Resultado campo: ${report.result}` : null,
    ].filter((part): part is string => Boolean(part));

    return [
      {
        id: `inspection-signed-${report.reportId}`,
        category: this.code,
        documentCode: 'INFORME_INSPECCION_FIRMADO',
        title: 'Hoja Oficial EPAA-SERV / Informe Técnico Firmado (4 Firmas)',
        subtitle:
          subtitleParts.length > 0
            ? subtitleParts.join(' · ')
            : 'Documento habilitante para dictamen técnico',
        fileName: signedUrl
          ? `informe-inspeccion-firmado-${snapshot.header.numeroSolicitud}.pdf`
          : null,
        fileUrl: signedUrl,
        mimeType: signedUrl ? 'application/pdf' : null,
        sizeInBytes: null,
        phaseLabel: 'Fase 9',
        rawStatus,
        status,
        statusLabel: DossierDocumentStatusPolicy.getLabel(status),
        observation:
          report.rejectionReason?.trim() ||
          (!signedUrl
            ? 'Pendiente cargar el PDF firmado con las 4 firmas departamentales para habilitar el dictamen.'
            : null),
        uploadedAt: DossierDocumentStatusPolicy.toIsoString(
          report.updatedAt ?? report.createdAt,
        ),
        validatedAt: DossierDocumentStatusPolicy.toIsoString(
          report.approvalDate,
        ),
        isRequired: true,
        sourceEntity: 'INFORME_INSPECCION',
        sourceEntityId: report.reportId,
      },
    ];
  }
}

/** Category 4: Contratos Oficiales Generados y Firmados (Fases 10–11) */
class ServiceContractsCategoryBuilder implements IDossierCategoryBuilder {
  readonly code: DocumentCategoryCode = 'CONTRATOS_SERVICIO';
  readonly title = 'Contratos de Servicio (EPAA-AA-FCO-07 / FCO-08)';
  readonly description =
    'Contratos oficiales generados con numeración automática y versiones suscritas por cliente y EPAA-AA.';
  readonly phaseRange = 'Fases 10–11';
  readonly order = 4;

  buildDocuments(
    snapshot: SolicitudDossierRawSnapshot,
  ): readonly DossierDocumentItem[] {
    const contract = snapshot.contract;
    if (!contract) return [];

    const items: DossierDocumentItem[] = [];
    const safeContractNum = contract.contractNumber.replace(
      /[^a-zA-Z0-9_-]/g,
      '',
    );
    const observation = contract.signatureObservation?.trim() || null;

    const waterGen = contract.waterGeneratedContractUrl?.trim() || null;
    const sewerGen = contract.sewerGeneratedContractUrl?.trim() || null;
    const waterSigned = contract.waterSignedContractUrl?.trim() || null;
    const sewerSigned = contract.sewerSignedContractUrl?.trim() || null;
    const legacySigned = contract.signedContractUrl?.trim() || null;

    // 1. Contratos generados (Fase 10)
    if (waterGen) {
      items.push({
        id: `contract-water-gen-${contract.contractId}`,
        category: this.code,
        documentCode: 'EPAA-AA-FCO-07-GEN',
        title: 'Contrato de Agua Potable — Generado (EPAA-AA-FCO-07)',
        subtitle: `Contrato N° ${contract.contractNumber} · Documento oficial listo para firmas`,
        fileName: `contrato-agua-potable-${safeContractNum}.pdf`,
        fileUrl: waterGen,
        mimeType: 'application/pdf',
        sizeInBytes: null,
        phaseLabel: 'Fase 10',
        rawStatus: 'GENERADO',
        status: 'GENERADO',
        statusLabel: DossierDocumentStatusPolicy.getLabel('GENERADO'),
        observation: null,
        uploadedAt: DossierDocumentStatusPolicy.toIsoString(contract.createdAt),
        validatedAt: null,
        isRequired: false,
        sourceEntity: 'CONTRATO_SERVICIO',
        sourceEntityId: contract.contractId,
      });
    }

    if (sewerGen) {
      items.push({
        id: `contract-sewer-gen-${contract.contractId}`,
        category: this.code,
        documentCode: 'EPAA-AA-FCO-08-GEN',
        title: 'Contrato de Canalización — Generado (EPAA-AA-FCO-08)',
        subtitle: `Contrato N° ${contract.contractNumber} · Documento oficial listo para firmas`,
        fileName: `contrato-canalizacion-${safeContractNum}.pdf`,
        fileUrl: sewerGen,
        mimeType: 'application/pdf',
        sizeInBytes: null,
        phaseLabel: 'Fase 10',
        rawStatus: 'GENERADO',
        status: 'GENERADO',
        statusLabel: DossierDocumentStatusPolicy.getLabel('GENERADO'),
        observation: null,
        uploadedAt: DossierDocumentStatusPolicy.toIsoString(contract.createdAt),
        validatedAt: null,
        isRequired: false,
        sourceEntity: 'CONTRATO_SERVICIO',
        sourceEntityId: contract.contractId,
      });
    }

    // 2. Contratos firmados (Fase 11)
    const shouldTrackWaterSigned = Boolean(waterGen || waterSigned);
    const shouldTrackSewerSigned = Boolean(sewerGen || sewerSigned);

    if (shouldTrackWaterSigned) {
      const status = DossierDocumentStatusPolicy.normalizeSignedContractStatus(
        contract.signatureStatus,
        Boolean(waterSigned),
        Boolean(observation),
      );
      items.push({
        id: `contract-water-signed-${contract.contractId}`,
        category: this.code,
        documentCode: 'EPAA-AA-FCO-07-FIRMADO',
        title: 'Contrato de Agua Potable — Firmado (EPAA-AA-FCO-07)',
        subtitle: `Contrato N° ${contract.contractNumber} · Estado firma: ${contract.signatureStatus}`,
        fileName: waterSigned
          ? `contrato-agua-potable-firmado-${safeContractNum}.pdf`
          : null,
        fileUrl: waterSigned,
        mimeType: waterSigned ? 'application/pdf' : null,
        sizeInBytes: null,
        phaseLabel: 'Fase 11',
        rawStatus: contract.signatureStatus,
        status,
        statusLabel: DossierDocumentStatusPolicy.getLabel(status),
        observation,
        uploadedAt: DossierDocumentStatusPolicy.toIsoString(
          contract.clientSignedAt ?? contract.updatedAt,
        ),
        validatedAt: DossierDocumentStatusPolicy.toIsoString(
          contract.epaaSignedAt,
        ),
        isRequired: true,
        sourceEntity: 'CONTRATO_SERVICIO',
        sourceEntityId: contract.contractId,
      });
    }

    if (shouldTrackSewerSigned) {
      const status = DossierDocumentStatusPolicy.normalizeSignedContractStatus(
        contract.signatureStatus,
        Boolean(sewerSigned),
        Boolean(observation),
      );
      items.push({
        id: `contract-sewer-signed-${contract.contractId}`,
        category: this.code,
        documentCode: 'EPAA-AA-FCO-08-FIRMADO',
        title: 'Contrato de Canalización — Firmado (EPAA-AA-FCO-08)',
        subtitle: `Contrato N° ${contract.contractNumber} · Estado firma: ${contract.signatureStatus}`,
        fileName: sewerSigned
          ? `contrato-canalizacion-firmado-${safeContractNum}.pdf`
          : null,
        fileUrl: sewerSigned,
        mimeType: sewerSigned ? 'application/pdf' : null,
        sizeInBytes: null,
        phaseLabel: 'Fase 11',
        rawStatus: contract.signatureStatus,
        status,
        statusLabel: DossierDocumentStatusPolicy.getLabel(status),
        observation,
        uploadedAt: DossierDocumentStatusPolicy.toIsoString(
          contract.clientSignedAt ?? contract.updatedAt,
        ),
        validatedAt: DossierDocumentStatusPolicy.toIsoString(
          contract.epaaSignedAt,
        ),
        isRequired: true,
        sourceEntity: 'CONTRATO_SERVICIO',
        sourceEntityId: contract.contractId,
      });
    }

    // Fallback retrocompatible si el contrato solo tiene url_contrato_firmado legacy
    if (!shouldTrackWaterSigned && !shouldTrackSewerSigned) {
      const status = DossierDocumentStatusPolicy.normalizeSignedContractStatus(
        contract.signatureStatus,
        Boolean(legacySigned),
        Boolean(observation),
      );
      items.push({
        id: `contract-legacy-signed-${contract.contractId}`,
        category: this.code,
        documentCode: 'CONTRATO_SERVICIO',
        title: 'Contrato de Servicio — Firmado',
        subtitle: `Contrato N° ${contract.contractNumber} · Estado firma: ${contract.signatureStatus}`,
        fileName: legacySigned
          ? `contrato-firmado-${safeContractNum}.pdf`
          : null,
        fileUrl: legacySigned,
        mimeType: legacySigned ? 'application/pdf' : null,
        sizeInBytes: null,
        phaseLabel: 'Fase 11',
        rawStatus: contract.signatureStatus,
        status,
        statusLabel: DossierDocumentStatusPolicy.getLabel(status),
        observation,
        uploadedAt: DossierDocumentStatusPolicy.toIsoString(
          contract.clientSignedAt ?? contract.updatedAt,
        ),
        validatedAt: DossierDocumentStatusPolicy.toIsoString(
          contract.epaaSignedAt,
        ),
        isRequired: true,
        sourceEntity: 'CONTRATO_SERVICIO',
        sourceEntityId: contract.contractId,
      });
    }

    return items;
  }
}

/** Category 5: Instalación Física y Conformidad del Cliente (Fases 12–13) */
class FieldInstallationCategoryBuilder implements IDossierCategoryBuilder {
  readonly code: DocumentCategoryCode = 'INSTALACION_CAMPO';
  readonly title = 'Instalación en Campo y Conformidad';
  readonly description =
    'Firma de conformidad del usuario y respaldo del informe de instalación física.';
  readonly phaseRange = 'Fases 12–13';
  readonly order = 5;

  buildDocuments(
    snapshot: SolicitudDossierRawSnapshot,
  ): readonly DossierDocumentItem[] {
    const report = snapshot.installationReport;
    if (!report) return [];

    const signatureUrl = report.clientSignatureUrl?.trim() || null;
    const normalizedResult = (report.result ?? '').trim().toUpperCase();
    let status: UnifiedDocumentStatus;

    if (normalizedResult.includes('FALLID')) {
      status = 'RECHAZADO';
    } else if (signatureUrl) {
      status = 'APROBADO';
    } else {
      status = 'FALTANTE';
    }

    const subtitleParts = [
      report.serviceType ? `Servicio: ${report.serviceType}` : null,
      report.meterNumber ? `Medidor: ${report.meterNumber}` : null,
      report.result ? `Resultado: ${report.result}` : null,
    ].filter((part): part is string => Boolean(part));

    return [
      {
        id: `installation-signature-${report.reportId}`,
        category: this.code,
        documentCode: 'FIRMA_CONFORMIDAD_INSTALACION',
        title: 'Firma de Conformidad de Instalación en Campo',
        subtitle:
          subtitleParts.length > 0
            ? subtitleParts.join(' · ')
            : 'Respaldo de ejecución de instalación física',
        fileName: signatureUrl
          ? `conformidad-instalacion-${snapshot.header.numeroSolicitud}.png`
          : null,
        fileUrl: signatureUrl,
        mimeType: signatureUrl ? 'image/png' : null,
        sizeInBytes: null,
        phaseLabel: 'Fase 13',
        rawStatus: report.result || 'PENDIENTE',
        status,
        statusLabel: DossierDocumentStatusPolicy.getLabel(status),
        observation: report.observations?.trim() || null,
        uploadedAt: DossierDocumentStatusPolicy.toIsoString(
          report.updatedAt ?? report.createdAt,
        ),
        validatedAt:
          status === 'APROBADO'
            ? DossierDocumentStatusPolicy.toIsoString(report.updatedAt)
            : null,
        isRequired: false,
        sourceEntity: 'INFORME_INSTALACION',
        sourceEntityId: report.reportId,
      },
    ];
  }
}

/**
 * Pure Domain Assembler (SRP + OCP)
 *
 * Orchestrates registered `IDossierCategoryBuilder` strategies to transform
 * a raw persistence snapshot into a strongly-typed `CategorizedDocumentDossier`.
 */
export class CategorizedDocumentDossierAssembler {
  private static readonly DEFAULT_BUILDERS: readonly IDossierCategoryBuilder[] =
    Object.freeze([
      new InitialRequirementsCategoryBuilder(),
      new InspectionPaymentCategoryBuilder(),
      new TechnicalInspectionCategoryBuilder(),
      new ServiceContractsCategoryBuilder(),
      new FieldInstallationCategoryBuilder(),
    ]);

  static assemble(
    snapshot: SolicitudDossierRawSnapshot,
    builders: readonly IDossierCategoryBuilder[] = CategorizedDocumentDossierAssembler.DEFAULT_BUILDERS,
    now: Date = new Date(),
  ): CategorizedDocumentDossier {
    const orderedBuilders = [...builders].sort((a, b) => a.order - b.order);

    const categories: DossierCategoryGroup[] = orderedBuilders.map(
      (builder) => {
        const documents = builder.buildDocuments(snapshot);
        return {
          code: builder.code,
          title: builder.title,
          description: builder.description,
          phaseRange: builder.phaseRange,
          order: builder.order,
          counts: DossierDocumentStatusPolicy.computeSummary(documents),
          documents,
        };
      },
    );

    const allDocuments = categories.flatMap((category) => category.documents);

    return {
      solicitudId: snapshot.header.solicitudId,
      numeroSolicitud: snapshot.header.numeroSolicitud,
      estadoSolicitud: snapshot.header.estadoSolicitud,
      tipoAcometida: snapshot.header.tipoAcometida,
      clienteId: snapshot.header.clienteId,
      generatedAt: now.toISOString(),
      summary: DossierDocumentStatusPolicy.computeSummary(allDocuments),
      categories,
    };
  }
}
