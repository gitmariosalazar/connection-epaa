import type { LegacyIncomeDataSyncPayload } from '../../domain/ports/legacy-income-data-sync.port';

export interface LegacyInspectionInvoiceSnapshotRow {
  readonly invoice_id: string;
  readonly request_id: string;
  readonly invoice_number: string;
  readonly concept_id: number | string | null;
  readonly amount: number | string;
  readonly status: string | null;
  readonly expiration_date: Date | string | null;
  readonly payment_date: Date | string | null;
  readonly payment_method: string | null;
  readonly payment_reference: string | null;
  readonly created_at: Date | string | null;
  readonly updated_at: Date | string | null;
  readonly request_number: string | null;
  readonly client_id: string;
  readonly connection_type: string | null;
  readonly address: string | null;
  readonly cadastral_key: string | null;
  readonly concept_code: string | null;
  readonly concept_name: string | null;
  readonly citizen_apellidos: string | null;
  readonly citizen_nombres: string | null;
  readonly collector_username: string | null;
  readonly analyst_username: string | null;
  readonly actor_username: string | null;
  readonly billing_subtotal: number | string | null;
  readonly billing_iva: number | string | null;
  readonly billing_total: number | string | null;
  readonly billing_description: string | null;
  readonly billing_generated_xml: boolean | null;
  readonly billing_xml_number: string | null;
  readonly billing_emission_date: Date | string | null;
}

const KNOWN_LEGACY_TITLE_CODES = new Set([
  'SO5',
  'S01',
  'SO9',
  'CAP',
  'CRA',
  'AGP',
]);

const DEFAULT_INSPECTION_TITLE_CODE = 'SO5';
const DEFAULT_USER_INGRESO = 'SIGEPAA';
const MAX_USER_LENGTH = 25;
const MAX_FULL_NAME_LENGTH = 50;
const MAX_PAYMENT_METHOD_LENGTH = 18;
const MAX_COMMENT_LENGTH = 255;
const MAX_ADDRESS_LENGTH = 200;

function cleanText(value?: string | null): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

function truncateText(value: string | null, maxLength: number): string | null {
  if (!value) return null;
  return value.length > maxLength ? value.slice(0, maxLength) : value;
}

