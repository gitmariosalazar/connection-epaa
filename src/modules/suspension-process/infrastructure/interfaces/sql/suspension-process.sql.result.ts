export interface SuspensionRequirementSqlRow {
  id_requisito: string;
  id_tipo_solicitud: number;
  tipo_documento_id: number;
  doc_code: string;
  doc_name: string;
  descripcion: string;
  tipo: string;
  es_obligatorio: boolean;
  costo: string | number;
  nota: string | null;
  orden: number;
  extensiones_permitidas: string[] | null;
  tamano_maximo_mb: string | number | null;
}

export interface SuspensionConnectionContextSqlRow {
  acometida_id: string;
  cliente_id: string;
  clave_catastral: string;
  predio_clave_catastral: string | null;
  sector: number;
  cuenta: number;
  numero_medidor: string | null;
  direccion: string | null;
  estado_id: number;
  estado_nombre: string;
  estado_activo: boolean;
  permite_facturar: boolean;
  permite_lectura: boolean;
  nombre_titular: string;
  solicitud_activa_numero: string | null;
}

export interface SuspensionDocumentSqlRow {
  documento_id: string;
  tipo_documento_id: number;
  tipo_documento_codigo: string;
  tipo_documento_nombre: string;
  nombre_original: string;
  storage_path: string;
  mime_type: string;
  file_size_bytes: string | number;
  file_hash_sha256: string;
  estado: string;
  motivo_rechazo: string | null;
  metadatos_extras: Record<string, unknown> | null;
  created_at: Date | string;
}

export interface SuspensionRequestSqlRow {
  id_solicitud: string;
  numero_solicitud: string;
  id_tipo_solicitud: number;
  acometida_id: string | null;
  id_cliente: string;
  nombre_cliente: string | null;
  tipo_persona: string;
  estado: string;
  canal_atencion_codigo: string;
  direccion: string;
  clave_catastral: string | null;
  id_analista: string | null;
  motivo_rechazo: string | null;
  datos_adicionales: Record<string, unknown> | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface SuspensionRequestStatusHistorySqlRow {
  id_historial: string;
  estado_anterior: string | null;
  estado_nuevo: string;
  id_usuario_accion: string | null;
  comentario: string | null;
  fecha_cambio: Date | string;
}

export interface SuspensionRequestStepperSqlRow {
  orden_flujo: number;
  estado_codigo: string;
  etiqueta_personalizada: string;
  descripcion_paso: string | null;
  es_inicial: boolean;
  es_terminal: boolean;
  color: string | null;
  icono: string | null;
}

export interface SuspensionHistoryEntrySqlRow {
  historial_id: string | number;
  acometida_id: string;
  identificacion_titular: string;
  nombre_titular: string;
  estado_anterior_id: number | null;
  estado_previo: string | null;
  estado_nuevo_id: number;
  estado_nuevo: string;
  fecha_cambio: Date | string;
  fecha_efectiva: Date | string;
  motivo: string;
  numero_tramite: string | null;
  observaciones: string | null;
  usuario_id: string | null;
  usuario_operador: string | null;
  origen: string;
  documento_id: string | null;
  archivo_respaldo: string | null;
  ruta_minio: string | null;
  file_hash_sha256: string | null;
}
