export interface RegisterInitialReadingCommand {
  connectionId?: string;
  cadastralKey: string;
  solicitudId: string;
  meterNumber: string;
  serviceType?: string | null;
  userId: string;
  latitude?: number;
  longitude?: number;
}

export interface InitialReadingResult {
  readingId: number;
  readingCode: string | null;
  connectionId: string;
  initialValue: number;
  created: boolean;
}

/**
 * Puerto de dominio (DIP / ISP) para registrar la primera lectura inicial
 * en `public.lectura` inmediatamente después de activar una nueva acometida.
 */
export interface IInitialReadingPort {
  registerInitialReading(
    command: RegisterInitialReadingCommand,
  ): Promise<InitialReadingResult | null>;
}

export const INITIAL_READING_PORT = 'IInitialReadingPort';
