/**
 * DOMAIN POLICY (SRP + OCP) — SolicitudIntakeChannelPolicy
 *
 * Pure domain rules governing hybrid intake channels:
 *   - PRESENCIAL: registered by an EPAA employee at ventanilla (`epaa-web`).
 *   - PORTAL_WEB: submitted directly by the citizen (`epaa-web-customers`).
 *
 * Zero framework or database dependencies; zero `any`.
 */
export type SolicitudIntakeChannel = 'PRESENCIAL' | 'PORTAL_WEB';

export class SolicitudIntakeChannelPolicy {
  static resolve(
    explicitChannel: SolicitudIntakeChannel | string | undefined,
    isInternalEmployeeActor: boolean,
  ): SolicitudIntakeChannel {
    const normalized = explicitChannel?.trim().toUpperCase();
    if (normalized === 'PRESENCIAL') {
      return 'PRESENCIAL';
    }
    if (normalized === 'PORTAL_WEB' && !isInternalEmployeeActor) {
      return 'PORTAL_WEB';
    }
    return isInternalEmployeeActor ? 'PRESENCIAL' : 'PORTAL_WEB';
  }

  static buildInitialSubmissionComment(
    channel: SolicitudIntakeChannel,
  ): string {
    return channel === 'PRESENCIAL'
      ? 'Documentación inicial registrada presencialmente en ventanilla'
      : 'Documentación inicial enviada por el cliente (portal web)';
  }

  static enrichAdditionalInfo<T extends Record<string, unknown>>(
    additionalInfo: T | undefined,
    channel: SolicitudIntakeChannel,
  ): T & { readonly canal_ingreso: SolicitudIntakeChannel } {
    return {
      ...(additionalInfo ?? ({} as T)),
      canal_ingreso: channel,
    };
  }
}
