import {
  BoxCoverMaterial,
  InstallationServiceType,
  IntervenedSurfaceType,
  JunctionType,
  MeterLocation,
  PipeMaterial,
  SewerSystemType,
} from '../../../domain/enums/installation-report.enums';
import { InstallationReportModel } from '../../../domain/schemas/models/InstallationReportModel';
import { SewerInstallationDetailModel } from '../../../domain/schemas/models/sewer-installation-detail.model';
import { WaterInstallationDetailModel } from '../../../domain/schemas/models/water-installation-detail.model';

export class WaterInstallationDetailResponseDto {
  meterNumber: string;
  meterBrand: string | null;
  meterModel: string | null;
  initialReading: number;
  securitySeal: string;
  connectionDiameter: string;
  networkPressurePsi: number | null;
  meterLocation: MeterLocation;
  geomMeter: string | null;
  createdAt: string | null;
  updatedAt: string | null;

  constructor(model: WaterInstallationDetailModel) {
    this.meterNumber = model.meterNumber;
    this.meterBrand = model.meterBrand;
    this.meterModel = model.meterModel;
    this.initialReading = model.initialReading;
    this.securitySeal = model.securitySeal;
    this.connectionDiameter = model.connectionDiameter;
    this.networkPressurePsi = model.networkPressurePsi;
    this.meterLocation = model.meterLocation;
    this.geomMeter = model.geomMeter;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }
}

export class SewerInstallationDetailResponseDto {
  systemType: SewerSystemType;
  pipeDiameter: string;
  pipeMaterial: PipeMaterial;
  connectionLengthMeters: number;
  junctionDepthMeters: number | null;
  junctionType: JunctionType;
  hasInspectionBox: boolean;
  inspectionBoxDimension: string | null;
  boxCoverMaterial: BoxCoverMaterial | null;
  intervenedSurfaceType: IntervenedSurfaceType;
  requiresSurfaceRestoration: boolean;
  geomInspectionBox: string | null;
  geomJunctionPoint: string | null;
  createdAt: string | null;
  updatedAt: string | null;

  constructor(model: SewerInstallationDetailModel) {
    this.systemType = model.systemType;
    this.pipeDiameter = model.pipeDiameter;
    this.pipeMaterial = model.pipeMaterial;
    this.connectionLengthMeters = model.connectionLengthMeters;
    this.junctionDepthMeters = model.junctionDepthMeters;
    this.junctionType = model.junctionType;
    this.hasInspectionBox = model.hasInspectionBox;
    this.inspectionBoxDimension = model.inspectionBoxDimension;
    this.boxCoverMaterial = model.boxCoverMaterial;
    this.intervenedSurfaceType = model.intervenedSurfaceType;
    this.requiresSurfaceRestoration = model.requiresSurfaceRestoration;
    this.geomInspectionBox = model.geomInspectionBox;
    this.geomJunctionPoint = model.geomJunctionPoint;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }
}

export class InstallationReportResponseDto {
  reportId: string | null;
  workOrderId: string;
  solicitudId: string | null;
  serviceType: InstallationServiceType;
  result: string;
  installationDate: string | null;

  // Legacy flat water fields kept for backwards compatibility
  meterNumber: string | null;
  initialReading: number | null;
  securitySeal: string | null;
  connectionDiameter: string | null;
  geomMeter: string | null;

  // Polymorphic 1:1 service detail
  waterDetail: WaterInstallationDetailResponseDto | null;
  sewerDetail: SewerInstallationDetailResponseDto | null;

  finalConditions: string | null;
  observations: string | null;
  clientSignatureUrl: string | null;
  approved: boolean | null;
  approverId: string | null;
  approvalDate: string | null;
  createdAt: string | null;
  updatedAt: string | null;

  constructor(model: InstallationReportModel) {
    this.reportId = model.reportId;
    this.workOrderId = model.workOrderId;
    this.solicitudId = model.solicitudId;
    this.serviceType = model.serviceType;
    this.result = model.result;
    this.installationDate = model.installationDate;
    this.meterNumber = model.meterNumber;
    this.initialReading = model.initialReading;
    this.securitySeal = model.securitySeal;
    this.connectionDiameter = model.connectionDiameter;
    this.geomMeter = model.geomMeter;
    this.waterDetail = model.waterDetail
      ? new WaterInstallationDetailResponseDto(model.waterDetail)
      : null;
    this.sewerDetail = model.sewerDetail
      ? new SewerInstallationDetailResponseDto(model.sewerDetail)
      : null;
    this.finalConditions = model.finalConditions;
    this.observations = model.observations;
    this.clientSignatureUrl = model.clientSignatureUrl;
    this.approved = model.approved;
    this.approverId = model.approverId;
    this.approvalDate = model.approvalDate;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }
}
