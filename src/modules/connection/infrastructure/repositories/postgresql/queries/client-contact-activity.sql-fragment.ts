/**
 * Shared PostgreSQL SQL fragments for client contact activity (telefono & correo_electronico).
 *
 * Single Responsibility (SOLID / SRP):
 * Centralizes how contact creation/update events on public.telefono and
 * public.correo_electronico are projected as client update activity for both
 * public.ciudadano and public.empresa, using sargable America/Guayaquil
 * half-open timestamptz intervals so PostgreSQL can leverage covering B-Tree indexes.
 *
 * NOTE: Keep zero question-mark characters in all SQL fragments because
 * DatabaseServicePostgreSQL translates question-mark placeholders sequentially.
 */

export const DASHBOARD_TIMEZONE = 'America/Guayaquil';

export interface ContactWindowOptions {
  /** SQL expression for inclusive lower bound (timestamptz) */
  startTsExpr: string;
  /** SQL expression for exclusive upper bound (timestamptz) */
  endTsExpr: string;
  /** Optional extra SQL predicate (already prefixed with AND) applied to telefono (alias t) */
  telefonoExtraPredicate?: string;
  /** Optional extra SQL predicate (already prefixed with AND) applied to correo_electronico (alias ce) */
  correoExtraPredicate?: string;
}

/**
 * Builds a PostgreSQL expression that converts a local date expression in
 * America/Guayaquil into its exact inclusive midnight timestamptz lower bound.
 */
export function buildEcuadorDayStartTs(dateExpr: string): string {
  return `((${dateExpr})::timestamp AT TIME ZONE '${DASHBOARD_TIMEZONE}')`;
}

/**
 * Builds a PostgreSQL expression that converts a local date expression in
 * America/Guayaquil into its exact exclusive next-day midnight timestamptz upper bound.
 */
export function buildEcuadorDayEndExclusiveTs(dateExpr: string): string {
  return `(((${dateExpr}) + 1)::timestamp AT TIME ZONE '${DASHBOARD_TIMEZONE}')`;
}

/**
 * Builds a sargable UNION ALL subquery returning (cliente_id, fecha_evento)
 * for every phone or email created/updated inside [startTsExpr, endTsExpr).
 *
 * Uses GREATEST(created_at, updated_at) to cover both INSERT and UPDATE events
 * and match the covering expression indexes:
 *  - idx_telefono_fecha_evento (GREATEST(created_at, updated_at) DESC, cliente_id)
 *  - idx_correo_electronico_fecha_evento (GREATEST(created_at, updated_at) DESC, cliente_id)
 */
export function buildClientContactEventsSubquery(
  options: ContactWindowOptions,
): string {
  const telefonoExtra = options.telefonoExtraPredicate
    ? `\n      ${options.telefonoExtraPredicate}`
    : '';
  const correoExtra = options.correoExtraPredicate
    ? `\n      ${options.correoExtraPredicate}`
    : '';

  return /*sql*/ `
    SELECT
        t.cliente_id,
        GREATEST(t.created_at, t.updated_at) AS fecha_evento
    FROM public.telefono t
    CROSS JOIN params p
    WHERE GREATEST(t.created_at, t.updated_at) >= ${options.startTsExpr}
      AND GREATEST(t.created_at, t.updated_at) < ${options.endTsExpr}${telefonoExtra}

    UNION ALL

    SELECT
        ce.cliente_id,
        GREATEST(ce.created_at, ce.updated_at) AS fecha_evento
    FROM public.correo_electronico ce
    CROSS JOIN params p
    WHERE GREATEST(ce.created_at, ce.updated_at) >= ${options.startTsExpr}
      AND GREATEST(ce.created_at, ce.updated_at) < ${options.endTsExpr}${correoExtra}`;
}

/**
 * Builds a scalar MAX(GREATEST(created_at, updated_at)) subquery across
 * public.telefono and public.correo_electronico for a specific client entity
 * (public.ciudadano or public.empresa), respecting optional sector/zone scoping.
 */
export function buildLatestClientContactTimestampExpr(
  entityTable: 'public.ciudadano' | 'public.empresa',
  entityJoinColumn: 'ciudadano_id' | 'cliente_id',
): string {
  return /*sql*/ `GREATEST(
            (
                SELECT MAX(GREATEST(t.created_at, t.updated_at))
                FROM public.telefono t
                CROSS JOIN params p
                WHERE EXISTS (
                    SELECT 1
                    FROM ${entityTable} ent
                    WHERE ent.${entityJoinColumn} = t.cliente_id
                )
                  AND (
                      (p.filtro_sector IS NULL AND p.filtro_zona_id IS NULL)
                      OR EXISTS (
                          SELECT 1
                          FROM cte_clientes_en_alcance ca
                          WHERE ca.cliente_id = t.cliente_id
                      )
                  )
            ),
            (
                SELECT MAX(GREATEST(ce.created_at, ce.updated_at))
                FROM public.correo_electronico ce
                CROSS JOIN params p
                WHERE EXISTS (
                    SELECT 1
                    FROM ${entityTable} ent
                    WHERE ent.${entityJoinColumn} = ce.cliente_id
                )
                  AND (
                      (p.filtro_sector IS NULL AND p.filtro_zona_id IS NULL)
                      OR EXISTS (
                          SELECT 1
                          FROM cte_clientes_en_alcance ca
                          WHERE ca.cliente_id = ce.cliente_id
                      )
                  )
            )
        )`;
}
