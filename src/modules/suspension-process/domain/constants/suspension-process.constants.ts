/**
 * Constantes de dominio para el proceso de Suspensión de Servicio (Temporal y Definitiva).
 * Fuente única de verdad para el Trámite 7 (SUSPENSION_SERVICIO) en SIGEPAA.
 */
export const SUSPENSION_REQUEST_TYPE_ID = 7 as const;
export const SUSPENSION_REQUEST_TYPE_CODE = 'SUSPENSION_SERVICIO' as const;

export const SUSPENSION_STATE_IDS = {
  ACTIVA: 1,
  SUSPENDIDA_VOLUNTARIA: 3,
  CLAUSURADA: 5,
  RETIRADA: 15,
} as const;

export const SUSPENSION_PROCESS_KAFKA_PATTERNS = {
  GET_REQUIREMENTS: 'suspension_process.get_requirements',
  SUBMIT_REQUEST: 'suspension_process.submit_request',
  VALIDATE_DOCUMENTS: 'suspension_process.validate_documents',
  RESUBMIT_DOCUMENTS: 'suspension_process.resubmit_documents',
  UPLOAD_PAYMENT_RECEIPT: 'suspension_process.upload_payment_receipt',
  VALIDATE_PAYMENT_RECEIPT: 'suspension_process.validate_payment_receipt',
  ISSUE_CUT_ORDER: 'suspension_process.issue_cut_order',
  UPLOAD_FIELD_EVIDENCE: 'suspension_process.upload_field_evidence',
  ADVANCE_STATUS: 'suspension_process.advance_status',
  EXECUTE_DIRECT_SUSPENSION: 'suspension_process.execute_direct_suspension',
  GET_CONNECTION_STATUS: 'suspension_process.get_connection_status',
  GET_SUSPENSION_HISTORY: 'suspension_process.get_suspension_history',
  GET_HISTORY_BY_CONNECTION: 'suspension_process.get_history_by_connection',
  LIST_REQUESTS: 'suspension_process.list_requests',
  GET_REQUEST_DETAIL: 'suspension_process.get_request_detail',
} as const;

/**
 * Catálogo `work_orders.tipo_trabajo` para órdenes de corte de servicio:
 * - TEMPORAL:   3 = Corte de Servicio
 * - DEFINITIVA: 2 = Retiro de Medidor
 */
export const SUSPENSION_WORK_ORDER_TYPE_IDS = {
  TEMPORAL: 3,
  DEFINITIVA: 2,
} as const;

export const SUSPENSION_WORK_ORDER_TYPE_LABELS = {
  TEMPORAL: 'Corte de Servicio',
  DEFINITIVA: 'Retiro de Medidor',
} as const;

/** Prioridad por defecto en `work_orders.prioridad_orden_trabajo` (4 = Media / 48h). */
export const SUSPENSION_DEFAULT_WORK_ORDER_PRIORITY_ID = 4 as const;

export const SUSPENSION_DOCUMENT_CODES = {
  FORMULARIO_SUSPENSION_SERVICIO: 'FORMULARIO_SUSPENSION_SERVICIO',
  CEDULA: 'CEDULA',
  PAPELETA_VOTACION: 'PAPELETA_VOTACION',
  COMPROBANTE_TASA_SUSPENSION: 'COMPROBANTE_TASA_SUSPENSION',
  COMPROBANTE_PAGO: 'COMPROBANTE_PAGO',
  PLANILLA_AGUA: 'PLANILLA_AGUA',
  EVIDENCIA_SUSPENSION: 'EVIDENCIA_SUSPENSION',
} as const;

export const SUSPENSION_DOCUMENT_IDS = {
  CEDULA: 1,
  PLANILLA_AGUA: 2,
  COMPROBANTE_PAGO: 7,
  EVIDENCIA_SUSPENSION: 9,
  PAPELETA_VOTACION: 15,
  FORMULARIO_SUSPENSION_SERVICIO: 24,
  COMPROBANTE_TASA_SUSPENSION: 25,
} as const;
