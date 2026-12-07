import {
  InspectionServiceType,
  SewerCollectorMaterial,
  SewerSystemType,
} from '../../enums/inspection-report.enums';

export interface SewerInspectionDetailProps {
  readonly systemType: SewerSystemType;
  readonly pipeDiameter: string;
  readonly collectorDepthMeters: number;
  readonly gravityDischarge: boolean;
  readonly requiresInspectionBox: boolean;
  readonly collectorMainMaterial: SewerCollectorMaterial | null;
  readonly createdAt?: string | null;
  readonly updatedAt?: string | null;
}

export class SewerInspectionDetailModel {
  public readonly serviceType: InspectionServiceType.ALCANTARILLADO =
    InspectionServiceType.ALCANTARILLADO;
  public readonly systemType: SewerSystemType;
  public readonly pipeDiameter: string;
  public readonly collectorDepthMeters: number;
  public readonly gravityDischarge: boolean;
  public readonly requiresInspectionBox: boolean;
  public readonly collectorMainMaterial: SewerCollectorMaterial | null;
  public readonly createdAt: string | null;
  public readonly updatedAt: string | null;

  constructor(props: SewerInspectionDetailProps) {
    this.systemType = props.systemType;
    this.pipeDiameter = props.pipeDiameter;
    this.collectorDepthMeters = props.collectorDepthMeters;
    this.gravityDischarge = props.gravityDischarge;
    this.requiresInspectionBox = props.requiresInspectionBox;
    this.collectorMainMaterial = props.collectorMainMaterial;
    this.createdAt = props.createdAt ?? null;
    this.updatedAt = props.updatedAt ?? null;
  }
}
