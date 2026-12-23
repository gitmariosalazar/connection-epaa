export type SqlDateValue = string | Date | null;
export type SqlNumericValue = string | number | null;

export interface GeoJsonPoint {
  type: 'Point';
  coordinates: [number, number];
}

export interface SqlInspectionWorkOrderContextRow {
  id_solicitud: string;
  tipo_acometida: string | null;
}

export interface SqlExistingInspectionReportRow {
  id_informe: string;
  tipo_servicio: string;
}

export interface SqlParentInspectionReportRow {
  id_informe: string;
  id_orden_trabajo: string;
  id_solicitud: string;
  tipo_servicio: string;
  tipo_calzada: string;
  requiere_cruce_calle: boolean;
  resultado: string;
  distancia_red_m: SqlNumericValue;
  condiciones_terreno: string | null;
  observaciones: string | null;
  geom_acometida: string | null;
  costo_materiales: SqlNumericValue;
  costo_mano_obra: SqlNumericValue;
  costo_total: SqlNumericValue;
  url_informe_firmado?: string | null;
  aprobado: boolean | null;
  motivo_rechazo: string | null;
  id_aprobador: string | null;
  fecha_aprobacion: SqlDateValue;
  created_at: SqlDateValue;
  updated_at: SqlDateValue;
}

export interface SqlWaterInspectionDetailRow {
  id_informe: string;
  tipo_servicio: string;
  diametro_conexion: string;
  material_red_matriz: string | null;
  presion_estimada_psi: SqlNumericValue;
  created_at: SqlDateValue;
  updated_at: SqlDateValue;
}

export interface SqlSewerInspectionDetailRow {
  id_informe: string;
  tipo_servicio: string;
  tipo_sistema: string;
  diametro_tuberia: string;
  profundidad_colector_m: SqlNumericValue;
  descarga_por_gravedad: boolean;
  requiere_caja_revision: boolean;
  material_colector_matriz: string | null;
  created_at: SqlDateValue;
  updated_at: SqlDateValue;
}

export interface SqlJoinedInspectionReportRow extends SqlParentInspectionReportRow {
  // Legacy parent column (fallback)
  legacy_diametro_conexion: string | null;

  // Water detail columns (acometidas.informe_inspeccion_agua)
  agua_id_informe: string | null;
  agua_diametro_conexion: string | null;
  agua_material_red_matriz: string | null;
  agua_presion_estimada_psi: SqlNumericValue;
  agua_created_at: SqlDateValue;
  agua_updated_at: SqlDateValue;

  // Sewer detail columns (acometidas.informe_inspeccion_alcantarillado)
  alcant_id_informe: string | null;
  alcant_tipo_sistema: string | null;
  alcant_diametro_tuberia: string | null;
  alcant_profundidad_colector_m: SqlNumericValue;
  alcant_descarga_por_gravedad: boolean | null;
  alcant_requiere_caja_revision: boolean | null;
  alcant_material_colector_matriz: string | null;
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

export interface SqlViewWaterInspectionDetailJson {
  connection_diameter: string;
  water_main_material: string | null;
  estimated_pressure_psi: SqlNumericValue;
}

export interface SqlViewSewerInspectionDetailJson {
  system_type: string;
  pipe_diameter: string;
  collector_depth_m: SqlNumericValue;
  gravity_discharge: boolean;
  requires_inspection_box: boolean;
  collector_main_material: string | null;
}

export interface SqlViewInspectionReport {
  report_id: string;
  request_number: string;
  order_code: string;
  service_type: string | null;
  road_surface_type: string | null;
  requires_street_crossing: boolean | null;
  result: string;
  network_distance_meters: SqlNumericValue;
  connection_diameter: string | null;
  terrain_conditions: string | null;
  observations: string | null;
  location: GeoJsonPoint | null;
  materials_cost: SqlNumericValue;
  labor_cost: SqlNumericValue;
  total_cost: SqlNumericValue;
  water_detail: SqlViewWaterInspectionDetailJson | null;
  sewer_detail: SqlViewSewerInspectionDetailJson | null;
  signed_report_url?: string | null;
  is_approved: boolean | null;
  rejection_reason: string | null;
  approval_date: string | null;
  created_at: string;

  approver_detail: SqlViewApproverDetail | null;
  request_detail: SqlViewRequestDetail;
  work_order_detail: SqlViewWorkOrderDetail;
}
