export interface OwnerRequirementSqlRow {
  id_requisito: string;
  id_tipo_solicitud: number;
  tipo_documento_id: number;
  tipo_documento_codigo: string;
  tipo_documento_nombre: string;
  descripcion: string;
  tipo: string;
  es_obligatorio: boolean;
  costo: string | number;
  nota: string | null;
  orden: number;
  extensiones_permitidas: string[] | string | null;
  tamano_maximo_mb: string | number | null;
}

export interface ConnectionOwnerContextSqlRow {
  acometida_id: string;
  cliente_id: string;
  clave_catastral: string;
  direccion: string | null;
  numero_medidor: string | null;
}

export interface CurrentOwnerSqlRow {
  acometida_id: string;
  clave_catastral: string;
  predio_clave_catastral: string | null;
  sector: number;
  cuenta: number;
  numero_medidor: string | null;
  cliente_id_actual: string;
  nombre_cliente_actual: string;
  cliente_id_valido: string | null;
  propietario_acometida_id: string | null;
  fecha_inicio_titularidad: Date | string | null;
  lectura_inicial_titularidad: string | number | null;
  numero_tramite: string | null;
  documento_respaldo: string | null;
  observacion: string | null;
  documento_id: string | null;
  id_solicitud: string | null;
}

export interface OwnerHistoryEntrySqlRow {
  propietario_acometida_id: string;
  acometida_id: string;
  cliente_id_anterior: string | null;
  nombre_dueno_anterior: string | null;
  cliente_id_actual: string;
  nombre_dueno_actual: string;
  fecha_desde: Date | string;
  fecha_hasta: Date | string | null;
  numero_medidor: string | null;
  lectura_corte: string | number | null;
  numero_tramite: string | null;
  documento_respaldo: string | null;
  predio_clave_catastral: string | null;
  usuario_id: string | null;
  observacion: string | null;
  documento_id: string | null;
  id_solicitud: string | null;
  archivo_documento: string | null;
  ruta_minio: string | null;
  file_hash_sha256: string | null;
  created_at: Date | string;
}

export interface OwnerDocumentSqlRow {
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

export interface OwnerRequestStatusHistorySqlRow {
  id_historial: string;
  estado_anterior: string | null;
  estado_nuevo: string;
  id_usuario_accion: string | null;
  comentario: string | null;
  fecha_cambio: Date | string;
}

export interface OwnerRequestStepperSqlRow {
  orden_flujo: number;
  estado_codigo: string;
  etiqueta_personalizada: string;
  descripcion_paso: string | null;
  es_inicial: boolean;
  es_terminal: boolean;
  color: string | null;
  icono: string | null;
}

export interface OwnerChangeRequestSqlRow {
  id_solicitud: string;
  numero_solicitud: string;
  id_tipo_solicitud: number;
  acometida_id: string | null;
  id_cliente: string;
  nombre_cliente_nuevo: string | null;
  cliente_id_anterior: string | null;
  nombre_cliente_anterior: string | null;
  tipo_persona: string;
  direccion: string;
  clave_catastral: string | null;
  estado: string;
  id_analista: string | null;
  canal_atencion_codigo: string | null;
  motivo_rechazo: string | null;
  datos_adicionales: Record<string, unknown> | null;
  created_at: Date | string;
  updated_at: Date | string;
}
