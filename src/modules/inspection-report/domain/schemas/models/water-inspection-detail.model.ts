import {
  InspectionServiceType,
  WaterMainMaterial,
} from '../../enums/inspection-report.enums';

export interface WaterInspectionDetailProps {
  readonly connectionDiameter: string;
  readonly waterMainMaterial: WaterMainMaterial | null;
  readonly estimatedPressurePsi: number | null;
  readonly createdAt?: string | null;
  readonly updatedAt?: string | null;
}

export class WaterInspectionDetailModel {
  public readonly serviceType: InspectionServiceType.AGUA_POTABLE =
    InspectionServiceType.AGUA_POTABLE;
  public readonly connectionDiameter: string;
  public readonly waterMainMaterial: WaterMainMaterial | null;
  public readonly estimatedPressurePsi: number | null;
  public readonly createdAt: string | null;
  public readonly updatedAt: string | null;

  constructor(props: WaterInspectionDetailProps) {
    this.connectionDiameter = props.connectionDiameter;
    this.waterMainMaterial = props.waterMainMaterial;
    this.estimatedPressurePsi = props.estimatedPressurePsi;
    this.createdAt = props.createdAt ?? null;
    this.updatedAt = props.updatedAt ?? null;
  }
}
