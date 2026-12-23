import {
  InspectionServiceType,
  RoadSurfaceType,
  SewerCollectorMaterial,
  SewerSystemType,
  WaterMainMaterial,
} from '../../../domain/enums/inspection-report.enums';
import { InspectionReportModel } from '../../../domain/schemas/models/InspectionReportModel';
import { SewerInspectionDetailModel } from '../../../domain/schemas/models/sewer-inspection-detail.model';
import { WaterInspectionDetailModel } from '../../../domain/schemas/models/water-inspection-detail.model';

export class WaterInspectionDetailResponseDto {
  connectionDiameter: string;
  waterMainMaterial: WaterMainMaterial | null;
  estimatedPressurePsi: number | null;
  createdAt: string | null;
  updatedAt: string | null;

  constructor(model: WaterInspectionDetailModel) {
    this.connectionDiameter = model.connectionDiameter;
    this.waterMainMaterial = model.waterMainMaterial;
    this.estimatedPressurePsi = model.estimatedPressurePsi;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }
}

export class SewerInspectionDetailResponseDto {
  systemType: SewerSystemType;
  pipeDiameter: string;
  collectorDepthMeters: number;
  gravityDischarge: boolean;
  requiresInspectionBox: boolean;
  collectorMainMaterial: SewerCollectorMaterial | null;
  createdAt: string | null;
  updatedAt: string | null;

  constructor(model: SewerInspectionDetailModel) {
    this.systemType = model.systemType;
    this.pipeDiameter = model.pipeDiameter;
    this.collectorDepthMeters = model.collectorDepthMeters;
    this.gravityDischarge = model.gravityDischarge;
    this.requiresInspectionBox = model.requiresInspectionBox;
    this.collectorMainMaterial = model.collectorMainMaterial;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }
}

export class InspectionReportResponseDto {
  reportId: string | null;
  workOrderId: string;
  solicitudId: string;
  serviceType: InspectionServiceType;
  roadSurfaceType: RoadSurfaceType;
  requiresStreetCrossing: boolean;
  result: string;
  networkDistanceM: number | null;
  // Campo legacy plano de agua potable (compatibilidad retroactiva)
  connectionDiameter: string | null;
  terrainConditions: string | null;
  observations: string | null;
  geomAcometida: string | null;
  materialCost: number | null;
  laborCost: number | null;
  totalCost: number | null;
  // Detalles polimórficos 1:1
  waterDetail: WaterInspectionDetailResponseDto | null;
  sewerDetail: SewerInspectionDetailResponseDto | null;
  signedReportUrl: string | null;
  approved: boolean | null;
  rejectionReason: string | null;
  approverId: string | null;
  approvalDate: string | null;
  createdAt: string | null;
  updatedAt: string | null;

  constructor(model: InspectionReportModel) {
    this.reportId = model.reportId;
    this.workOrderId = model.workOrderId;
    this.solicitudId = model.solicitudId;
    this.serviceType = model.serviceType;
    this.roadSurfaceType = model.roadSurfaceType;
    this.requiresStreetCrossing = model.requiresStreetCrossing;
    this.result = model.result;
    this.networkDistanceM = model.networkDistanceM;
    this.connectionDiameter = model.connectionDiameter;
    this.terrainConditions = model.terrainConditions;
    this.observations = model.observations;
    this.geomAcometida = model.geomAcometida;
    this.materialCost = model.materialCost;
    this.laborCost = model.laborCost;
    this.totalCost = model.totalCost;
    this.waterDetail = model.waterDetail
      ? new WaterInspectionDetailResponseDto(model.waterDetail)
      : null;
    this.sewerDetail = model.sewerDetail
      ? new SewerInspectionDetailResponseDto(model.sewerDetail)
      : null;
    this.signedReportUrl = model.signedReportUrl;
    this.approved = model.approved;
    this.rejectionReason = model.rejectionReason;
    this.approverId = model.approverId;
    this.approvalDate = model.approvalDate;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }
}
