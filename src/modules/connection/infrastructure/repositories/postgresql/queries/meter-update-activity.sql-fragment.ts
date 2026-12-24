import { DASHBOARD_TIMEZONE } from './client-contact-activity.sql-fragment';

/**
 * Shared PostgreSQL SQL fragments for meter update activity across
 * public.acometida, public.historial_medidores, and public.foto_acometida (MEDIDOR).
 *
 * Single Responsibility (SOLID / SRP):
 * Consolidates all sources that indicate a field/office meter verification or change
 * so accumulated totals, daily/range counters, sector metrics, and drill-down badges
 * stay 100% mathematically concordant.
 *
 * NOTE: Keep zero question-mark characters in all SQL fragments.
 */

export const INITIAL_METER_HISTORY_MARKER = 'NUEVA ACOMETIDA (SIN MEDIDOR)';

/**
 * Builds a CTE body returning (acometida_id, fecha_evento_ts) for all meter update
 * events occurring inside the active date window defined on `params` (`p`):
 *  - p.ventana_inicio_ts / p.ventana_fin_ts (timestamptz, America/Guayaquil)
 *  - p.ventana_inicio_local / p.ventana_fin_local (timestamp without time zone, Ecuador)
 *
 * Sources combined:
 *  1. acometida.fecha_actualizacion_medidor (explicit meter update timestamp)
 *  2. acometida.updated_at fallback when estado_actualizacion = true and fecha_actualizacion_medidor IS NULL
 *  3. public.historial_medidores (non-initial meter updates/replacements)
 *  4. public.foto_acometida with tipo_foto = 'MEDIDOR'
 */
export function buildMeterUpdateWindowEventsSubquery(): string {
  return /*sql*/ `
    SELECT
        a.acometida_id,
        COALESCE(a.fecha_actualizacion_medidor, a.updated_at) AS fecha_evento
    FROM acometida_filtrada a
    CROSS JOIN params p
    WHERE (
        a.fecha_actualizacion_medidor IS NOT NULL
        AND a.fecha_actualizacion_medidor >= p.ventana_inicio_ts
        AND a.fecha_actualizacion_medidor < p.ventana_fin_ts
    )
    OR (
        a.estado_actualizacion IS TRUE
        AND a.fecha_actualizacion_medidor IS NULL
        AND a.updated_at >= p.ventana_inicio_ts
        AND a.updated_at < p.ventana_fin_ts
    )

    UNION ALL

    SELECT
        hm.id_acometida AS acometida_id,
        (GREATEST(hm.created_at, hm.updated_at) AT TIME ZONE '${DASHBOARD_TIMEZONE}') AS fecha_evento
    FROM public.historial_medidores hm
    JOIN acometida_filtrada af ON af.acometida_id = hm.id_acometida
    CROSS JOIN params p
    WHERE COALESCE(hm.numero_medidor_anterior, '') <> '${INITIAL_METER_HISTORY_MARKER}'
      AND COALESCE(TRIM(hm.numero_medidor_anterior), '') IS DISTINCT FROM COALESCE(TRIM(hm.numero_medidor_nuevo), '')
      AND GREATEST(hm.created_at, hm.updated_at) >= p.ventana_inicio_local
      AND GREATEST(hm.created_at, hm.updated_at) < p.ventana_fin_local

    UNION ALL

    SELECT
        fa.acometida_id,
        (GREATEST(fa.created_at, fa.updated_at) AT TIME ZONE '${DASHBOARD_TIMEZONE}') AS fecha_evento
    FROM public.foto_acometida fa
    JOIN acometida_filtrada af ON af.acometida_id = fa.acometida_id
    CROSS JOIN params p
    WHERE fa.tipo_foto = 'MEDIDOR'
      AND GREATEST(fa.created_at, fa.updated_at) >= p.ventana_inicio_local
      AND GREATEST(fa.created_at, fa.updated_at) < p.ventana_fin_local`;
}

/**
 * Builds a CTE body returning distinct acometida_id values within `acometida_filtrada`
 * whose meter has been verified or updated through any supported workflow.
 */
export function buildAccumulatedUpdatedMetersSubquery(): string {
  return /*sql*/ `
    SELECT a.acometida_id
    FROM acometida_filtrada a
    WHERE a.estado_actualizacion IS TRUE
       OR a.fecha_actualizacion_medidor IS NOT NULL

    UNION

    SELECT hm.id_acometida AS acometida_id
    FROM public.historial_medidores hm
    JOIN acometida_filtrada af ON af.acometida_id = hm.id_acometida
    WHERE COALESCE(hm.numero_medidor_anterior, '') <> '${INITIAL_METER_HISTORY_MARKER}'
      AND COALESCE(TRIM(hm.numero_medidor_anterior), '') IS DISTINCT FROM COALESCE(TRIM(hm.numero_medidor_nuevo), '')

    UNION

    SELECT fa.acometida_id
    FROM public.foto_acometida fa
    JOIN acometida_filtrada af ON af.acometida_id = fa.acometida_id
    WHERE fa.tipo_foto = 'MEDIDOR'`;
}

/**
 * Boolean SQL expression evaluating whether acometida (alias `a`) has an updated meter.
 * Used in drill-down rows for 100% consistency with dashboard KPIs.
 */
export function buildAcometidaMeterUpdatedExpr(alias: string = 'a'): string {
  return /*sql*/ `(
            COALESCE(${alias}.estado_actualizacion, false)
            OR ${alias}.fecha_actualizacion_medidor IS NOT NULL
            OR EXISTS (
                SELECT 1
                FROM public.historial_medidores hm
                WHERE hm.id_acometida = ${alias}.acometida_id
                  AND COALESCE(hm.numero_medidor_anterior, '') <> '${INITIAL_METER_HISTORY_MARKER}'
                  AND COALESCE(TRIM(hm.numero_medidor_anterior), '') IS DISTINCT FROM COALESCE(TRIM(hm.numero_medidor_nuevo), '')
            )
            OR EXISTS (
                SELECT 1
                FROM public.foto_acometida fa
                WHERE fa.acometida_id = ${alias}.acometida_id
                  AND fa.tipo_foto = 'MEDIDOR'
            )
        )`;
}
