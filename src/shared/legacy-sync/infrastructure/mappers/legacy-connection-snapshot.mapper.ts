import type { LegacyConnectionSyncPayload } from '../../domain/ports/legacy-connection-sync.port';

export interface LegacyConnectionSnapshotRow {
  readonly acometida_id: string;
  readonly cliente_id: string;
  readonly sector: number | string;
  readonly cuenta: number | string;
  readonly clave_catastral: string | null;
  readonly numero_medidor: string | null;
  readonly direccion: string | null;
  readonly tarifa_nombre: string | null;
  readonly observaciones: string | null;
  readonly numero_contrato: string | null;
  readonly alcantarillado: boolean | null;
  readonly estado: boolean | null;
  readonly estado_id: number | string | null;
  readonly estado_nombre: string | null;
  readonly permite_facturar: boolean | null;
  readonly predio_clave_catastral: string | null;
  readonly fecha_instalacion: Date | string | null;
  readonly created_at: Date | string | null;
  readonly latitud: number | string | null;
  readonly longitud: number | string | null;
  readonly numero_personas: number | string | null;
  readonly zona: number | string | null;
  readonly zona_id: number | string | null;
  readonly referencia: string | null;
  readonly tipo_acometida: string | null;
  readonly tiene_tercera_edad: boolean | null;
  readonly tiene_discapacidad: boolean | null;
  readonly porc_discapacidad: number | string | null;
  readonly citizen_apellidos: string | null;
  readonly citizen_nombres: string | null;
}

function cleanText(value?: string | null): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

function toNullableInt(value: number | string | null | undefined): number | null {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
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

/**
 * LegacyConnectionSnapshotMapper — Pure Mapper (SRP)
 *
 * Convierte el snapshot de `public.acometida` (PostgreSQL) al payload de
 * `epaa-legacy.connections.sync-upsert` (`dbo.AP_ACOMETIDAS`).
 */
export class LegacyConnectionSnapshotMapper {
  public static toSyncPayload(
    row: LegacyConnectionSnapshotRow,
    updatedBy?: string | null,
  ): LegacyConnectionSyncPayload | null {
    const sector = toNullableInt(row.sector);
    const cuenta = toNullableInt(row.cuenta);
    const cedulaCiudadano = cleanText(row.cliente_id);

    if (!cedulaCiudadano || !sector || !cuenta || sector <= 0 || cuenta <= 0) {
      return null;
    }

    const claveCatastral =
      cleanText(row.clave_catastral) ?? `${sector}-${cuenta}`;
    const isActive =
      row.permite_facturar !== null && row.permite_facturar !== undefined
        ? Boolean(row.permite_facturar)
        : row.estado !== null && row.estado !== undefined
          ? Boolean(row.estado)
          : true;

    const terceraEdad = Boolean(row.tiene_tercera_edad);
    const discapacidad = Boolean(row.tiene_discapacidad);
    const porcDiscapacidad = discapacidad
      ? (toNullableFloat(row.porc_discapacidad) ?? 0)
      : 0;

    return {
      cedulaCiudadano,
      sector,
      cuenta,
      claveCatastral,
      numeroDeMedidor: cleanText(row.numero_medidor),
      direccion: cleanText(row.direccion),
      tarifa: cleanText(row.tarifa_nombre)?.toUpperCase() ?? 'RESIDENCIAL',
      comentario: cleanText(row.observaciones) ?? '-',
      numeroDeContrato: cleanText(row.numero_contrato),
      alcantarillado: Boolean(row.alcantarillado ?? true),
      estado: isActive ? 1 : 0,
      estado2: toNullableInt(row.estado_id) ?? (isActive ? 1 : 0),
      comentario3:
        cleanText(row.estado_nombre)?.toUpperCase() ??
        (isActive ? 'NORMAL' : 'SUSPENDIDA'),
      codCatastralPredio: cleanText(row.predio_clave_catastral),
      codigoPredioActual: cleanText(row.predio_clave_catastral),
      fechaCreacion:
        toNullableIsoDate(row.fecha_instalacion) ??
        toNullableIsoDate(row.created_at),
      latitud: toNullableFloat(row.latitud),
      longitud: toNullableFloat(row.longitud),
      numPersonas: toNullableInt(row.numero_personas),
      zona: toNullableInt(row.zona) ?? toNullableInt(row.zona_id),
      terceraEdad,
      porcTerceraEdad: terceraEdad ? 50 : 0,
      discapacidad,
      porcDiscapacidad,
      observacionOficina: cleanText(row.referencia) ?? '-',
      detalleAcometida: cleanText(row.tipo_acometida),
      usuarioActualizacion: cleanText(updatedBy),
      citizenFallbackApellidos: cleanText(row.citizen_apellidos),
      citizenFallbackNombres: cleanText(row.citizen_nombres),
    };
  }
}
