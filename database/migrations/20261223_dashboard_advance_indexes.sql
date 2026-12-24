-- =============================================================================
-- Performance indexes for Connections Advancement Dashboard date & facade queries
-- Safe to run online in PostgreSQL (CONCURRENTLY + IF NOT EXISTS)
-- =============================================================================

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_acometida_updated_at
  ON public.acometida (updated_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_acometida_fecha_actualizacion_medidor
  ON public.acometida (fecha_actualizacion_medidor DESC)
  WHERE fecha_actualizacion_medidor IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_acometida_tiene_fachada_sector
  ON public.acometida (sector, tiene_fachada);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_acometida_zona_sector
  ON public.acometida (zona_id, sector);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ciudadano_updated_at
  ON public.ciudadano (updated_at DESC)
  WHERE updated_at IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_empresa_updated_at
  ON public.empresa (updated_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_predio_updated_at
  ON public.predio (updated_at DESC)
  WHERE updated_at IS NOT NULL;
