import {
  InspectionServiceType,
  RoadSurfaceType,
} from '../../enums/inspection-report.enums';
import { InspectionReportDomainError } from '../../errors/inspection-report.domain-error';
import { SewerInspectionDetailModel } from './sewer-inspection-detail.model';
import { WaterInspectionDetailModel } from './water-inspection-detail.model';

export type InspectionReportDetailModel =
  | WaterInspectionDetailModel
  | SewerInspectionDetailModel;

export interface InspectionReportProps {
  readonly reportId: string | null;
  readonly workOrderId: string;
  readonly solicitudId: string;
  readonly serviceType: InspectionServiceType;
  readonly roadSurfaceType: RoadSurfaceType;
  readonly requiresStreetCrossing: boolean;
  readonly result: string;
  readonly networkDistanceM: number | null;
  readonly terrainConditions: string | null;
  readonly observations: string | null;
  readonly geomAcometida: string | null;
  readonly materialCost: number | null;
  readonly laborCost: number | null;
  readonly totalCost?: number | null;
  readonly waterDetail: WaterInspectionDetailModel | null;
  readonly sewerDetail: SewerInspectionDetailModel | null;
  readonly signedReportUrl?: string | null;
  readonly approved: boolean | null;
  readonly rejectionReason: string | null;
  readonly approverId: string | null;
  readonly approvalDate: string | null;
  readonly createdAt?: string | null;
  readonly updatedAt?: string | null;
}

export class InspectionReportModel {
  public readonly reportId: string | null;
  public readonly workOrderId: string;
  public readonly solicitudId: string;
  public readonly serviceType: InspectionServiceType;
  public readonly roadSurfaceType: RoadSurfaceType;
  public readonly requiresStreetCrossing: boolean;
  public readonly result: string;
  public readonly networkDistanceM: number | null;
  public readonly terrainConditions: string | null;
  public readonly observations: string | null;
  public readonly geomAcometida: string | null;
  public readonly materialCost: number | null;
  public readonly laborCost: number | null;
  public readonly totalCost: number | null;
  public readonly waterDetail: WaterInspectionDetailModel | null;
  public readonly sewerDetail: SewerInspectionDetailModel | null;
  public readonly signedReportUrl: string | null;
  public readonly approved: boolean | null;
  public readonly rejectionReason: string | null;
  public readonly approverId: string | null;
  public readonly approvalDate: string | null;
  public readonly createdAt: string | null;
  public readonly updatedAt: string | null;

  constructor(props: InspectionReportProps) {
    if (
      props.serviceType === InspectionServiceType.AGUA_POTABLE &&
      props.sewerDetail !== null
    ) {
      throw new InspectionReportDomainError(
        'Un informe de inspección de AGUA_POTABLE no puede contener detalle de ALCANTARILLADO',
      );
    }
    if (
      props.serviceType === InspectionServiceType.ALCANTARILLADO &&
      props.waterDetail !== null
    ) {
      throw new InspectionReportDomainError(
        'Un informe de inspección de ALCANTARILLADO no puede contener detalle de AGUA_POTABLE',
      );
    }

    this.reportId = props.reportId;
    this.workOrderId = props.workOrderId;
    this.solicitudId = props.solicitudId;
    this.serviceType = props.serviceType;
    this.roadSurfaceType = props.roadSurfaceType;
    this.requiresStreetCrossing = props.requiresStreetCrossing;
    this.result = props.result;
    this.networkDistanceM = props.networkDistanceM;
    this.terrainConditions = props.terrainConditions;
    this.observations = props.observations;
    this.geomAcometida = props.geomAcometida;
    this.materialCost = props.materialCost;
    this.laborCost = props.laborCost;
    this.totalCost =
      props.totalCost !== undefined
        ? props.totalCost
        : props.materialCost !== null && props.laborCost !== null
          ? props.materialCost + props.laborCost
          : null;
    this.waterDetail = props.waterDetail;
    this.sewerDetail = props.sewerDetail;
    this.signedReportUrl = props.signedReportUrl ?? null;
    this.approved = props.approved;
    this.rejectionReason = props.rejectionReason;
    this.approverId = props.approverId;
    this.approvalDate = props.approvalDate;
    this.createdAt = props.createdAt ?? null;
    this.updatedAt = props.updatedAt ?? null;
  }

  get detail(): InspectionReportDetailModel | null {
    return this.serviceType === InspectionServiceType.AGUA_POTABLE
      ? this.waterDetail
      : this.sewerDetail;
  }

  get connectionDiameter(): string | null {
    return this.waterDetail?.connectionDiameter ?? null;
  }
}
