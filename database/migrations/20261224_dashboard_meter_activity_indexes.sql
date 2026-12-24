-- =============================================================================
-- Performance indexes for unified meter update activity across
-- public.historial_medidores and public.foto_acometida (tipo_foto = 'MEDIDOR').
--
-- Safe to run online in PostgreSQL (CONCURRENTLY + IF NOT EXISTS).
-- NOTE: Run outside an explicit BEGIN/COMMIT transaction block.
-- =============================================================================

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_historial_medidores_acometida_fecha
  ON public.historial_medidores (id_acometida, GREATEST(created_at, updated_at) DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_historial_medidores_fecha_evento
  ON public.historial_medidores (GREATEST(created_at, updated_at) DESC, id_acometida);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_foto_acometida_medidor_fecha
  ON public.foto_acometida (GREATEST(created_at, updated_at) DESC, acometida_id)
  WHERE tipo_foto = 'MEDIDOR';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_foto_acometida_medidor_acometida
  ON public.foto_acometida (acometida_id)
  WHERE tipo_foto = 'MEDIDOR';
