export const LEGACY_INCOME_DATA_SYNC_PORT = Symbol(
  'LEGACY_INCOME_DATA_SYNC_PORT',
);

export interface LegacyIncomeDataSyncPayload {
  readonly codClienteIngreso: string;
  readonly codTituloDatos: string;
  readonly valorTitulo: number;
  readonly fechaIngreso: string;
  readonly fechaVencimiento: string | null;
  readonly fechaVencInteres: string | null;
  readonly fechaPago: string | null;
  readonly nombreEsp: string | null;
  readonly comentario: string | null;
  readonly direccion: string | null;
  readonly userIngreso: string;
  readonly userCobro: string | null;
  readonly claveCatastral: string | null;
  readonly avaluoComercial: number | null;
  readonly avaluoCatastral: number | null;
  readonly estadoIngreso: string | null;
  readonly tipoDeIngreso: string | null;
  readonly descuentos: number | null;
  readonly recargoOld: number | null;
  readonly intereses: number | null;
  readonly numTramite: string | null;
  readonly nombre: string | null;
  readonly recargoReg: number | null;
  readonly fechaEmision: string | null;
  readonly formaDePago: string | null;
  readonly iva: number | null;
  readonly fechaPagoAux: string | null;
  readonly numeroFacturaSerie: string | null;
  readonly numeroSerie: string | null;
  readonly numeroFactura: string | null;
  readonly generadoXml: string | null;
  readonly numeroXml: string | null;
  readonly fechaFactura: string | null;
  readonly multaReconexcion: number | null;
  readonly citizenFallbackApellidos?: string | null;
  readonly citizenFallbackNombres?: string | null;
}

/**
 * ILegacyIncomeDataSyncPort — Outbound Port (DIP + ISP)
 *
 * Sincroniza facturas de inspección (`acometidas.factura_inspeccion`) hacia
 * `dbo.Datos_ingreso` en SQL Server 2000 / 2022 mediante Transactional Outbox.
 * Nunca bloquea ni propaga excepciones al flujo principal de PostgreSQL.
 */
export interface ILegacyIncomeDataSyncPort {
  syncInspectionInvoiceById(
    invoiceId: string,
    actorUserId?: string | null,
  ): void;
}
