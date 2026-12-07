export interface ActivateConnectionCommand {
  cadastralKey: string;
  accountNumber: string;
  meterNumber: string;
  solicitudId: string;
  userId: string;
  latitude?: number;
  longitude?: number;
}

export interface ConnectionActivationResult {
  connectionId: string;
  previousStateId: number | null;
  previousStateName: string | null;
  activeStateId: number;
  activeStateName: string;
  historialId: number | null;
  transitioned: boolean;
}

/**
 * Puerto de dominio (DIP) para activar formalmente una acometida recién registrada
 * hacia el estado oficial 'ACTIVA' del catálogo `public.cat_estados_acometida`,
 * registrando la transición en el ledger inmutable `acometidas.acometida_estado_historial`
 * y publicando el evento de dominio `connection.state-changed`.
 */
export interface IConnectionActivationPort {
  activateConnection(
    command: ActivateConnectionCommand,
  ): Promise<ConnectionActivationResult | null>;
}

export const CONNECTION_ACTIVATION_PORT = 'IConnectionActivationPort';
