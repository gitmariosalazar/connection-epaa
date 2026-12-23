import { Injectable } from '@nestjs/common';
import { DatabaseAbstract } from '../../../../../../shared/connections/database/abstract/abstract.database';
import type { ISolicitudDossierReadRepository } from '../../../../domain/contracts/dossier-read.interface.repository';
import type {
  RawAttachedDocumentSnapshot,
  RawContractSnapshot,
  RawInspectionInvoiceSnapshot,
  RawInspectionReportSnapshot,
  RawInstallationReportSnapshot,
  SolicitudDossierRawSnapshot,
} from '../../../../domain/models/categorized-dossier.model';

interface SqlSolicitudHeaderRow {
  readonly id_solicitud: string;
  readonly numero_solicitud: string;
  readonly estado: string;
  readonly tipo_acometida: string;
  readonly id_cliente: string;
}

interface SqlAttachedDocRow {
  readonly id_documento: string;
  readonly id_tipo_documento: number | string;
  readonly catalog_type_name: string | null;
  readonly nombre_original: string | null;
  readonly url_archivo: string | null;
  readonly mime_type: string | null;
  readonly tamano_bytes: number | string | null;
  readonly estado_validacion: string | null;
  readonly descripcion_adicional: string | null;
  readonly observacion: string | null;
  readonly fecha_validacion: Date | string | null;
  readonly created_at: Date | string | null;
  readonly updated_at: Date | string | null;
}

interface SqlInvoiceRow {
  readonly id_factura: string;
  readonly numero_factura: string | null;
  readonly monto: number | string | null;
  readonly estado: string | null;
  readonly metodo_pago: string | null;
  readonly referencia_pago: string | null;
  readonly url_comprobante: string | null;
  readonly fecha_pago: Date | string | null;
  readonly created_at: Date | string | null;
  readonly updated_at: Date | string | null;
}

interface SqlInspectionReportRow {
  readonly id_informe: string;
  readonly tipo_servicio: string | null;
  readonly resultado: string | null;
  readonly url_informe_firmado: string | null;
  readonly aprobado: boolean | null;
  readonly motivo_rechazo: string | null;
  readonly fecha_aprobacion: Date | string | null;
  readonly created_at: Date | string | null;
  readonly updated_at: Date | string | null;
}

interface SqlContractRow {
  readonly id_contrato: string;
  readonly numero_contrato: string | null;
  readonly estado_firma: string | null;
  readonly url_contrato_firmado: string | null;
  readonly url_contrato_agua_generado: string | null;
  readonly url_contrato_canalizacion_generado: string | null;
  readonly url_contrato_agua_firmado: string | null;
  readonly url_contrato_canalizacion_firmado: string | null;
  readonly observacion_firma: string | null;
  readonly fecha_firma_usuario: Date | string | null;
  readonly fecha_firma_epaa: Date | string | null;
  readonly created_at: Date | string | null;
  readonly updated_at: Date | string | null;
}

interface SqlInstallationReportRow {
  readonly id_informe: string;
  readonly tipo_servicio: string | null;
  readonly resultado: string | null;
  readonly numero_medidor: string | null;
  readonly firma_cliente: string | null;
  readonly observaciones: string | null;
  readonly created_at: Date | string | null;
  readonly updated_at: Date | string | null;
}

/**
 * PostgreSQL Read Adapter (SRP + ISP + DIP) — SolicitudDossierReadPostgreSQLPersistence
 *
 * Aggregates all document sources for a solicitud using parallel read-only
 * queries with strict SQL typing and zero `any`.
 */
