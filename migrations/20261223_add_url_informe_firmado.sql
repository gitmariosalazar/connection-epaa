-- Migration: Signed Inspection Report PDF (Fase 9 — Hoja EPAA-SERV 4 Firmas)
-- Idempotent DDL + catalog seed for documents-service.

-- 1. Persist the signed inspection report preview/document URL on acometidas.informe_inspeccion
ALTER TABLE acometidas.informe_inspeccion
  ADD COLUMN IF NOT EXISTS url_informe_firmado TEXT;

-- 2. Register the document type in documents.tipo_documento for documents-service uploads
INSERT INTO documents.tipo_documento (
  codigo,
  nombre,
  extensiones_permitidas,
  tamano_maximo_mb,
  activo,
  requiere_firma,
  descripcion
)
VALUES (
  'INFORME_INSPECCION_FIRMADO',
  'Informe Técnico de Inspección Firmado (Hoja EPAA-SERV 4 Firmas)',
  ARRAY['pdf', 'jpg', 'jpeg', 'png'],
  20,
  TRUE,
  TRUE,
  'Hoja oficial EPAA-SERV con el informe técnico de factibilidad y firmas departamentales correspondientes.'
)
ON CONFLICT (codigo) DO NOTHING;
