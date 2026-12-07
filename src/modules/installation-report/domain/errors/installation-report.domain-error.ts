export type InstallationReportDomainErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

export class InstallationReportDomainError extends Error {
  public readonly code: InstallationReportDomainErrorCode;

  constructor(
    message: string,
    code: InstallationReportDomainErrorCode = 'VALIDATION_ERROR',
  ) {
    super(message);
    this.name = 'InstallationReportDomainError';
    this.code = code;
    Object.setPrototypeOf(this, InstallationReportDomainError.prototype);
  }
}
