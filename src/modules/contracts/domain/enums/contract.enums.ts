export enum ContractSignatureStatus {
  PENDIENTE = 'PENDIENTE',
  FIRMADO_USUARIO = 'FIRMADO_USUARIO',
  FIRMADO_EPAA = 'FIRMADO_EPAA',
  COMPLETO = 'COMPLETO',
}

export enum ContractDocumentKind {
  AGUA_POTABLE = 'AGUA_POTABLE',
  CANALIZACION = 'CANALIZACION',
}

const VALID_SIGNATURE_STATUSES: ReadonlySet<string> = new Set<string>(
  Object.values(ContractSignatureStatus),
);

export function isContractSignatureStatus(
  value: string | null | undefined,
): value is ContractSignatureStatus {
  return Boolean(value && VALID_SIGNATURE_STATUSES.has(value));
}

/**
 * Normalizes incoming signature status values to the official `cat_estado_firma`
 * catalog (`PENDIENTE`, `FIRMADO_USUARIO`, `FIRMADO_EPAA`, `COMPLETO`), mapping
 * the legacy alias `FIRMADO_CLIENTE` -> `FIRMADO_USUARIO`.
 */
export function normalizeContractSignatureStatus(
  value: string | null | undefined,
): ContractSignatureStatus | null {
  const normalized = value?.trim().toUpperCase();
  if (!normalized) return null;
  if (normalized === 'FIRMADO_CLIENTE') {
    return ContractSignatureStatus.FIRMADO_USUARIO;
  }
  return isContractSignatureStatus(normalized) ? normalized : null;
}
