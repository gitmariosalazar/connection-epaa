import {
  DASHBOARD_TIMEZONE,
  buildClientContactEventsSubquery,
  buildEcuadorDayEndExclusiveTs,
  buildEcuadorDayStartTs,
} from './client-contact-activity.sql-fragment';
import { buildAcometidaMeterUpdatedExpr } from './meter-update-activity.sql-fragment';

/**
 * Parameterized PostgreSQL drill-down query for records updated within a date range
 * across acometida, ciudadano, empresa, and predio tables.
 *
 * Includes client contact activity from public.telefono and public.correo_electronico:
 * creating or updating a phone or email surfaces the owning ciudadano or empresa
 * once (deduplicated by primary key) using the latest in-range effective timestamp.
 *
 * Performance strategy:
 *  - Uses sargable half-open timestamp intervals in all 6 tables so PostgreSQL
 *    executes pure Index / Index-Only Scans without sequential scans.
 *  - Separates candidate ID resolution (ciudadanos_candidatos / empresas_candidatas)
 *    using UNION of indexed scans before primary-key lookups.
 *  - Short-circuits contact scanning when entityFilter excludes clients or facadeFilter != 'all'.
 *
 * Parameters:
 *  $1::date - startDate     (YYYY-MM-DD, America/Guayaquil)
 *  $2::date - endDate       (YYYY-MM-DD, America/Guayaquil)
 *  $3::text - entityFilter  ('all' | 'acometida' | 'ciudadano' | 'empresa' | 'predio')
 *  $4::int  - sector        (optional integer, nullable)
 *  $5::text - facadeFilter  ('all' | 'yes' | 'no')
 *  $6::text - searchPattern (optional ILIKE pattern, nullable)
 *  $7::int  - limit
 *  $8::int  - offset
 *
 * NOTE: Keep zero question-mark characters in this SQL string.
 */
