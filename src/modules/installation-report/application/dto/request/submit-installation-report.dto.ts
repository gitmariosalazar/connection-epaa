import {
  BoxCoverMaterial,
  InstallationServiceType,
  IntervenedSurfaceType,
  JunctionType,
  MeterLocation,
  PipeMaterial,
  SewerSystemType,
} from '../../../domain/enums/installation-report.enums';

export class WaterInstallationDetailDto {
  meterNumber!: string;
  meterBrand?: string | null;
  meterModel?: string | null;
  initialReading?: number | null;
  securitySeal!: string;
  connectionDiameter!: string;
  networkPressurePsi?: number | null;
  meterLocation?: MeterLocation | string | null;
  geomMeter?: string | null;
}

export class SewerInstallationDetailDto {
  systemType!: SewerSystemType | string;
  pipeDiameter!: string;
  pipeMaterial!: PipeMaterial | string;
  connectionLengthMeters!: number;
  junctionDepthMeters?: number | null;
  junctionType?: JunctionType | string | null;
  hasInspectionBox?: boolean | null;
  inspectionBoxDimension?: string | null;
  boxCoverMaterial?: BoxCoverMaterial | string | null;
  intervenedSurfaceType?: IntervenedSurfaceType | string | null;
  requiresSurfaceRestoration?: boolean | null;
  geomInspectionBox?: string | null;
  geomJunctionPoint?: string | null;
}

export class SubmitInstallationReportDto {
  workOrderId!: string;
  userId!: string;
  serviceType?: InstallationServiceType | string;
  result!: string;

  waterDetail?: WaterInstallationDetailDto | null;
  sewerDetail?: SewerInstallationDetailDto | null;

  // Legacy flat water fields kept for backwards compatibility
  meterNumber?: string | null;
  initialReading?: number | null;
  securitySeal?: string | null;
  connectionDiameter?: string | null;
  geomMeter?: string | null;

  finalConditions?: string | null;
  observations?: string | null;
  clientSignatureUrl?: string | null;
}
