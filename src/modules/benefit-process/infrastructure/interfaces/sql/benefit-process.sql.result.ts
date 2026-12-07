export interface BenefitRequirementSqlRow {
  id_requisito: string;
  id_tipo_solicitud: number | string;
  tipo_documento_id: number | string;
  doc_code: string;
  doc_name: string;
  descripcion: string;
  tipo: string;
  es_obligatorio: boolean;
  costo: string | number;
  nota: string | null;
  orden: number | string;
  extensiones_permitidas: string[] | string | null;
  tamano_maximo_mb: number | string | null;
}

export interface BenefitConnectionContextSqlRow {
  acometida_id: string;
  cliente_id: string;
  clave_catastral: string;
  sector: number | string;
  cuenta: number | string;
  direccion: string | null;
  numero_medidor: string | null;
  estado_acometida_id: number | string;
  estado_nombre: string;
  es_servicio_activo: boolean;
}

export interface BenefitConnectionStatusSqlRow {
  acometida_id: string;
  clave_catastral: string;
  predio_clave_catastral: string | null;
  sector: number | string;
  cuenta: number | string;
  numero_medidor: string | null;
  direccion: string | null;
  cliente_id: string;
  nombre_cliente: string;
  estado_acometida_id: number | string;
  estado_nombre: string;
  es_servicio_activo: boolean;
  solicitud_activa: string | null;
}

export interface BenefitDocumentSqlRow {
  documento_id: string;
  tipo_documento_id: number | string;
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

export interface BenefitRequestSqlRow {
  id_solicitud: string;
  numero_solicitud: string;
  id_tipo_solicitud: number | string;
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

export interface BenefitRequestHistorySqlRow {
  id_historial: string;
  estado_anterior: string | null;
  estado_nuevo: string;
  id_usuario_accion: string | null;
  comentario: string | null;
  fecha_cambio: Date | string;
}

export interface BenefitRequestStepperSqlRow {
  orden_flujo: number | string;
  estado_codigo: string;
  etiqueta_personalizada: string;
  descripcion_paso: string | null;
  es_inicial: boolean;
  es_terminal: boolean;
  color: string | null;
  icono: string | null;
}

export interface BenefitRecordSqlRow {
  id_acometida_beneficio: string;
  acometida_id: string;
  cliente_id: string;
  nombre_cliente: string;
  tipo_beneficio_id: number | string;
  tipo_beneficio_codigo: string;
  tipo_beneficio_nombre: string;
  concepto_cobro_id: number | string;
  grupo_beneficio: string;
  es_acumulable: boolean;
  numero_resolucion: string | null;
  carnet_conadis: string | null;
  porcentaje_discapacidad: string | number | null;
  fecha_inicio: Date | string;
  fecha_vencimiento: Date | string | null;
  fecha_fin: Date | string | null;
  motivo_finalizacion: string | null;
  estado: string;
  id_solicitud: string | null;
  numero_solicitud: string | null;
  documento_soporte_id: string | null;
  archivo_respaldo: string | null;
  ruta_minio: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}
