export type SqlDateValue = string | Date | null;
export type SqlNumericValue = string | number | null;

export interface GeoJsonPoint {
  type: 'Point';
  coordinates: [number, number];
}

export interface SqlWorkOrderContextRow {
  id_solicitud: string;
  tipo_acometida: string | null;
}

export interface SqlExistingReportRow {
  id_informe: string;
  tipo_servicio: string;
}

export interface SqlParentInstallationReportRow {
  id_informe: string;
  id_orden_trabajo: string;
  id_solicitud: string;
  tipo_servicio: string;
  resultado: string;
  fecha_instalacion: SqlDateValue;
  condiciones_finales: string | null;
  observaciones: string | null;
  firma_cliente: string | null;
  aprobado: boolean | null;
  id_aprobador: string | null;
  fecha_aprobacion: SqlDateValue;
  created_at: SqlDateValue;
  updated_at: SqlDateValue;
}

export interface SqlWaterInstallationDetailRow {
  id_informe: string;
  tipo_servicio: string;
  numero_medidor: string;
  marca_medidor: string | null;
  modelo_medidor: string | null;
  lectura_inicial: SqlNumericValue;
  sello_seguridad: string;
  diametro_conexion: string;
  presion_red_psi: SqlNumericValue;
  ubicacion_medidor: string | null;
  geom_medidor: string | null;
  created_at: SqlDateValue;
  updated_at: SqlDateValue;
}

export interface SqlSewerInstallationDetailRow {
  id_informe: string;
  tipo_servicio: string;
  tipo_sistema: string;
  diametro_tuberia: string;
  material_tuberia: string;
  longitud_acometida_m: SqlNumericValue;
  profundidad_empalme_m: SqlNumericValue;
  tipo_empalme: string | null;
  tiene_caja_revision: boolean;
  dimension_caja_revision: string | null;
  material_tapa_caja: string | null;
  tipo_calzada_intervenida: string;
  requiere_reposicion: boolean;
  geom_caja_revision: string | null;
  geom_punto_empalme: string | null;
  created_at: SqlDateValue;
  updated_at: SqlDateValue;
}

export interface SqlJoinedInstallationReportRow extends SqlParentInstallationReportRow {
  // Legacy parent columns (fallback for pre-migration records)
  legacy_numero_medidor: string | null;
  legacy_lectura_inicial: SqlNumericValue;
  legacy_sello_seguridad: string | null;
  legacy_diametro_conexion: string | null;
  legacy_geom_medidor: string | null;

  // Water detail columns (acometidas.informe_instalacion_agua)
  agua_id_informe: string | null;
  agua_numero_medidor: string | null;
  agua_marca_medidor: string | null;
  agua_modelo_medidor: string | null;
  agua_lectura_inicial: SqlNumericValue;
  agua_sello_seguridad: string | null;
  agua_diametro_conexion: string | null;
  agua_presion_red_psi: SqlNumericValue;
  agua_ubicacion_medidor: string | null;
  agua_geom_medidor: string | null;
  agua_created_at: SqlDateValue;
  agua_updated_at: SqlDateValue;

  // Sewer detail columns (acometidas.informe_instalacion_alcantarillado)
  alcant_id_informe: string | null;
  alcant_tipo_sistema: string | null;
  alcant_diametro_tuberia: string | null;
  alcant_material_tuberia: string | null;
  alcant_longitud_acometida_m: SqlNumericValue;
  alcant_profundidad_empalme_m: SqlNumericValue;
  alcant_tipo_empalme: string | null;
  alcant_tiene_caja_revision: boolean | null;
  alcant_dimension_caja_revision: string | null;
  alcant_material_tapa_caja: string | null;
  alcant_tipo_calzada_intervenida: string | null;
  alcant_requiere_reposicion: boolean | null;
  alcant_geom_caja_revision: string | null;
  alcant_geom_punto_empalme: string | null;
  alcant_created_at: SqlDateValue;
  alcant_updated_at: SqlDateValue;
}

export interface SqlViewApproverDetail {
  approver_id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  role_id: number;
}

export interface SqlViewClientDetail {
  type: 'NATURAL' | 'EMPRESA';
  identification: string;
  full_name: string;
}

export interface SqlViewAnalystDetail {
  analyst_id: string;
  first_name: string;
  last_name: string;
}

export interface SqlViewDocument {
  document_id: string;
  file_url: string;
  original_name: string | null;
  validation_status: string;
}

export interface SqlViewRequestDetail {
  request_id: string;
  request_number: string;
  connection_type: string;
  property_use: string;
  address: string;
  status: string;
  cadastral_code: string | null;
  client: SqlViewClientDetail | null;
  analyst: SqlViewAnalystDetail | null;
  documents: SqlViewDocument[];
}

export interface SqlViewWorker {
  assignment_id: string;
  worker_id: string;
  is_responsible: boolean;
  assignment_date: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  role_id: number;
}

export interface SqlViewMaterial {
  material_id: number;
  code: string;
  name: string;
  quantity: number;
  unit_cost: number;
  subtotal: number;
  type: string;
}

export interface SqlViewAttachment {
  attachment_id: string;
  type: string;
  file_url: string;
  created_at: string;
}

export interface SqlViewObservation {
  observation_id: string;
  text: string;
  created_at: string;
}

export interface SqlViewWorkOrderDetail {
  work_order_id: string;
  order_code: string;
  status: string;
  origin: string;
  priority_id: number;
  assignment_date: string | null;
  completed_date: string | null;
  workers: SqlViewWorker[];
  materials: SqlViewMaterial[];
  attachments: SqlViewAttachment[];
  observations: SqlViewObservation[];
}

export interface SqlViewWaterDetailJson {
  meter_number: string;
  meter_brand: string | null;
  meter_model: string | null;
  initial_reading: SqlNumericValue;
  security_seal: string;
  connection_diameter: string;
  network_pressure_psi: SqlNumericValue;
  meter_location: string | null;
  geom_meter: GeoJsonPoint | null;
}

export interface SqlViewSewerDetailJson {
  system_type: string;
  pipe_diameter: string;
  pipe_material: string;
  connection_length_m: SqlNumericValue;
  junction_depth_m: SqlNumericValue;
  junction_type: string | null;
  has_inspection_box: boolean;
  inspection_box_dimension: string | null;
  box_cover_material: string | null;
  intervened_surface_type: string;
  requires_surface_restoration: boolean;
  geom_inspection_box: GeoJsonPoint | null;
  geom_junction_point: GeoJsonPoint | null;
}

export interface SqlViewInstallationReport {
  report_id: string;
  request_number: string;
  order_code: string;
  service_type: string | null;
  result: string;
  installation_date: string;
  meter_number: string | null;
  initial_reading: SqlNumericValue;
  security_seal: string | null;
  connection_diameter: string | null;
  location: GeoJsonPoint | null;
  primary_location: GeoJsonPoint | null;
  water_detail: SqlViewWaterDetailJson | null;
  sewer_detail: SqlViewSewerDetailJson | null;
  final_conditions: string | null;
  observations: string | null;
  client_signature_url: string | null;
  is_approved: boolean | null;
  approval_date: string | null;
  created_at: string;

  approver_detail: SqlViewApproverDetail | null;
  request_detail: SqlViewRequestDetail;
  work_order_detail: SqlViewWorkOrderDetail;
}
