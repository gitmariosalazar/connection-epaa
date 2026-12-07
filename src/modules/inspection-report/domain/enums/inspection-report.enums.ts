export enum InspectionServiceType {
  AGUA_POTABLE = 'AGUA_POTABLE',
  ALCANTARILLADO = 'ALCANTARILLADO',
}

export enum RoadSurfaceType {
  TIERRA = 'TIERRA',
  ADOQUIN = 'ADOQUIN',
  ASFALTO = 'ASFALTO',
  HORMIGON = 'HORMIGON',
  VEREDA = 'VEREDA',
}

export enum WaterMainMaterial {
  PVC = 'PVC',
  HIERRO_DUCTIL = 'HIERRO_DUCTIL',
  ASBESTO_CEMENTO = 'ASBESTO_CEMENTO',
  POLIETILENO = 'POLIETILENO',
  OTRO = 'OTRO',
}

export enum SewerSystemType {
  SANITARIO = 'SANITARIO',
  PLUVIAL = 'PLUVIAL',
  COMBINADO = 'COMBINADO',
}

export enum SewerCollectorMaterial {
  HORMIGON = 'HORMIGON',
  PVC = 'PVC',
  POLIETILENO = 'POLIETILENO',
  OTRO = 'OTRO',
}

export const INSPECTION_SERVICE_TYPES: readonly InspectionServiceType[] =
  Object.values(InspectionServiceType);

export const ROAD_SURFACE_TYPES: readonly RoadSurfaceType[] =
  Object.values(RoadSurfaceType);

export const WATER_MAIN_MATERIALS: readonly WaterMainMaterial[] =
  Object.values(WaterMainMaterial);

export const SEWER_SYSTEM_TYPES: readonly SewerSystemType[] =
  Object.values(SewerSystemType);

export const SEWER_COLLECTOR_MATERIALS: readonly SewerCollectorMaterial[] =
  Object.values(SewerCollectorMaterial);

export function isInspectionServiceType(
  value: string,
): value is InspectionServiceType {
  return INSPECTION_SERVICE_TYPES.includes(value as InspectionServiceType);
}

export function isRoadSurfaceType(value: string): value is RoadSurfaceType {
  return ROAD_SURFACE_TYPES.includes(value as RoadSurfaceType);
}

export function isWaterMainMaterial(value: string): value is WaterMainMaterial {
  return WATER_MAIN_MATERIALS.includes(value as WaterMainMaterial);
}

export function isSewerSystemType(value: string): value is SewerSystemType {
  return SEWER_SYSTEM_TYPES.includes(value as SewerSystemType);
}

export function isSewerCollectorMaterial(
  value: string,
): value is SewerCollectorMaterial {
  return SEWER_COLLECTOR_MATERIALS.includes(value as SewerCollectorMaterial);
}
