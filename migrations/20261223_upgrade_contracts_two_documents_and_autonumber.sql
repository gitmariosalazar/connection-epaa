-- Migration: Automatic sequential contract numbering + Dual contract documents
-- (Contrato de Agua Potable EPAA-AA-FCO-07 & Contrato de Canalización EPAA-AA-FCO-08)
-- Idempotent DDL + catalog seed for documents-service.

-- 1. Atomic sequence for official contract numbering (CTR-EPAA-YYYY-NNNNNN)
CREATE SEQUENCE IF NOT EXISTS acometidas.seq_contrato_servicio_numero
  START WITH 1
  INCREMENT BY 1
  NO MINVALUE
  NO MAXVALUE
  CACHE 1;

-- Synchronize sequence above any existing contracts so there are never collisions
SELECT setval(
  'acometidas.seq_contrato_servicio_numero',
  GREATEST(
    (SELECT COALESCE(COUNT(*), 0) FROM acometidas.contrato_servicio),
    (SELECT last_value FROM acometidas.seq_contrato_servicio_numero),
    1
  ),
  (SELECT COALESCE(COUNT(*), 0) > 0 FROM acometidas.contrato_servicio)
);

-- 2. Dedicated document columns for both generated (ready to sign) and signed PDFs
ALTER TABLE acometidas.contrato_servicio
  ADD COLUMN IF NOT EXISTS url_contrato_agua_generado TEXT,
  ADD COLUMN IF NOT EXISTS url_contrato_canalizacion_generado TEXT,
  ADD COLUMN IF NOT EXISTS url_contrato_agua_firmado TEXT,
  ADD COLUMN IF NOT EXISTS url_contrato_canalizacion_firmado TEXT,
  ADD COLUMN IF NOT EXISTS fecha_firma_usuario TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fecha_firma_epaa TIMESTAMPTZ;

-- 3. Register document type codes in documents.tipo_documento for documents-service
INSERT INTO documents.tipo_documento (
  codigo,
  nombre,
  extensiones_permitidas,
  tamano_maximo_mb,
  activo,
  requiere_firma,
  descripcion
)
VALUES
  (
    'CONTRATO_AGUA_POTABLE',
    'Contrato de Agua Potable (EPAA-AA-FCO-07)',
    ARRAY['pdf', 'jpg', 'jpeg', 'png'],
    20,
    TRUE,
    TRUE,
    'Contrato oficial de prestación del servicio de agua potable (generado o firmado).'
  ),
  (
    'CONTRATO_CANALIZACION',
    'Contrato de Canalización (EPAA-AA-FCO-08)',
    ARRAY['pdf', 'jpg', 'jpeg', 'png'],
    20,
    TRUE,
    TRUE,
    'Contrato oficial de servicio de canalización / alcantarillado (generado o firmado).'
  )
ON CONFLICT (codigo) DO NOTHING;
