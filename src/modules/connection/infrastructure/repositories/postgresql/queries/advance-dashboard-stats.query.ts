import {
  DASHBOARD_TIMEZONE,
  buildClientContactEventsSubquery,
  buildEcuadorDayEndExclusiveTs,
  buildEcuadorDayStartTs,
  buildLatestClientContactTimestampExpr,
} from './client-contact-activity.sql-fragment';
import {
  buildAccumulatedUpdatedMetersSubquery,
  buildMeterUpdateWindowEventsSubquery,
} from './meter-update-activity.sql-fragment';

/**
 * Consolidated PostgreSQL query for the Connections Advancement Dashboard.
 *
 * Includes client contact activity from public.telefono and public.correo_electronico:
 * creating or updating a phone or email counts as an update to the corresponding
 * public.ciudadano or public.empresa (deduplicated per client and per day).
 *
 * Performance strategy:
 *  - Precomputes sargable America/Guayaquil half-open timestamp bounds in params
 *    so PostgreSQL can perform Index / Index-Only Scans instead of wrapping
 *    indexed timestamp columns in AT TIME ZONE / ::date functions.
 *  - Restricts contact event scanning to the active query date window.
 *
 * Parameters:
 *  $1::date - referenceDate    (YYYY-MM-DD, America/Guayaquil)
 *  $2::date - startDate        (YYYY-MM-DD, America/Guayaquil)
 *  $3::date - endDate          (YYYY-MM-DD, America/Guayaquil)
 *  $4::date - historyStartDate (YYYY-MM-DD, America/Guayaquil)
 *  $5::date - historyEndDate   (YYYY-MM-DD, America/Guayaquil)
 *  $6::int  - sector           (optional integer, nullable)
 *  $7::int  - zoneId           (optional integer, nullable)
 *
 * NOTE: Keep zero question-mark characters in this SQL string because
 * DatabaseServicePostgreSQL translates question-mark placeholders sequentially.
 */
