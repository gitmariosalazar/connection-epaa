export enum BenefitTypeEnum {
  TERCERA_EDAD = 'TERCERA_EDAD',
  DISCAPACIDAD = 'DISCAPACIDAD',
}

export enum BenefitPersonTypeEnum {
  NATURAL = 'NATURAL',
  JURIDICA = 'JURIDICA',
}

export enum BenefitChannelEnum {
  WEB_CLIENTES = 'WEB_CLIENTES',
  VENTANILLA_PRESENCIAL = 'VENTANILLA_PRESENCIAL',
  APP_MOVIL = 'APP_MOVIL',
  OFICINA_VIRTUAL = 'OFICINA_VIRTUAL',
}

/**
 * Estados oficiales en `tramites.tipo_solicitud_transicion` para Trámites 5 y 6.
 */
export enum BenefitStatusEnum {
  DRAFT = 'DRAFT',
  DOCS_SUBMITTED = 'DOCS_SUBMITTED',
  DOCS_REJECTED = 'DOCS_REJECTED',
  DOCS_APPROVED = 'DOCS_APPROVED',
  SUMINISTRO_ACTIVO = 'SUMINISTRO_ACTIVO',
  ANULADA = 'ANULADA',
}

export enum BenefitDocumentValidationDecisionEnum {
  APROBADO = 'APROBADO',
  RECHAZADO = 'RECHAZADO',
}

export enum BenefitDocumentStorageStatusEnum {
  CARGADO = 'CARGADO',
  PENDIENTE = 'PENDIENTE',
  APROBADO = 'APROBADO',
  RECHAZADO = 'RECHAZADO',
  EXPIRADO = 'EXPIRADO',
}

export enum BenefitRecordStatusEnum {
  ACTIVO = 'ACTIVO',
  REVOCADO = 'REVOCADO',
  VENCIDO = 'VENCIDO',
}