export const DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY = /*sql*/ `
WITH params AS (
    SELECT
        $1::date AS fecha_inicio,
        $2::date AS fecha_fin,
        $3::text AS entity_filter,
        $4::int AS filtro_sector,
        $5::text AS facade_filter,
        $6::text AS search_pattern,
        ${buildEcuadorDayStartTs('$1::date')} AS rango_inicio_ts,
        ${buildEcuadorDayEndExclusiveTs('$2::date')} AS rango_fin_ts,
        $1::date::timestamp AS rango_inicio_local,
        ($2::date + 1)::timestamp AS rango_fin_local
),
contactos_en_rango AS (
    SELECT
        c.cliente_id,
        MAX(c.fecha_evento) AS max_contacto_updated_at
    FROM (${buildClientContactEventsSubquery({
      startTsExpr: 'p.rango_inicio_ts',
      endTsExpr: 'p.rango_fin_ts',
      telefonoExtraPredicate: `AND p.entity_filter IN ('all', 'ciudadano', 'empresa')
      AND p.facade_filter = 'all'`,
      correoExtraPredicate: `AND p.entity_filter IN ('all', 'ciudadano', 'empresa')
      AND p.facade_filter = 'all'`,
    })}
    ) c
    GROUP BY c.cliente_id
),
ciudadanos_candidatos AS (
    SELECT ci.ciudadano_id
    FROM public.ciudadano ci
    CROSS JOIN params p
    WHERE p.entity_filter IN ('all', 'ciudadano')
      AND p.facade_filter = 'all'
      AND ci.updated_at IS NOT NULL
      AND ci.updated_at >= p.rango_inicio_local
      AND ci.updated_at < p.rango_fin_local

    UNION

    SELECT cr.cliente_id AS ciudadano_id
    FROM contactos_en_rango cr
    CROSS JOIN params p
    WHERE p.entity_filter IN ('all', 'ciudadano')
      AND p.facade_filter = 'all'
),
empresas_candidatas AS (
    SELECT e.empresa_id
    FROM public.empresa e
    CROSS JOIN params p
    WHERE p.entity_filter IN ('all', 'empresa')
      AND p.facade_filter = 'all'
      AND e.updated_at >= p.rango_inicio_ts
      AND e.updated_at < p.rango_fin_ts

    UNION

    SELECT e.empresa_id
    FROM contactos_en_rango cr
    JOIN public.empresa e ON e.cliente_id = cr.cliente_id
    CROSS JOIN params p
    WHERE p.entity_filter IN ('all', 'empresa')
      AND p.facade_filter = 'all'
),
unified_records AS (
    -- 1. ACOMETIDA
    SELECT
        'acometida'::text AS entity,
        a.acometida_id::text AS record_id,
        a.clave_catastral::text AS cadastral_key,
        a.cliente_id::text AS client_id,
        COALESCE(
            NULLIF(TRIM(CONCAT(ci.nombres, ' ', ci.apellidos)), ''),
            NULLIF(TRIM(e.razon_social), ''),
            NULLIF(TRIM(e.nombre_comercial), ''),
            a.cliente_id
        )::text AS display_name,
        a.direccion::text AS address,
        a.sector::int AS sector,
        a.zona_id::int AS zone_id,
        a.numero_medidor::text AS meter_number,
        COALESCE(a.tiene_fachada, false) AS has_facade,
        ${buildAcometidaMeterUpdatedExpr('a')} AS meter_updated,
        (a.ubicacion_ruta IS NOT NULL) AS has_route_location,
        CASE
            WHEN a.updated_at > a.created_at + INTERVAL '1 second' THEN 'ACTUALIZADO'
            ELSE 'CREADO'
        END::text AS operation_type,
        a.updated_at AS updated_at
    FROM public.acometida a
    LEFT JOIN public.ciudadano ci ON ci.ciudadano_id = a.cliente_id
    LEFT JOIN public.empresa e ON e.cliente_id = a.cliente_id
    CROSS JOIN params p
    WHERE p.entity_filter IN ('all', 'acometida')
      AND a.updated_at >= p.rango_inicio_ts
      AND a.updated_at < p.rango_fin_ts
      AND (p.filtro_sector IS NULL OR a.sector = p.filtro_sector)
      AND (
          p.facade_filter = 'all'
          OR (p.facade_filter = 'yes' AND a.tiene_fachada IS TRUE)
          OR (p.facade_filter = 'no' AND a.tiene_fachada IS NOT TRUE)
      )
      AND (
          p.search_pattern IS NULL
          OR a.acometida_id ILIKE p.search_pattern
          OR a.clave_catastral ILIKE p.search_pattern
          OR a.cliente_id ILIKE p.search_pattern
          OR COALESCE(a.direccion, '') ILIKE p.search_pattern
          OR COALESCE(a.numero_medidor, '') ILIKE p.search_pattern
          OR COALESCE(CONCAT(ci.nombres, ' ', ci.apellidos), '') ILIKE p.search_pattern
          OR COALESCE(e.razon_social, '') ILIKE p.search_pattern
      )

    UNION ALL

    -- 2. CIUDADANO (incluye creacion/actualizacion de telefono o correo_electronico)
    SELECT
        'ciudadano'::text AS entity,
        ci.ciudadano_id::text AS record_id,
        NULL::text AS cadastral_key,
        ci.ciudadano_id::text AS client_id,
        COALESCE(NULLIF(TRIM(CONCAT(ci.nombres, ' ', ci.apellidos)), ''), ci.ciudadano_id)::text AS display_name,
        ci.direccion::text AS address,
        NULL::int AS sector,
        NULL::int AS zone_id,
        NULL::text AS meter_number,
        NULL::boolean AS has_facade,
        NULL::boolean AS meter_updated,
        NULL::boolean AS has_route_location,
        CASE
            WHEN eff.effective_updated_at > ci.created_at + INTERVAL '1 second' THEN 'ACTUALIZADO'
            ELSE 'CREADO'
        END::text AS operation_type,
        eff.effective_updated_at AS updated_at
    FROM ciudadanos_candidatos cand
    JOIN public.ciudadano ci ON ci.ciudadano_id = cand.ciudadano_id
    LEFT JOIN contactos_en_rango cr ON cr.cliente_id = ci.ciudadano_id
    CROSS JOIN params p
    CROSS JOIN LATERAL (
        SELECT GREATEST(
            CASE
                WHEN ci.updated_at IS NOT NULL
                 AND ci.updated_at >= p.rango_inicio_local
                 AND ci.updated_at < p.rango_fin_local
                THEN (ci.updated_at AT TIME ZONE '${DASHBOARD_TIMEZONE}')
                ELSE NULL
            END,
            cr.max_contacto_updated_at
        ) AS effective_updated_at
    ) eff
    WHERE (
          p.filtro_sector IS NULL
          OR EXISTS (
              SELECT 1
              FROM public.acometida a
              WHERE a.cliente_id = ci.ciudadano_id
                AND a.sector = p.filtro_sector
          )
      )
      AND (
          p.search_pattern IS NULL
          OR ci.ciudadano_id ILIKE p.search_pattern
          OR COALESCE(ci.nombres, '') ILIKE p.search_pattern
          OR COALESCE(ci.apellidos, '') ILIKE p.search_pattern
          OR COALESCE(ci.direccion, '') ILIKE p.search_pattern
      )

    UNION ALL

    -- 3. EMPRESA (incluye creacion/actualizacion de telefono o correo_electronico)
    SELECT
        'empresa'::text AS entity,
        COALESCE(e.ruc, e.cliente_id)::text AS record_id,
        NULL::text AS cadastral_key,
        e.cliente_id::text AS client_id,
        COALESCE(NULLIF(TRIM(e.razon_social), ''), NULLIF(TRIM(e.nombre_comercial), ''), e.cliente_id)::text AS display_name,
        e.direccion::text AS address,
        NULL::int AS sector,
        NULL::int AS zone_id,
        NULL::text AS meter_number,
        NULL::boolean AS has_facade,
        NULL::boolean AS meter_updated,
        NULL::boolean AS has_route_location,
        CASE
            WHEN eff.effective_updated_at > e.created_at + INTERVAL '1 second' THEN 'ACTUALIZADO'
            ELSE 'CREADO'
        END::text AS operation_type,
        eff.effective_updated_at AS updated_at
    FROM empresas_candidatas cand
    JOIN public.empresa e ON e.empresa_id = cand.empresa_id
    LEFT JOIN contactos_en_rango cr ON cr.cliente_id = e.cliente_id
    CROSS JOIN params p
    CROSS JOIN LATERAL (
        SELECT GREATEST(
            CASE
                WHEN e.updated_at >= p.rango_inicio_ts
                 AND e.updated_at < p.rango_fin_ts
                THEN e.updated_at
                ELSE NULL
            END,
            cr.max_contacto_updated_at
        ) AS effective_updated_at
    ) eff
    WHERE (
          p.filtro_sector IS NULL
          OR EXISTS (
              SELECT 1
              FROM public.acometida a
              WHERE a.cliente_id = e.cliente_id
                AND a.sector = p.filtro_sector
          )
      )
      AND (
          p.search_pattern IS NULL
          OR COALESCE(e.ruc, '') ILIKE p.search_pattern
          OR e.cliente_id ILIKE p.search_pattern
          OR COALESCE(e.razon_social, '') ILIKE p.search_pattern
          OR COALESCE(e.nombre_comercial, '') ILIKE p.search_pattern
          OR COALESCE(e.direccion, '') ILIKE p.search_pattern
      )

    UNION ALL

    -- 4. PREDIO
    SELECT
        'predio'::text AS entity,
        pr.predio_id::text AS record_id,
        pr.clave_catastral::text AS cadastral_key,
        pr.cliente_id::text AS client_id,
        COALESCE(pr.clave_catastral, pr.cliente_id)::text AS display_name,
        pr.direccion::text AS address,
        CASE WHEN pr.sector ~ '^[0-9]+$' THEN pr.sector::int ELSE NULL END AS sector,
        NULL::int AS zone_id,
        NULL::text AS meter_number,
        NULL::boolean AS has_facade,
        NULL::boolean AS meter_updated,
        NULL::boolean AS has_route_location,
        CASE
            WHEN pr.updated_at > pr.created_at + INTERVAL '1 second' THEN 'ACTUALIZADO'
            ELSE 'CREADO'
        END::text AS operation_type,
        (pr.updated_at AT TIME ZONE '${DASHBOARD_TIMEZONE}') AS updated_at
    FROM public.predio pr
    CROSS JOIN params p
    WHERE p.entity_filter IN ('all', 'predio')
      AND p.facade_filter = 'all'
      AND pr.updated_at IS NOT NULL
      AND pr.updated_at >= p.rango_inicio_local
      AND pr.updated_at < p.rango_fin_local
      AND (
          p.filtro_sector IS NULL
          OR pr.sector = p.filtro_sector::text
      )
      AND (
          p.search_pattern IS NULL
          OR COALESCE(pr.clave_catastral, '') ILIKE p.search_pattern
          OR pr.cliente_id ILIKE p.search_pattern
          OR COALESCE(pr.direccion, '') ILIKE p.search_pattern
      )
)
SELECT
    entity,
    record_id,
    cadastral_key,
    client_id,
    display_name,
    address,
    sector,
    zone_id,
    meter_number,
    has_facade,
    meter_updated,
    has_route_location,
    operation_type,
    updated_at,
    COUNT(*) OVER()::int AS total_count
FROM unified_records
ORDER BY updated_at DESC, entity ASC, record_id ASC
LIMIT $7::int OFFSET $8::int;
`;
