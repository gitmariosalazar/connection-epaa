export const LEGACY_CONNECTION_SYNC_PORT = Symbol(
  'LEGACY_CONNECTION_SYNC_PORT',
);

export interface LegacyConnectionSyncPayload {
  readonly cedulaCiudadano: string;
  readonly sector: number;
  readonly cuenta: number;
  readonly claveCatastral: string;
  readonly numeroDeMedidor?: string | null;
  readonly direccion?: string | null;
  readonly tarifa?: string | null;
  readonly comentario?: string | null;
  readonly numeroDeContrato?: string | null;
  readonly alcantarillado?: boolean;
  readonly estado?: number;
  readonly estado2?: number | null;
  readonly comentario3?: string | null;
  readonly codCatastralPredio?: string | null;
  readonly codigoPredioActual?: string | null;
  readonly fechaCreacion?: string | null;
  readonly latitud?: number | null;
  readonly longitud?: number | null;
  readonly numPersonas?: number | null;
  readonly zona?: number | null;
  readonly terceraEdad?: boolean;
  readonly porcTerceraEdad?: number | null;
  readonly discapacidad?: boolean;
  readonly porcDiscapacidad?: number | null;
  readonly observacionOficina?: string | null;
  readonly detalleAcometida?: string | null;
  readonly usuarioActualizacion?: string | null;
  readonly citizenFallbackApellidos?: string | null;
  readonly citizenFallbackNombres?: string | null;
}

/**
 * ILegacyConnectionSyncPort — Domain Output Port (DIP + ISP)
 *
 * Sincroniza el snapshot actualizado de una acometida (`public.acometida` +
 * beneficios + estado + coordenadas) hacia `dbo.AP_ACOMETIDAS` en el motor
 * legacy activo (SQL Server 2000 o 2022) de forma fire-and-forget.
 */
export interface ILegacyConnectionSyncPort {
  syncConnectionById(
    connectionIdOrCadastralKey: string,
    updatedBy?: string | null,
  ): void;
  syncConnectionsBatch(
    connectionIds: readonly string[],
    updatedBy?: string | null,
  ): void;
}
