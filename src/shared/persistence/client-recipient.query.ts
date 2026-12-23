/**
 * Shared Persistence Query — Client Notification Recipient Resolution
 *
 * SRP / DRY: Single source of truth across all `connection` modules for resolving
 * the citizen's portal account (`public.cliente_usuario.cliente_usuario_id`)
 * associated with a `tramites.solicitud`.
 *
 * Hybrid Workflow Rule (Presencial + Online):
 *   - NEVER falls back to `s.id_usuario` because `s.id_usuario` references
 *     `public.usuarios` (the EPAA employee who registered a walk-in solicitud).
 *   - Returns the citizen's `cliente_usuario_id` when they have an active portal
 *     account (whether registered before or after walk-in intake).
 *   - Returns 0 rows (`null`) when the walk-in citizen has not yet created a
 *     portal account, preventing misrouted notifications to EPAA staff.
 */
export const CLIENT_RECIPIENT_BY_SOLICITUD_SQL = `
  SELECT cu.cliente_usuario_id::text AS user_id
  FROM tramites.solicitud s
  INNER JOIN public.cliente_usuario cu
    ON cu.cliente_id = s.id_cliente
   AND cu.deleted_at IS NULL
  WHERE s.id_solicitud = $1
  ORDER BY cu.is_active DESC, cu.created_at DESC
  LIMIT 1
`;

export const CLIENT_RECIPIENT_BY_CLIENT_OR_USER_SQL = `
  SELECT cu.cliente_usuario_id::text AS user_id
  FROM public.cliente_usuario cu
  WHERE cu.deleted_at IS NULL
    AND (cu.cliente_id = $1 OR cu.cliente_usuario_id::text = $2)
  ORDER BY
    CASE WHEN cu.cliente_usuario_id::text = $2 THEN 0 ELSE 1 END,
    cu.is_active DESC,
    cu.created_at DESC
  LIMIT 1
`;
