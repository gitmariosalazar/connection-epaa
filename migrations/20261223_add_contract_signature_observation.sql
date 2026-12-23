-- ============================================================================
-- Migration: 20261223_add_contract_signature_observation.sql
-- Purpose  : Support hybrid contract signature review in Fase 11 so EPAA
--            analysts can observe/return poorly signed customer PDFs back to
--            PENDIENTE with an explicit reason visible in the citizen portal.
-- Safe     : 100% idempotent, zero breaking changes.
-- ============================================================================

ALTER TABLE acometidas.contrato_servicio
  ADD COLUMN IF NOT EXISTS observacion_firma TEXT;

COMMENT ON COLUMN acometidas.contrato_servicio.observacion_firma IS
  'Motivo de observación cuando EPAA devuelve los contratos firmados por el cliente para corrección y nueva carga.';