export const ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY = /*sql*/ `
WITH params AS (
    SELECT
        $1::date AS fecha_referencia,
        $2::date AS fecha_inicio,
        $3::date AS fecha_fin,
        $4::date AS historico_inicio,
        $5::date AS historico_fin,
        $6::int AS filtro_sector,
        $7::int AS filtro_zona_id,
        ${buildEcuadorDayStartTs('$1::date')} AS ref_inicio_ts,
        ${buildEcuadorDayEndExclusiveTs('$1::date')} AS ref_fin_ts,
        ${buildEcuadorDayStartTs('$2::date')} AS rango_inicio_ts,
        ${buildEcuadorDayEndExclusiveTs('$3::date')} AS rango_fin_ts,
        ${buildEcuadorDayStartTs('$4::date')} AS hist_inicio_ts,
        ${buildEcuadorDayEndExclusiveTs('$5::date')} AS hist_fin_ts,
        ${buildEcuadorDayStartTs('LEAST($1::date, $2::date, $4::date)')} AS ventana_inicio_ts,
        ${buildEcuadorDayEndExclusiveTs('GREATEST($1::date, $3::date, $5::date)')} AS ventana_fin_ts,
        $1::date::timestamp AS ref_inicio_local,
        ($1::date + 1)::timestamp AS ref_fin_local,
        $2::date::timestamp AS rango_inicio_local,
        ($3::date + 1)::timestamp AS rango_fin_local,
        $4::date::timestamp AS hist_inicio_local,
        ($5::date + 1)::timestamp AS hist_fin_local,
        LEAST($1::date, $2::date, $4::date)::timestamp AS ventana_inicio_local,
        (GREATEST($1::date, $3::date, $5::date) + 1)::timestamp AS ventana_fin_local
),
acometida_filtrada AS (
    SELECT a.*
    FROM public.acometida a
    CROSS JOIN params p
    WHERE (p.filtro_sector IS NULL OR a.sector = p.filtro_sector)
      AND (p.filtro_zona_id IS NULL OR a.zona_id = p.filtro_zona_id)
),
cte_clientes_en_alcance AS (
    SELECT DISTINCT cliente_id FROM acometida_filtrada
),
cte_contactos_ventana AS (${buildClientContactEventsSubquery({
  startTsExpr: 'p.ventana_inicio_ts',
  endTsExpr: 'p.ventana_fin_ts',
  telefonoExtraPredicate: `AND (
          (p.filtro_sector IS NULL AND p.filtro_zona_id IS NULL)
          OR EXISTS (
              SELECT 1
              FROM cte_clientes_en_alcance ca
              WHERE ca.cliente_id = t.cliente_id
          )
      )`,
  correoExtraPredicate: `AND (
          (p.filtro_sector IS NULL AND p.filtro_zona_id IS NULL)
          OR EXISTS (
              SELECT 1
              FROM cte_clientes_en_alcance ca
              WHERE ca.cliente_id = ce.cliente_id
          )
      )`,
})}
),
cte_contacto_resumen_cliente AS (
    SELECT
        cv.cliente_id,
        MAX(cv.fecha_evento) FILTER (
            WHERE cv.fecha_evento >= p.ref_inicio_ts
              AND cv.fecha_evento < p.ref_fin_ts
        ) AS max_contacto_en_fecha,
        MAX(cv.fecha_evento) FILTER (
            WHERE cv.fecha_evento >= p.rango_inicio_ts
              AND cv.fecha_evento < p.rango_fin_ts
        ) AS max_contacto_en_rango,
        MAX(cv.fecha_evento) FILTER (
            WHERE cv.fecha_evento >= p.hist_inicio_ts
              AND cv.fecha_evento < p.hist_fin_ts
        ) AS max_contacto_en_historico
    FROM cte_contactos_ventana cv
    CROSS JOIN params p
    GROUP BY cv.cliente_id
),
data_avance AS (
    SELECT
        v.*,
        (
            (v.ultima_modificacion_global >= p.ref_inicio_ts
             AND v.ultima_modificacion_global < p.ref_fin_ts)
            OR cc.max_contacto_en_fecha IS NOT NULL
        ) AS modificada_en_fecha,
        (
            (v.ultima_modificacion_global >= p.rango_inicio_ts
             AND v.ultima_modificacion_global < p.rango_fin_ts)
            OR cc.max_contacto_en_rango IS NOT NULL
        ) AS modificada_en_rango,
        GREATEST(
            v.ultima_modificacion_global,
            cc.max_contacto_en_historico
        ) AS ultima_modificacion_efectiva
    FROM public.vw_avance_actualizacion_acometidas v
    JOIN acometida_filtrada af ON af.acometida_id = v.acometida_id
    LEFT JOIN cte_contacto_resumen_cliente cc ON cc.cliente_id = v.cliente_id
    CROSS JOIN params p
),
cte_resumen AS (
    SELECT
        COUNT(*)::int AS total_universo,
        COUNT(*) FILTER (
            WHERE da.actualizacion_completa
        )::int AS total_completadas,
        COUNT(*) FILTER (
            WHERE NOT da.actualizacion_completa
        )::int AS total_pendientes,
        COALESCE(ROUND(AVG(da.actualizacion_completa::int) * 100, 1), 0)::float AS pct_progreso_total,
        COUNT(*) FILTER (
            WHERE da.modificada_en_fecha
        )::int AS actualizaciones_hoy,
        COUNT(*) FILTER (
            WHERE da.modificada_en_rango
        )::int AS actualizaciones_en_rango
    FROM data_avance da
),
cte_avance_completas_fecha AS (
    SELECT
        COUNT(*) FILTER (
            WHERE da.actualizacion_completa = true
              AND da.modificada_en_fecha
        )::int AS completas_en_fecha,
        COUNT(*) FILTER (
            WHERE da.actualizacion_completa = true
              AND da.modificada_en_rango
        )::int AS completas_en_rango
    FROM data_avance da
),
cte_historico AS (
    SELECT
        (da.ultima_modificacion_efectiva AT TIME ZONE '${DASHBOARD_TIMEZONE}')::date::text AS fecha,
        COUNT(*)::int AS registros_completados
    FROM data_avance da
    CROSS JOIN params p
    WHERE da.actualizacion_completa = true
      AND da.ultima_modificacion_efectiva >= p.hist_inicio_ts
      AND da.ultima_modificacion_efectiva < p.hist_fin_ts
    GROUP BY 1
    ORDER BY 1 ASC
),
cte_distribucion AS (
    SELECT
        CASE
            WHEN actualizacion_completa THEN 'Completado (Full)'
            WHEN NOT cliente_actualizado THEN 'Pendiente Datos Cliente'
            WHEN NOT predio_actualizado THEN 'Pendiente Ficha Predial'
            ELSE 'Pendiente Geolocalización'
        END AS categoria,
        COUNT(*)::int AS cantidad
    FROM data_avance
    GROUP BY 1
),
cte_por_zonas AS (
    SELECT
        zona_id,
        COUNT(*)::int AS total,
        COALESCE(SUM(CASE WHEN actualizacion_completa THEN 1 ELSE 0 END), 0)::int AS completados,
        COALESCE(SUM(CASE WHEN NOT actualizacion_completa THEN 1 ELSE 0 END), 0)::int AS pendientes
    FROM data_avance
    GROUP BY 1
    ORDER BY total DESC
),
cte_distribucion_tarifas AS (
    SELECT
        COALESCE(ct.nombre, 'Sin tarifa asignada') AS tarifa,
        COUNT(a.acometida_id)::int AS cantidad
    FROM acometida_filtrada a
    LEFT JOIN public.tarifa t ON t.tarifa_id = a.tarifa_id
    LEFT JOIN public.categoria ct ON ct.categoria_id = t.categoria_id
    GROUP BY ct.nombre
    ORDER BY cantidad DESC
),
cte_distribucion_tipo_acometida AS (
    SELECT
        COALESCE(NULLIF(TRIM(a.tipo_acometida), ''), 'SIN_TIPO') AS tipo,
        COUNT(*)::int AS cantidad
    FROM acometida_filtrada a
    GROUP BY 1
    ORDER BY cantidad DESC
),
cte_medidores_acumulado AS (${buildAccumulatedUpdatedMetersSubquery()}
),
cte_medidores_eventos_ventana AS (${buildMeterUpdateWindowEventsSubquery()}
),
cte_medidores_resumen_acometida AS (
    SELECT
        me.acometida_id,
        BOOL_OR(
            me.fecha_evento >= p.ref_inicio_ts
            AND me.fecha_evento < p.ref_fin_ts
        ) AS medidor_en_fecha,
        BOOL_OR(
            me.fecha_evento >= p.rango_inicio_ts
            AND me.fecha_evento < p.rango_fin_ts
        ) AS medidor_en_rango
    FROM cte_medidores_eventos_ventana me
    CROSS JOIN params p
    GROUP BY me.acometida_id
),
cte_metricas_acometida AS (
    SELECT
        COUNT(*)::int AS total_acometidas,

        -- Cobertura de Alcantarillado
        COALESCE(SUM(CASE WHEN a.alcantarillado = true THEN 1 ELSE 0 END), 0)::int AS con_alcantarillado,
        COALESCE(SUM(CASE WHEN a.alcantarillado = false OR a.alcantarillado IS NULL THEN 1 ELSE 0 END), 0)::int AS sin_alcantarillado,

        -- Calidad GPS (precision)
        COALESCE(ROUND(AVG(CASE WHEN a.precision > 0 THEN a.precision ELSE NULL END)::numeric, 2), 0)::float AS precision_promedio,

        -- Cobertura de Medidores
        COALESCE(SUM(CASE WHEN a.numero_medidor IS NOT NULL AND a.numero_medidor != '' AND UPPER(a.numero_medidor) != 'S/M' THEN 1 ELSE 0 END), 0)::int AS con_medidor,
        COALESCE(SUM(CASE WHEN a.numero_medidor IS NULL OR a.numero_medidor = '' OR UPPER(a.numero_medidor) = 'S/M' THEN 1 ELSE 0 END), 0)::int AS sin_medidor,

        -- Estado de la Red (Activas vs Inactivas)
        COALESCE(SUM(CASE WHEN est.permite_lectura = TRUE THEN 1 ELSE 0 END), 0)::int AS activas,
        COALESCE(SUM(CASE WHEN est.permite_lectura = FALSE THEN 1 ELSE 0 END), 0)::int AS inactivas,

        -- Poblacion Servida
        COALESCE(SUM(CASE WHEN est.permite_lectura = TRUE THEN a.numero_personas ELSE 0 END), 0)::int AS total_habitantes,

        -- Cobertura de Fachadas
        COALESCE(SUM(CASE WHEN a.tiene_fachada IS TRUE THEN 1 ELSE 0 END), 0)::int AS con_fachada,
        COALESCE(SUM(CASE WHEN a.tiene_fachada IS NOT TRUE THEN 1 ELSE 0 END), 0)::int AS sin_fachada,
        COALESCE(ROUND(AVG(CASE WHEN a.tiene_fachada IS TRUE THEN 1 ELSE 0 END) * 100, 1), 0)::float AS porcentaje_fachada,

        -- Actualizacion de Medidores en Campo (unifica estado_actualizacion, fecha_actualizacion_medidor, historial_medidores y foto MEDIDOR)
        COALESCE(SUM(CASE WHEN mac.acometida_id IS NOT NULL THEN 1 ELSE 0 END), 0)::int AS medidores_actualizados,
        COALESCE(SUM(CASE WHEN mac.acometida_id IS NULL THEN 1 ELSE 0 END), 0)::int AS medidores_pendientes,
        COALESCE(ROUND(AVG(CASE WHEN mac.acometida_id IS NOT NULL THEN 1 ELSE 0 END) * 100, 1), 0)::float AS porcentaje_medidores_actualizados,
        COALESCE(SUM(CASE WHEN mra.medidor_en_fecha IS TRUE THEN 1 ELSE 0 END), 0)::int AS medidores_actualizados_en_fecha,
        COALESCE(SUM(CASE WHEN mra.medidor_en_rango IS TRUE THEN 1 ELSE 0 END), 0)::int AS medidores_actualizados_en_rango,

        -- Cobertura de Ubicacion de Ruta
        COALESCE(SUM(CASE WHEN a.ubicacion_ruta IS NOT NULL THEN 1 ELSE 0 END), 0)::int AS con_ubicacion_ruta,
        COALESCE(SUM(CASE WHEN a.ubicacion_ruta IS NULL THEN 1 ELSE 0 END), 0)::int AS sin_ubicacion_ruta,
        COALESCE(ROUND(AVG(CASE WHEN a.ubicacion_ruta IS NOT NULL THEN 1 ELSE 0 END) * 100, 1), 0)::float AS porcentaje_ubicacion_ruta,

        -- Avance por Fecha en Acometida (total, nuevos vs modificados)
        COALESCE(SUM(CASE WHEN a.updated_at >= p.ref_inicio_ts AND a.updated_at < p.ref_fin_ts THEN 1 ELSE 0 END), 0)::int AS acometidas_en_fecha,
        COALESCE(SUM(CASE WHEN a.updated_at >= p.rango_inicio_ts AND a.updated_at < p.rango_fin_ts THEN 1 ELSE 0 END), 0)::int AS acometidas_en_rango,
        COALESCE(SUM(CASE WHEN a.created_at >= p.ref_inicio_ts AND a.created_at < p.ref_fin_ts THEN 1 ELSE 0 END), 0)::int AS acometidas_nuevos_en_fecha,
        COALESCE(SUM(CASE WHEN a.updated_at >= p.ref_inicio_ts AND a.updated_at < p.ref_fin_ts AND a.updated_at > a.created_at + INTERVAL '1 second' THEN 1 ELSE 0 END), 0)::int AS acometidas_modificados_en_fecha,
        COALESCE(SUM(CASE WHEN a.created_at >= p.rango_inicio_ts AND a.created_at < p.rango_fin_ts THEN 1 ELSE 0 END), 0)::int AS acometidas_nuevos_en_rango,
        COALESCE(SUM(CASE WHEN a.updated_at >= p.rango_inicio_ts AND a.updated_at < p.rango_fin_ts AND a.updated_at > a.created_at + INTERVAL '1 second' THEN 1 ELSE 0 END), 0)::int AS acometidas_modificados_en_rango,

        COALESCE(SUM(CASE WHEN a.coordenadas IS NOT NULL AND a.fecha_geolocalizacion IS NOT NULL AND a.fecha_geolocalizacion >= p.ref_inicio_local AND a.fecha_geolocalizacion < p.ref_fin_local THEN 1 ELSE 0 END), 0)::int AS geolocalizaciones_en_fecha,
        COALESCE(SUM(CASE WHEN a.coordenadas IS NOT NULL AND a.fecha_geolocalizacion IS NOT NULL AND a.fecha_geolocalizacion >= p.rango_inicio_local AND a.fecha_geolocalizacion < p.rango_fin_local THEN 1 ELSE 0 END), 0)::int AS geolocalizaciones_en_rango,
        COALESCE(SUM(CASE WHEN a.tiene_fachada IS TRUE AND a.updated_at >= p.ref_inicio_ts AND a.updated_at < p.ref_fin_ts THEN 1 ELSE 0 END), 0)::int AS con_fachada_en_fecha,
        COALESCE(SUM(CASE WHEN a.tiene_fachada IS TRUE AND a.updated_at >= p.rango_inicio_ts AND a.updated_at < p.rango_fin_ts THEN 1 ELSE 0 END), 0)::int AS con_fachada_en_rango,
        MAX(a.updated_at) AS ultima_actualizacion_acometida
    FROM acometida_filtrada a
    LEFT JOIN public.cat_estados_acometida est ON a.estado_id = est.id_estado
    LEFT JOIN cte_medidores_acumulado mac ON mac.acometida_id = a.acometida_id
    LEFT JOIN cte_medidores_resumen_acometida mra ON mra.acometida_id = a.acometida_id
    CROSS JOIN params p
),
cte_ultima_actualizacion_contacto AS (
    SELECT
        ${buildLatestClientContactTimestampExpr('public.ciudadano', 'ciudadano_id')} AS ultima_ciudadano,
        ${buildLatestClientContactTimestampExpr('public.empresa', 'cliente_id')} AS ultima_empresa
),
cte_metricas_ciudadano AS (
    SELECT
        COUNT(*)::int AS total,
        COALESCE(SUM(CASE
            WHEN (ci.updated_at IS NOT NULL AND ci.updated_at >= p.ref_inicio_local AND ci.updated_at < p.ref_fin_local)
              OR cc.max_contacto_en_fecha IS NOT NULL
            THEN 1 ELSE 0
        END), 0)::int AS en_fecha,
        COALESCE(SUM(CASE
            WHEN (ci.updated_at IS NOT NULL AND ci.updated_at >= p.rango_inicio_local AND ci.updated_at < p.rango_fin_local)
              OR cc.max_contacto_en_rango IS NOT NULL
            THEN 1 ELSE 0
        END), 0)::int AS en_rango,
        COALESCE(SUM(CASE
            WHEN ci.created_at >= p.ref_inicio_ts AND ci.created_at < p.ref_fin_ts
            THEN 1 ELSE 0
        END), 0)::int AS nuevos_en_fecha,
        COALESCE(SUM(CASE
            WHEN (
                ci.updated_at IS NOT NULL
                AND ci.updated_at >= p.ref_inicio_local
                AND ci.updated_at < p.ref_fin_local
                AND ci.updated_at > (ci.created_at AT TIME ZONE '${DASHBOARD_TIMEZONE}') + INTERVAL '1 second'
            )
            OR (
                cc.max_contacto_en_fecha IS NOT NULL
                AND cc.max_contacto_en_fecha > ci.created_at + INTERVAL '1 second'
            )
            THEN 1 ELSE 0
        END), 0)::int AS modificados_en_fecha,
        COALESCE(SUM(CASE
            WHEN ci.created_at >= p.rango_inicio_ts AND ci.created_at < p.rango_fin_ts
            THEN 1 ELSE 0
        END), 0)::int AS nuevos_en_rango,
        COALESCE(SUM(CASE
            WHEN (
                ci.updated_at IS NOT NULL
                AND ci.updated_at >= p.rango_inicio_local
                AND ci.updated_at < p.rango_fin_local
                AND ci.updated_at > (ci.created_at AT TIME ZONE '${DASHBOARD_TIMEZONE}') + INTERVAL '1 second'
            )
            OR (
                cc.max_contacto_en_rango IS NOT NULL
                AND cc.max_contacto_en_rango > ci.created_at + INTERVAL '1 second'
            )
            THEN 1 ELSE 0
        END), 0)::int AS modificados_en_rango,
        GREATEST(
            (MAX(ci.updated_at) AT TIME ZONE '${DASHBOARD_TIMEZONE}'),
            MAX(uac.ultima_ciudadano)
        ) AS ultima_actualizacion
    FROM public.ciudadano ci
    LEFT JOIN cte_contacto_resumen_cliente cc ON cc.cliente_id = ci.ciudadano_id
    CROSS JOIN params p
    CROSS JOIN cte_ultima_actualizacion_contacto uac
    WHERE (p.filtro_sector IS NULL AND p.filtro_zona_id IS NULL)
       OR EXISTS (
            SELECT 1
            FROM cte_clientes_en_alcance ca
            WHERE ca.cliente_id = ci.ciudadano_id
          )
),
cte_metricas_empresa AS (
    SELECT
        COUNT(*)::int AS total,
        COALESCE(SUM(CASE
            WHEN (e.updated_at >= p.ref_inicio_ts AND e.updated_at < p.ref_fin_ts)
              OR cc.max_contacto_en_fecha IS NOT NULL
            THEN 1 ELSE 0
        END), 0)::int AS en_fecha,
        COALESCE(SUM(CASE
            WHEN (e.updated_at >= p.rango_inicio_ts AND e.updated_at < p.rango_fin_ts)
              OR cc.max_contacto_en_rango IS NOT NULL
            THEN 1 ELSE 0
        END), 0)::int AS en_rango,
        COALESCE(SUM(CASE
            WHEN e.created_at >= p.ref_inicio_ts AND e.created_at < p.ref_fin_ts
            THEN 1 ELSE 0
        END), 0)::int AS nuevos_en_fecha,
        COALESCE(SUM(CASE
            WHEN (
                e.updated_at >= p.ref_inicio_ts
                AND e.updated_at < p.ref_fin_ts
                AND e.updated_at > e.created_at + INTERVAL '1 second'
            )
            OR (
                cc.max_contacto_en_fecha IS NOT NULL
                AND cc.max_contacto_en_fecha > e.created_at + INTERVAL '1 second'
            )
            THEN 1 ELSE 0
        END), 0)::int AS modificados_en_fecha,
        COALESCE(SUM(CASE
            WHEN e.created_at >= p.rango_inicio_ts AND e.created_at < p.rango_fin_ts
            THEN 1 ELSE 0
        END), 0)::int AS nuevos_en_rango,
        COALESCE(SUM(CASE
            WHEN (
                e.updated_at >= p.rango_inicio_ts
                AND e.updated_at < p.rango_fin_ts
                AND e.updated_at > e.created_at + INTERVAL '1 second'
            )
            OR (
                cc.max_contacto_en_rango IS NOT NULL
                AND cc.max_contacto_en_rango > e.created_at + INTERVAL '1 second'
            )
            THEN 1 ELSE 0
        END), 0)::int AS modificados_en_rango,
        GREATEST(
            MAX(e.updated_at),
            MAX(uac.ultima_empresa)
        ) AS ultima_actualizacion
    FROM public.empresa e
    LEFT JOIN cte_contacto_resumen_cliente cc ON cc.cliente_id = e.cliente_id
    CROSS JOIN params p
    CROSS JOIN cte_ultima_actualizacion_contacto uac
    WHERE (p.filtro_sector IS NULL AND p.filtro_zona_id IS NULL)
       OR EXISTS (
            SELECT 1
            FROM cte_clientes_en_alcance ca
            WHERE ca.cliente_id = e.cliente_id
          )
),
cte_metricas_predio AS (
    SELECT
        COUNT(*)::int AS total,
        COALESCE(SUM(CASE WHEN pr.updated_at IS NOT NULL AND pr.updated_at >= p.ref_inicio_local AND pr.updated_at < p.ref_fin_local THEN 1 ELSE 0 END), 0)::int AS en_fecha,
        COALESCE(SUM(CASE WHEN pr.updated_at IS NOT NULL AND pr.updated_at >= p.rango_inicio_local AND pr.updated_at < p.rango_fin_local THEN 1 ELSE 0 END), 0)::int AS en_rango,
        COALESCE(SUM(CASE WHEN pr.created_at >= p.ref_inicio_local AND pr.created_at < p.ref_fin_local THEN 1 ELSE 0 END), 0)::int AS nuevos_en_fecha,
        COALESCE(SUM(CASE WHEN pr.updated_at IS NOT NULL AND pr.updated_at >= p.ref_inicio_local AND pr.updated_at < p.ref_fin_local AND pr.updated_at > pr.created_at + INTERVAL '1 second' THEN 1 ELSE 0 END), 0)::int AS modificados_en_fecha,
        COALESCE(SUM(CASE WHEN pr.created_at >= p.rango_inicio_local AND pr.created_at < p.rango_fin_local THEN 1 ELSE 0 END), 0)::int AS nuevos_en_rango,
        COALESCE(SUM(CASE WHEN pr.updated_at IS NOT NULL AND pr.updated_at >= p.rango_inicio_local AND pr.updated_at < p.rango_fin_local AND pr.updated_at > pr.created_at + INTERVAL '1 second' THEN 1 ELSE 0 END), 0)::int AS modificados_en_rango,
        MAX(pr.updated_at) AS ultima_actualizacion
    FROM public.predio pr
    CROSS JOIN params p
    WHERE (p.filtro_sector IS NULL AND p.filtro_zona_id IS NULL)
       OR pr.clave_catastral IN (
            SELECT predio_clave_catastral
            FROM acometida_filtrada
            WHERE predio_clave_catastral IS NOT NULL
          )
),
cte_diario_acometida AS (
    SELECT
        (a.updated_at AT TIME ZONE '${DASHBOARD_TIMEZONE}')::date AS fecha,
        COUNT(*)::int AS acometidas,
        COUNT(*) FILTER (WHERE a.tiene_fachada IS TRUE)::int AS con_fachada
    FROM acometida_filtrada a
    CROSS JOIN params p
    WHERE a.updated_at >= p.hist_inicio_ts
      AND a.updated_at < p.hist_fin_ts
    GROUP BY 1
),
cte_diario_medidores AS (
    SELECT
        u.fecha,
        COUNT(*)::int AS medidores_actualizados
    FROM (
        SELECT DISTINCT
            me.acometida_id,
            (me.fecha_evento AT TIME ZONE '${DASHBOARD_TIMEZONE}')::date AS fecha
        FROM cte_medidores_eventos_ventana me
        CROSS JOIN params p
        WHERE me.fecha_evento >= p.hist_inicio_ts
          AND me.fecha_evento < p.hist_fin_ts
    ) u
    GROUP BY 1
),
cte_diario_ciudadano AS (
    SELECT
        u.fecha,
        COUNT(*)::int AS ciudadanos
    FROM (
        SELECT
            ci.ciudadano_id AS cliente_id,
            ci.updated_at::date AS fecha
        FROM public.ciudadano ci
        CROSS JOIN params p
        WHERE ci.updated_at IS NOT NULL
          AND ci.updated_at >= p.hist_inicio_local
          AND ci.updated_at < p.hist_fin_local
          AND (
              (p.filtro_sector IS NULL AND p.filtro_zona_id IS NULL)
              OR EXISTS (
                  SELECT 1
                  FROM cte_clientes_en_alcance ca
                  WHERE ca.cliente_id = ci.ciudadano_id
              )
          )

        UNION

        SELECT
            ci.ciudadano_id AS cliente_id,
            (cv.fecha_evento AT TIME ZONE '${DASHBOARD_TIMEZONE}')::date AS fecha
        FROM cte_contactos_ventana cv
        JOIN public.ciudadano ci ON ci.ciudadano_id = cv.cliente_id
        CROSS JOIN params p
        WHERE cv.fecha_evento >= p.hist_inicio_ts
          AND cv.fecha_evento < p.hist_fin_ts
    ) u
    GROUP BY 1
),
cte_diario_empresa AS (
    SELECT
        u.fecha,
        COUNT(*)::int AS empresas
    FROM (
        SELECT
            e.empresa_id,
            (e.updated_at AT TIME ZONE '${DASHBOARD_TIMEZONE}')::date AS fecha
        FROM public.empresa e
        CROSS JOIN params p
        WHERE e.updated_at >= p.hist_inicio_ts
          AND e.updated_at < p.hist_fin_ts
          AND (
              (p.filtro_sector IS NULL AND p.filtro_zona_id IS NULL)
              OR EXISTS (
                  SELECT 1
                  FROM cte_clientes_en_alcance ca
                  WHERE ca.cliente_id = e.cliente_id
              )
          )

        UNION

        SELECT
            e.empresa_id,
            (cv.fecha_evento AT TIME ZONE '${DASHBOARD_TIMEZONE}')::date AS fecha
        FROM cte_contactos_ventana cv
        JOIN public.empresa e ON e.cliente_id = cv.cliente_id
        CROSS JOIN params p
        WHERE cv.fecha_evento >= p.hist_inicio_ts
          AND cv.fecha_evento < p.hist_fin_ts
    ) u
    GROUP BY 1
),
cte_diario_predio AS (
    SELECT
        pr.updated_at::date AS fecha,
        COUNT(*)::int AS predios
    FROM public.predio pr
    CROSS JOIN params p
    WHERE pr.updated_at IS NOT NULL
      AND pr.updated_at >= p.hist_inicio_local
      AND pr.updated_at < p.hist_fin_local
      AND (
        (p.filtro_sector IS NULL AND p.filtro_zona_id IS NULL)
        OR pr.clave_catastral IN (
            SELECT predio_clave_catastral
            FROM acometida_filtrada
            WHERE predio_clave_catastral IS NOT NULL
          )
      )
    GROUP BY 1
),
cte_fechas_activas AS (
    SELECT fecha FROM cte_diario_acometida
    UNION
    SELECT fecha FROM cte_diario_medidores
    UNION
    SELECT fecha FROM cte_diario_ciudadano
    UNION
    SELECT fecha FROM cte_diario_empresa
    UNION
    SELECT fecha FROM cte_diario_predio
),
cte_serie_diaria AS (
    SELECT
        f.fecha::text AS fecha,
        COALESCE(da.acometidas, 0)::int AS acometidas,
        COALESCE(dc.ciudadanos, 0)::int AS ciudadanos,
        COALESCE(de.empresas, 0)::int AS empresas,
        COALESCE(dp.predios, 0)::int AS predios,
        COALESCE(dm.medidores_actualizados, 0)::int AS "medidoresActualizados",
        COALESCE(da.con_fachada, 0)::int AS "conFachada",
        (
            COALESCE(da.acometidas, 0)
            + COALESCE(dc.ciudadanos, 0)
            + COALESCE(de.empresas, 0)
            + COALESCE(dp.predios, 0)
        )::int AS total
    FROM cte_fechas_activas f
    LEFT JOIN cte_diario_acometida da ON da.fecha = f.fecha
    LEFT JOIN cte_diario_medidores dm ON dm.fecha = f.fecha
    LEFT JOIN cte_diario_ciudadano dc ON dc.fecha = f.fecha
    LEFT JOIN cte_diario_empresa de ON de.fecha = f.fecha
    LEFT JOIN cte_diario_predio dp ON dp.fecha = f.fecha
    ORDER BY f.fecha ASC
),
cte_instalaciones_recientes AS (
    SELECT
        coordenadas,
        fecha_instalacion AS fecha
    FROM acometida_filtrada
    WHERE fecha_instalacion >= date_trunc('year', now())
      AND coordenadas IS NOT NULL
    LIMIT 100
),
cte_curva_crecimiento AS (
    SELECT
        to_char(fecha_instalacion, 'YYYY-MM') AS mes,
        COUNT(*)::int AS nuevas_acometidas
    FROM acometida_filtrada
    WHERE fecha_instalacion IS NOT NULL
      AND fecha_instalacion >= now() - INTERVAL '12 months'
    GROUP BY 1
    ORDER BY 1 ASC
),
cte_embudo AS (
    SELECT
        COUNT(*)::int AS total_acometidas,
        COALESCE(SUM(CASE WHEN a.predio_clave_catastral IS NOT NULL THEN 1 ELSE 0 END), 0)::int AS con_predio,
        COALESCE(SUM(da.cliente_actualizado::int), 0)::int AS con_cliente,
        COALESCE(SUM(da.actualizacion_completa::int), 0)::int AS completa
    FROM acometida_filtrada a
    JOIN data_avance da ON a.acometida_id = da.acometida_id
),
cte_por_sectores AS (
    SELECT
        a.sector,
        COUNT(*)::int AS total,
        COALESCE(SUM(CASE WHEN da.actualizacion_completa THEN 1 ELSE 0 END), 0)::int AS "totalActualizadas",
        COALESCE(SUM(CASE WHEN NOT da.actualizacion_completa THEN 1 ELSE 0 END), 0)::int AS pendientes,
        COALESCE(ROUND(AVG(da.actualizacion_completa::int) * 100, 1), 0)::float AS porcentaje,
        COALESCE(SUM(CASE WHEN NOT da.acometida_actualizada THEN 1 ELSE 0 END), 0)::int AS "sinGeolocalizacion",
        COALESCE(SUM(CASE WHEN NOT da.predio_actualizado THEN 1 ELSE 0 END), 0)::int AS "sinPredio",
        COALESCE(SUM(CASE WHEN NOT da.cliente_actualizado THEN 1 ELSE 0 END), 0)::int AS "sinCliente",
        COALESCE(SUM(CASE WHEN a.tiene_fachada IS TRUE THEN 1 ELSE 0 END), 0)::int AS "conFachada",
        COALESCE(SUM(CASE WHEN a.tiene_fachada IS NOT TRUE THEN 1 ELSE 0 END), 0)::int AS "sinFachada",
        COALESCE(ROUND(AVG(CASE WHEN a.tiene_fachada IS TRUE THEN 1 ELSE 0 END) * 100, 1), 0)::float AS "porcentajeFachada",
        COALESCE(SUM(CASE WHEN mac.acometida_id IS NOT NULL THEN 1 ELSE 0 END), 0)::int AS "medidoresActualizados",
        COALESCE(SUM(CASE WHEN a.ubicacion_ruta IS NOT NULL THEN 1 ELSE 0 END), 0)::int AS "conUbicacionRuta",
        COALESCE(SUM(CASE WHEN da.modificada_en_fecha THEN 1 ELSE 0 END), 0)::int AS "actualizadasEnFecha",
        COALESCE(SUM(CASE WHEN da.modificada_en_rango THEN 1 ELSE 0 END), 0)::int AS "actualizadasEnRango"
    FROM acometida_filtrada a
    JOIN data_avance da ON a.acometida_id = da.acometida_id
    LEFT JOIN cte_medidores_acumulado mac ON mac.acometida_id = a.acometida_id
    GROUP BY a.sector
    ORDER BY a.sector ASC
)
SELECT jsonb_build_object(
    'resumen', (SELECT to_jsonb(r) FROM cte_resumen r),

    'historico', COALESCE((SELECT jsonb_agg(h) FROM cte_historico h), '[]'::jsonb),

    'distribucion', COALESCE((SELECT jsonb_agg(d) FROM cte_distribucion d), '[]'::jsonb),

    'porZonas', COALESCE((SELECT jsonb_agg(z) FROM cte_por_zonas z), '[]'::jsonb),

    'distribucionTarifas', COALESCE((SELECT jsonb_agg(dt) FROM cte_distribucion_tarifas dt), '[]'::jsonb),

    'coberturaAlcantarillado', (
        SELECT jsonb_build_object(
            'con_alcantarillado', con_alcantarillado,
            'sin_alcantarillado', sin_alcantarillado
        ) FROM cte_metricas_acometida
    ),

    'calidadGps', (
        SELECT jsonb_build_object(
            'precision_promedio', precision_promedio
        ) FROM cte_metricas_acometida
    ),

    'instalacionesRecientesCoords', COALESCE((SELECT jsonb_agg(irc) FROM cte_instalaciones_recientes irc), '[]'::jsonb),

    'curvaCrecimiento', COALESCE((SELECT jsonb_agg(cc) FROM cte_curva_crecimiento cc), '[]'::jsonb),

    'poblacionServida', (
        SELECT jsonb_build_object(
            'total_habitantes', total_habitantes
        ) FROM cte_metricas_acometida
    ),

    'coberturaMedidores', (
        SELECT jsonb_build_object(
            'con_medidor', con_medidor,
            'sin_medidor', sin_medidor
        ) FROM cte_metricas_acometida
    ),

    'estadoRed', (
        SELECT jsonb_build_object(
            'activas', activas,
            'inactivas', inactivas
        ) FROM cte_metricas_acometida
    ),

    'embudo', (
        SELECT jsonb_build_array(
            jsonb_build_object('paso', '1. Total Acometidas', 'total', total_acometidas),
            jsonb_build_object('paso', '2. Con Predio Vinculado', 'total', con_predio),
            jsonb_build_object('paso', '3. Con Cliente Validado', 'total', con_cliente),
            jsonb_build_object('paso', '4. Actualización Completa', 'total', completa)
        ) FROM cte_embudo
    ),

    'porSectores', COALESCE((SELECT jsonb_agg(s) FROM cte_por_sectores s), '[]'::jsonb),

    'coberturaFachadas', (
        SELECT jsonb_build_object(
            'con_fachada', con_fachada,
            'sin_fachada', sin_fachada,
            'porcentaje_fachada', porcentaje_fachada
        ) FROM cte_metricas_acometida
    ),

    'actualizacionMedidores', (
        SELECT jsonb_build_object(
            'actualizados', medidores_actualizados,
            'pendientes', medidores_pendientes,
            'porcentaje_actualizados', porcentaje_medidores_actualizados,
            'actualizados_en_fecha', medidores_actualizados_en_fecha,
            'actualizados_en_rango', medidores_actualizados_en_rango
        ) FROM cte_metricas_acometida
    ),

    'coberturaUbicacionRuta', (
        SELECT jsonb_build_object(
            'con_ubicacion_ruta', con_ubicacion_ruta,
            'sin_ubicacion_ruta', sin_ubicacion_ruta,
            'porcentaje_ubicacion_ruta', porcentaje_ubicacion_ruta
        ) FROM cte_metricas_acometida
    ),

    'distribucionTipoAcometida', COALESCE((SELECT jsonb_agg(ta) FROM cte_distribucion_tipo_acometida ta), '[]'::jsonb),

    'avancePorFecha', jsonb_build_object(
        'filtro', (
            SELECT jsonb_build_object(
                'fechaReferencia', p.fecha_referencia::text,
                'fechaInicio', p.fecha_inicio::text,
                'fechaFin', p.fecha_fin::text,
                'historicoInicio', p.historico_inicio::text,
                'historicoFin', p.historico_fin::text,
                'sector', p.filtro_sector,
                'zonaId', p.filtro_zona_id
            ) FROM params p
        ),
        'enFecha', (
            SELECT jsonb_build_object(
                'acometidas', ma.acometidas_en_fecha,
                'ciudadanos', mc.en_fecha,
                'empresas', me.en_fecha,
                'predios', mp.en_fecha,
                'medidoresActualizados', ma.medidores_actualizados_en_fecha,
                'geolocalizaciones', ma.geolocalizaciones_en_fecha,
                'conFachadaActualizadas', ma.con_fachada_en_fecha,
                'acometidasCompletas', acf.completas_en_fecha,
                'totalRegistrosActualizados', (
                    ma.acometidas_en_fecha + mc.en_fecha + me.en_fecha + mp.en_fecha
                ),
                'desgloseOperacion', jsonb_build_object(
                    'acometida', jsonb_build_object(
                        'nuevos', ma.acometidas_nuevos_en_fecha,
                        'modificados', ma.acometidas_modificados_en_fecha
                    ),
                    'ciudadano', jsonb_build_object(
                        'nuevos', mc.nuevos_en_fecha,
                        'modificados', mc.modificados_en_fecha
                    ),
                    'empresa', jsonb_build_object(
                        'nuevos', me.nuevos_en_fecha,
                        'modificados', me.modificados_en_fecha
                    ),
                    'predio', jsonb_build_object(
                        'nuevos', mp.nuevos_en_fecha,
                        'modificados', mp.modificados_en_fecha
                    )
                )
            )
            FROM cte_metricas_acometida ma
            CROSS JOIN cte_metricas_ciudadano mc
            CROSS JOIN cte_metricas_empresa me
            CROSS JOIN cte_metricas_predio mp
            CROSS JOIN cte_avance_completas_fecha acf
        ),
        'enRango', (
            SELECT jsonb_build_object(
                'acometidas', ma.acometidas_en_rango,
                'ciudadanos', mc.en_rango,
                'empresas', me.en_rango,
                'predios', mp.en_rango,
                'medidoresActualizados', ma.medidores_actualizados_en_rango,
                'geolocalizaciones', ma.geolocalizaciones_en_rango,
                'conFachadaActualizadas', ma.con_fachada_en_rango,
                'acometidasCompletas', acf.completas_en_rango,
                'totalRegistrosActualizados', (
                    ma.acometidas_en_rango + mc.en_rango + me.en_rango + mp.en_rango
                ),
                'desgloseOperacion', jsonb_build_object(
                    'acometida', jsonb_build_object(
                        'nuevos', ma.acometidas_nuevos_en_rango,
                        'modificados', ma.acometidas_modificados_en_rango
                    ),
                    'ciudadano', jsonb_build_object(
                        'nuevos', mc.nuevos_en_rango,
                        'modificados', mc.modificados_en_rango
                    ),
                    'empresa', jsonb_build_object(
                        'nuevos', me.nuevos_en_rango,
                        'modificados', me.modificados_en_rango
                    ),
                    'predio', jsonb_build_object(
                        'nuevos', mp.nuevos_en_rango,
                        'modificados', mp.modificados_en_rango
                    )
                )
            )
            FROM cte_metricas_acometida ma
            CROSS JOIN cte_metricas_ciudadano mc
            CROSS JOIN cte_metricas_empresa me
            CROSS JOIN cte_metricas_predio mp
            CROSS JOIN cte_avance_completas_fecha acf
        ),
        'porTabla', (
            SELECT jsonb_build_object(
                'acometida', jsonb_build_object(
                    'total', ma.total_acometidas,
                    'actualizadosEnFecha', ma.acometidas_en_fecha,
                    'actualizadosEnRango', ma.acometidas_en_rango,
                    'nuevosEnFecha', ma.acometidas_nuevos_en_fecha,
                    'modificadosEnFecha', ma.acometidas_modificados_en_fecha,
                    'nuevosEnRango', ma.acometidas_nuevos_en_rango,
                    'modificadosEnRango', ma.acometidas_modificados_en_rango,
                    'ultimaActualizacion', ma.ultima_actualizacion_acometida
                ),
                'ciudadano', jsonb_build_object(
                    'total', mc.total,
                    'actualizadosEnFecha', mc.en_fecha,
                    'actualizadosEnRango', mc.en_rango,
                    'nuevosEnFecha', mc.nuevos_en_fecha,
                    'modificadosEnFecha', mc.modificados_en_fecha,
                    'nuevosEnRango', mc.nuevos_en_rango,
                    'modificadosEnRango', mc.modificados_en_rango,
                    'ultimaActualizacion', mc.ultima_actualizacion
                ),
                'empresa', jsonb_build_object(
                    'total', me.total,
                    'actualizadosEnFecha', me.en_fecha,
                    'actualizadosEnRango', me.en_rango,
                    'nuevosEnFecha', me.nuevos_en_fecha,
                    'modificadosEnFecha', me.modificados_en_fecha,
                    'nuevosEnRango', me.nuevos_en_rango,
                    'modificadosEnRango', me.modificados_en_rango,
                    'ultimaActualizacion', me.ultima_actualizacion
                ),
                'predio', jsonb_build_object(
                    'total', mp.total,
                    'actualizadosEnFecha', mp.en_fecha,
                    'actualizadosEnRango', mp.en_rango,
                    'nuevosEnFecha', mp.nuevos_en_fecha,
                    'modificadosEnFecha', mp.modificados_en_fecha,
                    'nuevosEnRango', mp.nuevos_en_rango,
                    'modificadosEnRango', mp.modificados_en_rango,
                    'ultimaActualizacion', mp.ultima_actualizacion
                )
            )
            FROM cte_metricas_acometida ma
            CROSS JOIN cte_metricas_ciudadano mc
            CROSS JOIN cte_metricas_empresa me
            CROSS JOIN cte_metricas_predio mp
        ),
        'serieDiaria', COALESCE((SELECT jsonb_agg(sd) FROM cte_serie_diaria sd), '[]'::jsonb)
    )
) AS stats;
`;
