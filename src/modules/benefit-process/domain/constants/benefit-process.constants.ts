/**
 * Constantes de dominio para el proceso de Beneficios Sociales (Tercera Edad y Discapacidad).
 * Fuente única de verdad para los Trámites 5 (BENEFICIO_TERCERA_EDAD) y 6 (BENEFICIO_DISCAPACIDAD).
 */
export const BENEFIT_REQUEST_TYPE_IDS = {
  TERCERA_EDAD: 5,
  DISCAPACIDAD: 6,
} as const;

export const BENEFIT_ALL_REQUEST_TYPE_IDS = [
  BENEFIT_REQUEST_TYPE_IDS.TERCERA_EDAD,
  BENEFIT_REQUEST_TYPE_IDS.DISCAPACIDAD,
] as const;

export const BENEFIT_REQUEST_TYPE_CODES = {
  TERCERA_EDAD: 'BENEFICIO_TERCERA_EDAD',
  DISCAPACIDAD: 'BENEFICIO_DISCAPACIDAD',
} as const;

export const BENEFIT_TYPE_CATALOG_IDS = {
  TERCERA_EDAD: 1,
  DISCAPACIDAD: 2,
} as const;

export const BENEFIT_PROCESS_KAFKA_PATTERNS = {
  GET_REQUIREMENTS: 'benefit_process.get_requirements',
  SUBMIT_REQUEST: 'benefit_process.submit_request',
  VALIDATE_DOCUMENTS: 'benefit_process.validate_documents',
  RESUBMIT_DOCUMENTS: 'benefit_process.resubmit_documents',
  ADVANCE_STATUS: 'benefit_process.advance_status',
  EXECUTE_DIRECT_BENEFIT: 'benefit_process.execute_direct_benefit',
  REVOKE_BENEFIT: 'benefit_process.revoke_benefit',
  GET_CONNECTION_STATUS: 'benefit_process.get_connection_status',
  LIST_REQUESTS: 'benefit_process.list_requests',
  GET_REQUEST_DETAIL: 'benefit_process.get_request_detail',
  LIST_RECORDS: 'benefit_process.list_records',
  GET_RECORDS_BY_CONNECTION: 'benefit_process.get_records_by_connection',
} as const;

export const BENEFIT_DOCUMENT_CODES = {
  CEDULA: 'CEDULA',
  PLANILLA_AGUA: 'PLANILLA_AGUA',
  CARNET_DISCAPACIDAD: 'CARNET_DISCAPACIDAD',
  FORMULARIO_BENEFICIO_TERCERA_EDAD: 'FORMULARIO_BENEFICIO_TERCERA_EDAD',
  FORMULARIO_BENEFICIO_DISCAPACIDAD: 'FORMULARIO_BENEFICIO_DISCAPACIDAD',
} as const;

export const BENEFIT_DOCUMENT_IDS = {
  CEDULA: 1,
  PLANILLA_AGUA: 2,
  CARNET_DISCAPACIDAD: 18,
  FORMULARIO_BENEFICIO_TERCERA_EDAD: 26,
  FORMULARIO_BENEFICIO_DISCAPACIDAD: 27,
} as const;

export const BENEFIT_BASE_COST_USD = 1.0 as const;
