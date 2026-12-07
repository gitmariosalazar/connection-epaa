/**
 * Constantes de dominio para el proceso de Cambio de Propietario / Titularidad.
 * Fuente única de verdad para el Trámite 3 (CAMBIO_TITULAR) en SIGEPAA.
 */
export const OWNER_CHANGE_REQUEST_TYPE_ID = 3 as const;
export const OWNER_CHANGE_REQUEST_TYPE_CODE = 'CAMBIO_TITULAR' as const;

export const OWNER_PROCESS_KAFKA_PATTERNS = {
  GET_REQUIREMENTS: 'owner_process.get_requirements',
  SUBMIT_REQUEST: 'owner_process.submit_request',
  VALIDATE_DOCUMENTS: 'owner_process.validate_documents',
  RESUBMIT_DOCUMENTS: 'owner_process.resubmit_documents',
  UPLOAD_PAYMENT_RECEIPT: 'owner_process.upload_payment_receipt',
  VALIDATE_PAYMENT_RECEIPT: 'owner_process.validate_payment_receipt',
  ADVANCE_STATUS: 'owner_process.advance_status',
  EXECUTE_DIRECT_CHANGE: 'owner_process.execute_direct_change',
  GET_CURRENT_OWNER: 'owner_process.get_current_owner',
  GET_HISTORY_BY_CONNECTION: 'owner_process.get_history_by_connection',
  GET_HISTORY_BY_CLIENT: 'owner_process.get_history_by_client',
  LIST_REQUESTS: 'owner_process.list_requests',
  GET_REQUEST_DETAIL: 'owner_process.get_request_detail',
} as const;

export const OWNER_CHANGE_DOCUMENT_CODES = {
  CEDULA: 'CEDULA',
  PLANILLA_AGUA: 'PLANILLA_AGUA',
  ESCRITURA_PROPIEDAD: 'ESCRITURA_PROPIEDAD',
  COMPROBANTE_PAGO: 'COMPROBANTE_PAGO',
  PAGO_PREDIAL: 'PAGO_PREDIAL',
  NOMBRAMIENTO_REPRESENTANTE: 'NOMBRAMIENTO_REPRESENTANTE',
  FORMULARIO_CAMBIO_TITULAR_PN: 'FORMULARIO_CAMBIO_TITULAR_PN',
  FORMULARIO_CAMBIO_TITULAR_PJ: 'FORMULARIO_CAMBIO_TITULAR_PJ',
} as const;

export const OWNER_CHANGE_DOCUMENT_IDS = {
  CEDULA: 1,
  PLANILLA_AGUA: 2,
  ESCRITURA_PROPIEDAD: 3,
  COMPROBANTE_PAGO: 7,
  PAGO_PREDIAL: 16,
  NOMBRAMIENTO_REPRESENTANTE: 19,
  FORMULARIO_CAMBIO_TITULAR_PN: 22,
  FORMULARIO_CAMBIO_TITULAR_PJ: 23,
} as const;
