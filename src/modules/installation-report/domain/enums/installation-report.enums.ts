export enum InstallationServiceType {
  AGUA_POTABLE = 'AGUA_POTABLE',
  ALCANTARILLADO = 'ALCANTARILLADO',
}

export enum MeterLocation {
  ACERA = 'ACERA',
  NICHO_FACHADA = 'NICHO_FACHADA',
  INTERIOR = 'INTERIOR',
  CAJA_VEREDA = 'CAJA_VEREDA',
}

export enum SewerSystemType {
  SANITARIO = 'SANITARIO',
  PLUVIAL = 'PLUVIAL',
  COMBINADO = 'COMBINADO',
}

export enum PipeMaterial {
  PVC = 'PVC',
  HORMIGON = 'HORMIGON',
  POLIETILENO = 'POLIETILENO',
  OTRO = 'OTRO',
}

export enum JunctionType {
  SILLETA = 'SILLETA',
  YEE_DIRECTA = 'YEE_DIRECTA',
  POZO_REVISION = 'POZO_REVISION',
  CAJA_EXISTENTE = 'CAJA_EXISTENTE',
}

export enum BoxCoverMaterial {
  HORMIGON = 'HORMIGON',
  HIERRO_DUCTIL = 'HIERRO_DUCTIL',
  POLIMERO = 'POLIMERO',
}

export enum IntervenedSurfaceType {
  TIERRA = 'TIERRA',
  ADOQUIN = 'ADOQUIN',
  ASFALTO = 'ASFALTO',
  HORMIGON = 'HORMIGON',
  VEREDA = 'VEREDA',
}

export const INSTALLATION_SERVICE_TYPES: readonly InstallationServiceType[] =
  Object.values(InstallationServiceType);

export const METER_LOCATIONS: readonly MeterLocation[] =
  Object.values(MeterLocation);

export const SEWER_SYSTEM_TYPES: readonly SewerSystemType[] =
  Object.values(SewerSystemType);

export const PIPE_MATERIALS: readonly PipeMaterial[] =
  Object.values(PipeMaterial);

export const JUNCTION_TYPES: readonly JunctionType[] =
  Object.values(JunctionType);

export const BOX_COVER_MATERIALS: readonly BoxCoverMaterial[] =
  Object.values(BoxCoverMaterial);

export const INTERVENED_SURFACE_TYPES: readonly IntervenedSurfaceType[] =
  Object.values(IntervenedSurfaceType);

export function isInstallationServiceType(
  value: string,
): value is InstallationServiceType {
  return INSTALLATION_SERVICE_TYPES.includes(value as InstallationServiceType);
}

export function isMeterLocation(value: string): value is MeterLocation {
  return METER_LOCATIONS.includes(value as MeterLocation);
}

export function isSewerSystemType(value: string): value is SewerSystemType {
  return SEWER_SYSTEM_TYPES.includes(value as SewerSystemType);
}

export function isPipeMaterial(value: string): value is PipeMaterial {
  return PIPE_MATERIALS.includes(value as PipeMaterial);
}

export function isJunctionType(value: string): value is JunctionType {
  return JUNCTION_TYPES.includes(value as JunctionType);
}

export function isBoxCoverMaterial(value: string): value is BoxCoverMaterial {
  return BOX_COVER_MATERIALS.includes(value as BoxCoverMaterial);
}

export function isIntervenedSurfaceType(
  value: string,
): value is IntervenedSurfaceType {
  return INTERVENED_SURFACE_TYPES.includes(value as IntervenedSurfaceType);
}
