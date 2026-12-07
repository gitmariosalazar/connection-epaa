export const POTABLE_WATER_SERVICE_TYPE = 'AGUA_POTABLE';

/**
 * Normalizes a raw service type string (e.g. "Agua Potable", "AGUA_POTABLE",
 * "alcantarillado") into a canonical uppercase token, or null if empty.
 */
export function normalizeCadastralServiceType(
  raw?: string | null,
): string | null {
  if (!raw) return null;
  const normalized = raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_')
    .toUpperCase();

  return normalized.length > 0 ? normalized : null;
}

/**
 * Domain Policy (SRP / OCP):
 * Solo las acometidas de AGUA_POTABLE registran lectura inicial en `public.lectura`.
 * Las acometidas de ALCANTARILLADO (u otros servicios sin medidor de consumo)
 * no registran lecturas iniciales.
 */
export function shouldRegisterInitialReading(
  serviceType?: string | null,
): boolean {
  const normalized = normalizeCadastralServiceType(serviceType);
  return normalized === POTABLE_WATER_SERVICE_TYPE;
}
