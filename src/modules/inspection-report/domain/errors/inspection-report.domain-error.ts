export type InspectionReportDomainErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

export class InspectionReportDomainError extends Error {
  public readonly code: InspectionReportDomainErrorCode;

  constructor(
    message: string,
    code: InspectionReportDomainErrorCode = 'VALIDATION_ERROR',
  ) {
    super(message);
    this.name = 'InspectionReportDomainError';
    this.code = code;
    Object.setPrototypeOf(this, InspectionReportDomainError.prototype);
  }
}
