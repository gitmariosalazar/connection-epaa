-- =============================================================================
-- Covering indexes for client contact activity (telefono & correo_electronico)
-- used by the Connections Advancement Dashboard stats & drill-down queries.
--
-- Enables Index-Only Scans on sargable half-open America/Guayaquil date ranges
-- without touching heap pages.
--
-- Safe to run online in PostgreSQL (CONCURRENTLY + IF NOT EXISTS).
-- NOTE: Run outside an explicit BEGIN/COMMIT transaction block.
-- =============================================================================

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_telefono_fecha_evento
  ON public.telefono (GREATEST(created_at, updated_at) DESC, cliente_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_correo_electronico_fecha_evento
  ON public.correo_electronico (GREATEST(created_at, updated_at) DESC, cliente_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_telefono_cliente_fecha_evento
  ON public.telefono (cliente_id, GREATEST(created_at, updated_at) DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_correo_electronico_cliente_fecha_evento
  ON public.correo_electronico (cliente_id, GREATEST(created_at, updated_at) DESC);
