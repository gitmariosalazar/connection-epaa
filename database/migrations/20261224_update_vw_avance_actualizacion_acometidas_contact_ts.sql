-- =============================================================================
-- Updates public.vw_avance_actualizacion_acometidas so ultima_modificacion_global
-- also reflects the latest creation/update timestamp on public.telefono and
-- public.correo_electronico for each client.
--
-- Preserves the exact column names, order, and data types of the existing view.
-- =============================================================================

CREATE OR REPLACE VIEW public.vw_avance_actualizacion_acometidas AS
WITH cte_tel_resumen AS (
    SELECT
        t.cliente_id,
        BOOL_OR(t.es_valido = true) AS tiene_telf_valido,
        MAX(GREATEST(t.created_at, t.updated_at)) AS ultima_modificacion_telefono
    FROM public.telefono t
    GROUP BY t.cliente_id
),
cte_correo_resumen AS (
    SELECT
        ce.cliente_id,
        TRUE AS tiene_email,
        MAX(GREATEST(ce.created_at, ce.updated_at)) AS ultima_modificacion_correo
    FROM public.correo_electronico ce
    GROUP BY ce.cliente_id
),
cte_metricas AS (
    SELECT
        a.acometida_id,
        a.zona_id,
        a.cliente_id,
        (a.coordenadas IS NOT NULL) AS acometida_actualizada,
        (
            p.clave_catastral IS NOT NULL
            AND p.area_terreno > 0::numeric
            AND p.coordenadas IS NOT NULL
        ) AS predio_actualizado,
        (
            COALESCE(cr.tiene_email, false)
            AND COALESCE(tr.tiene_telf_valido, false)
        ) AS cliente_actualizado,
        GREATEST(
            a.updated_at,
            p.updated_at::timestamp with time zone,
            c.updated_at,
            tr.ultima_modificacion_telefono,
            cr.ultima_modificacion_correo
        ) AS ultima_modificacion_global
    FROM public.acometida a
    LEFT JOIN public.predio p
        ON a.predio_clave_catastral = p.clave_catastral
    JOIN public.cliente c
        ON a.cliente_id = c.cliente_id
    LEFT JOIN cte_tel_resumen tr
        ON c.cliente_id = tr.cliente_id
    LEFT JOIN cte_correo_resumen cr
        ON c.cliente_id = cr.cliente_id
)
SELECT
    acometida_id,
    zona_id,
    cliente_id,
    acometida_actualizada,
    predio_actualizado,
    cliente_actualizado,
    ultima_modificacion_global,
    (acometida_actualizada AND cliente_actualizado) AS actualizacion_completa
FROM cte_metricas;

COMMENT ON VIEW public.vw_avance_actualizacion_acometidas IS
  'Vista maestra para el dashboard de actualización. Consolida el estado de Predio, Cliente (incluyendo teléfono y correo) y Acometida en un único registro por conexión.';