function toNullableFloat(
  value: number | string | null | undefined,
): number | null {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toNullableIsoDate(
  value: Date | string | null | undefined,
): string | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function extractTimeHHmmss(
  value: Date | string | null | undefined,
): string | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(parsed.getHours())}:${pad(parsed.getMinutes())}:${pad(parsed.getSeconds())}`;
}

function splitSriInvoiceNumber(rawInvoiceNumber: string | null): {
  readonly numeroFacturaSerie: string | null;
  readonly numeroSerie: string | null;
  readonly numeroFactura: string | null;
} {
  const full = cleanText(rawInvoiceNumber);
  if (!full) {
    return {
      numeroFacturaSerie: null,
      numeroSerie: null,
      numeroFactura: null,
    };
  }

  const sriMatch = full.match(/^(\d{3}-\d{3})-(\d{1,10})$/);
  if (sriMatch) {
    return {
      numeroFacturaSerie: full,
      numeroSerie: sriMatch[1],
      numeroFactura: sriMatch[2],
    };
  }

  return {
    numeroFacturaSerie: full.slice(0, 50),
    numeroSerie: null,
    numeroFactura: full.length <= 10 ? full : full.slice(-10),
  };
}

function resolveLegacyTitleCode(
  conceptCode: string | null,
  connectionType: string | null,
): string {
  const normalizedCode = cleanText(conceptCode)?.toUpperCase() ?? '';
  if (KNOWN_LEGACY_TITLE_CODES.has(normalizedCode)) {
    return normalizedCode;
  }
  if (
    normalizedCode.includes('SOLICITUD') ||
    normalizedCode.startsWith('SOL_')
  ) {
    return 'S01';
  }
  if (
    normalizedCode.includes('CERTIFICADO') ||
    normalizedCode.includes('NO_ADEUDAR')
  ) {
    return 'SO9';
  }
  if (
    normalizedCode.includes('CONTRATO') ||
    normalizedCode.includes('DERECHO_CONEXION') ||
    normalizedCode.includes('CANALIZACION')
  ) {
    const isSewer =
      normalizedCode.includes('ALC') ||
      normalizedCode.includes('CANALIZACION') ||
      (cleanText(connectionType)?.toUpperCase().includes('ALCANTARILLADO') ??
        false);
    return isSewer ? 'CRA' : 'CAP';
  }
  return DEFAULT_INSPECTION_TITLE_CODE;
}

function normalizePaymentMethod(raw: string | null): string | null {
  const cleaned = cleanText(raw);
  if (!cleaned) return null;
  const upper = cleaned.toUpperCase();
  if (upper === 'EFECTIVO' || upper === 'CASH') return 'Efectivo';
  if (upper === 'TRANSFERENCIA' || upper === 'TRANSFERENCIA_BANCARIA') {
    return 'Transferencia';
  }
  if (upper === 'DEPOSITO' || upper === 'DEPÓSITO') return 'Deposito';
  if (upper === 'TARJETA') return 'Tarjeta';
  if (upper === 'CHEQUE') return 'Cheque';
  return truncateText(cleaned, MAX_PAYMENT_METHOD_LENGTH);
}

/**
 * LegacyInspectionInvoiceSnapshotMapper — Pure Mapper (SRP)
 *
 * Convierte el snapshot de `acometidas.factura_inspeccion` (+ `tramites.solicitud`
 * + `public.factura`) al payload de `epaa-legacy.income-data.sync-upsert`
 * (`dbo.Datos_ingreso` en SQL Server 2000 y 2022).
 */
export class LegacyInspectionInvoiceSnapshotMapper {
  public static toSyncPayload(
    row: LegacyInspectionInvoiceSnapshotRow,
  ): LegacyIncomeDataSyncPayload | null {
    const codClienteIngreso = cleanText(row.client_id);
    if (!codClienteIngreso) {
      return null;
    }

    const inspectionAmount = toNullableFloat(row.amount);
    const billingSubtotal = toNullableFloat(row.billing_subtotal);
    const billingIva = toNullableFloat(row.billing_iva) ?? 0;
    const valorTitulo =
      billingSubtotal !== null && billingSubtotal > 0
        ? billingSubtotal
        : inspectionAmount;

    if (valorTitulo === null || valorTitulo <= 0) {
      return null;
    }

    const normalizedStatus = cleanText(row.status)?.toUpperCase() ?? 'PENDIENTE';
    const isPaid = normalizedStatus === 'PAGADO';
    const isCancelled = normalizedStatus === 'ANULADO';

    const fechaIngreso =
      toNullableIsoDate(row.created_at) ?? new Date().toISOString();
    const fechaVencimiento =
      toNullableIsoDate(row.expiration_date) ?? fechaIngreso;
    const fechaEmision =
      toNullableIsoDate(row.billing_emission_date) ?? fechaIngreso;
    const fechaPago = isPaid
      ? (toNullableIsoDate(row.payment_date) ??
        toNullableIsoDate(row.updated_at) ??
        new Date().toISOString())
      : null;

    const codTituloDatos = resolveLegacyTitleCode(
      row.concept_code,
      row.connection_type,
    );

    const userIngreso =
      truncateText(
        cleanText(row.collector_username) ??
          cleanText(row.actor_username) ??
          cleanText(row.analyst_username) ??
          DEFAULT_USER_INGRESO,
        MAX_USER_LENGTH,
      ) ?? DEFAULT_USER_INGRESO;

    const userCobro = isPaid
      ? truncateText(
          cleanText(row.collector_username) ??
            cleanText(row.actor_username) ??
            DEFAULT_USER_INGRESO,
          MAX_USER_LENGTH,
        )
      : null;

    const fullName = truncateText(
      [cleanText(row.citizen_apellidos), cleanText(row.citizen_nombres)]
        .filter((part): part is string => Boolean(part))
        .join(' ')
        .toUpperCase() || null,
      MAX_FULL_NAME_LENGTH,
    );

    const defaultComment =
      cleanText(row.connection_type)?.toUpperCase() === 'ALCANTARILLADO'
        ? 'S INSPECCION ALCANTARILLADO'
        : 'S INSPECCION AGUA P.';
    const comentario = truncateText(
      cleanText(row.concept_name) ??
        cleanText(row.billing_description) ??
        defaultComment,
      MAX_COMMENT_LENGTH,
    );

    const { numeroFacturaSerie, numeroSerie, numeroFactura } =
      splitSriInvoiceNumber(row.invoice_number);

    const rawXmlNumber = cleanText(row.billing_xml_number);
    const numeroXml =
      rawXmlNumber && rawXmlNumber.length <= 10 ? rawXmlNumber : null;

    return {
      codClienteIngreso,
      codTituloDatos,
      valorTitulo,
      fechaIngreso,
      fechaVencimiento,
      fechaVencInteres: fechaVencimiento,
      fechaPago,
      nombreEsp: '',
      comentario,
      direccion: truncateText(cleanText(row.address), MAX_ADDRESS_LENGTH),
      userIngreso,
      userCobro,
      claveCatastral: cleanText(row.cadastral_key) ?? '0',
      avaluoComercial: 0,
      avaluoCatastral: 0,
      // En dbo.Datos_ingreso: NULL = pendiente de pago (visible en caja/Facilito), 'P' = pagado, 'A' = anulado
      estadoIngreso: isPaid ? 'P' : isCancelled ? 'A' : null,
      tipoDeIngreso: isCancelled ? 'A' : 'V',
      descuentos: 0,
      recargoOld: 0,
      intereses: 0,
      numTramite: cleanText(row.request_number),
      nombre: fullName,
      recargoReg: 0,
      fechaEmision,
      formaDePago: isPaid ? normalizePaymentMethod(row.payment_method) : null,
      iva: billingIva,
      fechaPagoAux: isPaid ? extractTimeHHmmss(fechaPago) : null,
      numeroFacturaSerie,
      numeroSerie,
      numeroFactura,
      generadoXml: row.billing_generated_xml ? 'SI' : null,
      numeroXml,
      fechaFactura: fechaEmision,
      multaReconexcion: 0,
      citizenFallbackApellidos: cleanText(row.citizen_apellidos),
      citizenFallbackNombres: cleanText(row.citizen_nombres),
    };
  }
}