@Injectable()
export class SolicitudDossierReadPostgreSQLPersistence
  implements ISolicitudDossierReadRepository
{
  constructor(private readonly databaseService: DatabaseAbstract) {}

  async getSolicitudDossierSnapshot(
    solicitudIdOrNumber: string,
  ): Promise<SolicitudDossierRawSnapshot | null> {
    const headerRows = await this.databaseService.query<SqlSolicitudHeaderRow>(
      `SELECT
         s.id_solicitud,
         s.numero_solicitud,
         s.estado,
         s.tipo_acometida,
         s.id_cliente
       FROM tramites.solicitud s
       WHERE COALESCE(s.is_deleted, FALSE) = FALSE
         AND (
           s.id_solicitud::text = $1
           OR UPPER(s.numero_solicitud) = UPPER($1)
         )
       LIMIT 1`,
      [solicitudIdOrNumber],
    );

    if (headerRows.length === 0) {
      return null;
    }

    const headerRow = headerRows[0];
    const solicitudId = headerRow.id_solicitud;

    const [
      attachedRows,
      invoiceRows,
      inspectionRows,
      contractRows,
      installationRows,
    ] = await Promise.all([
      this.databaseService.query<SqlAttachedDocRow>(
        `SELECT
           da.id_documento,
           da.id_tipo_documento,
           ctd.nombre AS catalog_type_name,
           da.nombre_original,
           da.url_archivo,
           da.mime_type,
           da.tamano_bytes,
           da.estado_validacion,
           da.descripcion_adicional,
           da.observacion,
           da.fecha_validacion,
           da.created_at,
           da.updated_at
         FROM acometidas.documento_adjunto da
         LEFT JOIN acometidas.catalogo_tipo_documento ctd
           ON ctd.id = da.id_tipo_documento
         WHERE da.id_solicitud = $1::uuid
           AND COALESCE(da.is_deleted, FALSE) = FALSE
         ORDER BY da.created_at ASC`,
        [solicitudId],
      ),
      this.databaseService.query<SqlInvoiceRow>(
        `SELECT
           id_factura,
           numero_factura,
           monto,
           estado,
           metodo_pago,
           referencia_pago,
           url_comprobante,
           fecha_pago,
           created_at,
           updated_at
         FROM acometidas.factura_inspeccion
         WHERE id_solicitud = $1::uuid
         ORDER BY created_at DESC
         LIMIT 1`,
        [solicitudId],
      ),
      this.databaseService.query<SqlInspectionReportRow>(
        `SELECT
           id_informe,
           tipo_servicio,
           resultado,
           url_informe_firmado,
           aprobado,
           motivo_rechazo,
           fecha_aprobacion,
           created_at,
           updated_at
         FROM acometidas.informe_inspeccion
         WHERE id_solicitud = $1::uuid
         ORDER BY created_at DESC
         LIMIT 1`,
        [solicitudId],
      ),
      this.databaseService.query<SqlContractRow>(
        `SELECT
           id_contrato,
           numero_contrato,
           estado_firma,
           url_contrato_firmado,
           url_contrato_agua_generado,
           url_contrato_canalizacion_generado,
           url_contrato_agua_firmado,
           url_contrato_canalizacion_firmado,
           observacion_firma,
           fecha_firma_usuario,
           fecha_firma_epaa,
           created_at,
           updated_at
         FROM acometidas.contrato_servicio
         WHERE id_solicitud = $1::uuid
           AND COALESCE(is_deleted, FALSE) = FALSE
         ORDER BY created_at DESC
         LIMIT 1`,
        [solicitudId],
      ),
      this.databaseService.query<SqlInstallationReportRow>(
        `SELECT
           id_informe,
           tipo_servicio,
           resultado,
           numero_medidor,
           firma_cliente,
           observaciones,
           created_at,
           updated_at
         FROM acometidas.informe_instalacion
         WHERE id_solicitud = $1::uuid
         ORDER BY created_at DESC
         LIMIT 1`,
        [solicitudId],
      ),
    ]);

    const attachedDocuments: RawAttachedDocumentSnapshot[] = attachedRows.map(
      (row) => ({
        documentId: row.id_documento,
        documentTypeId: Number(row.id_tipo_documento) || 0,
        catalogTypeName: row.catalog_type_name ?? null,
        originalName: row.nombre_original ?? '',
        fileUrl: row.url_archivo ?? '',
        mimeType: row.mime_type ?? null,
        sizeInBytes:
          row.tamano_bytes !== null && row.tamano_bytes !== undefined
            ? Number(row.tamano_bytes)
            : null,
        validationStatus: row.estado_validacion ?? 'PENDIENTE',
        additionalDescription: row.descripcion_adicional ?? null,
        observation: row.observacion ?? null,
        validationDate: row.fecha_validacion ?? null,
        createdAt: row.created_at ?? null,
        updatedAt: row.updated_at ?? null,
      }),
    );

    const invoiceRow = invoiceRows[0];
    const invoice: RawInspectionInvoiceSnapshot | null = invoiceRow
      ? {
          invoiceId: invoiceRow.id_factura,
          invoiceNumber: invoiceRow.numero_factura ?? '',
          amount: Number(invoiceRow.monto ?? 0) || 0,
          status: invoiceRow.estado ?? 'PENDIENTE',
          paymentMethod: invoiceRow.metodo_pago ?? null,
          paymentReference: invoiceRow.referencia_pago ?? null,
          proofOfPaymentUrl: invoiceRow.url_comprobante ?? null,
          paymentDate: invoiceRow.fecha_pago ?? null,
          createdAt: invoiceRow.created_at ?? null,
          updatedAt: invoiceRow.updated_at ?? null,
        }
      : null;

    const inspectionRow = inspectionRows[0];
    const inspectionReport: RawInspectionReportSnapshot | null = inspectionRow
      ? {
          reportId: inspectionRow.id_informe,
          serviceType: inspectionRow.tipo_servicio ?? null,
          result: inspectionRow.resultado ?? null,
          signedReportUrl: inspectionRow.url_informe_firmado ?? null,
          approved: inspectionRow.aprobado ?? null,
          rejectionReason: inspectionRow.motivo_rechazo ?? null,
          approvalDate: inspectionRow.fecha_aprobacion ?? null,
          createdAt: inspectionRow.created_at ?? null,
          updatedAt: inspectionRow.updated_at ?? null,
        }
      : null;

    const contractRow = contractRows[0];
    const contract: RawContractSnapshot | null = contractRow
      ? {
          contractId: contractRow.id_contrato,
          contractNumber: contractRow.numero_contrato ?? '',
          signatureStatus: contractRow.estado_firma ?? 'PENDIENTE',
          signedContractUrl: contractRow.url_contrato_firmado ?? null,
          waterGeneratedContractUrl:
            contractRow.url_contrato_agua_generado ?? null,
          sewerGeneratedContractUrl:
            contractRow.url_contrato_canalizacion_generado ?? null,
          waterSignedContractUrl: contractRow.url_contrato_agua_firmado ?? null,
          sewerSignedContractUrl:
            contractRow.url_contrato_canalizacion_firmado ?? null,
          signatureObservation: contractRow.observacion_firma ?? null,
          clientSignedAt: contractRow.fecha_firma_usuario ?? null,
          epaaSignedAt: contractRow.fecha_firma_epaa ?? null,
          createdAt: contractRow.created_at ?? null,
          updatedAt: contractRow.updated_at ?? null,
        }
      : null;

    const installationRow = installationRows[0];
    const installationReport: RawInstallationReportSnapshot | null =
      installationRow
        ? {
            reportId: installationRow.id_informe,
            serviceType: installationRow.tipo_servicio ?? null,
            result: installationRow.resultado ?? null,
            meterNumber: installationRow.numero_medidor ?? null,
            clientSignatureUrl: installationRow.firma_cliente ?? null,
            observations: installationRow.observaciones ?? null,
            createdAt: installationRow.created_at ?? null,
            updatedAt: installationRow.updated_at ?? null,
          }
        : null;

    return {
      header: {
        solicitudId: headerRow.id_solicitud,
        numeroSolicitud: headerRow.numero_solicitud,
        estadoSolicitud: headerRow.estado,
        tipoAcometida: headerRow.tipo_acometida,
        clienteId: headerRow.id_cliente,
      },
      attachedDocuments,
      invoice,
      inspectionReport,
      contract,
      installationReport,
    };
  }
}
