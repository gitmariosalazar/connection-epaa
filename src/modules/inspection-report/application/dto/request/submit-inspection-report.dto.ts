import {
  InspectionServiceType,
  RoadSurfaceType,
  SewerCollectorMaterial,
  SewerSystemType,
  WaterMainMaterial,
} from '../../../domain/enums/inspection-report.enums';

export class WaterInspectionDetailDto {
  connectionDiameter!: string;
  waterMainMaterial?: WaterMainMaterial | string | null;
  estimatedPressurePsi?: number | null;
  // Compatibilidad si un cliente lo envía dentro del detalle
  requiresStreetCrossing?: boolean | null;
}

export class SewerInspectionDetailDto {
  systemType!: SewerSystemType | string;
  pipeDiameter!: string;
  collectorDepthMeters!: number;
  gravityDischarge?: boolean | null;
  requiresInspectionBox?: boolean | null;
  collectorMainMaterial?: SewerCollectorMaterial | string | null;
  // Compatibilidad si un cliente lo envía dentro del detalle
  requiresStreetCrossing?: boolean | null;
}

export class SubmitInspectionReportDto {
  workOrderId!: string;
  solicitudId?: string;
  serviceType?: InspectionServiceType | string;
  roadSurfaceType?: RoadSurfaceType | string | null;
  requiresStreetCrossing?: boolean | null;
  result!: string;

  networkDistanceM?: number | null;
  terrainConditions?: string | null;
  observations?: string | null;
  longitude?: number | null;
  latitude?: number | null;
  geomAcometida?: string | null;
  materialCost?: number | null;
  laborCost?: number | null;

  waterDetail?: WaterInspectionDetailDto | null;
  sewerDetail?: SewerInspectionDetailDto | null;

  // Campo plano legacy de agua potable (compatibilidad retroactiva)
  connectionDiameter?: string | null;

  technicianId!: string;
  completedStatus?: string | null;
  completedStatusId?: string | number | null;
}
