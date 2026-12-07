import {
  BoxCoverMaterial,
  InstallationServiceType,
  IntervenedSurfaceType,
  JunctionType,
  PipeMaterial,
  SewerSystemType,
} from '../../enums/installation-report.enums';

export interface SewerInstallationDetailProps {
  readonly systemType: SewerSystemType;
  readonly pipeDiameter: string;
  readonly pipeMaterial: PipeMaterial;
  readonly connectionLengthMeters: number;
  readonly junctionDepthMeters: number | null;
  readonly junctionType: JunctionType;
  readonly hasInspectionBox: boolean;
  readonly inspectionBoxDimension: string | null;
  readonly boxCoverMaterial: BoxCoverMaterial | null;
  readonly intervenedSurfaceType: IntervenedSurfaceType;
  readonly requiresSurfaceRestoration: boolean;
  readonly geomInspectionBox: string | null;
  readonly geomJunctionPoint: string | null;
  readonly createdAt?: string | null;
  readonly updatedAt?: string | null;
}

export class SewerInstallationDetailModel {
  public readonly serviceType: InstallationServiceType.ALCANTARILLADO =
    InstallationServiceType.ALCANTARILLADO;
  public readonly systemType: SewerSystemType;
  public readonly pipeDiameter: string;
  public readonly pipeMaterial: PipeMaterial;
  public readonly connectionLengthMeters: number;
  public readonly junctionDepthMeters: number | null;
  public readonly junctionType: JunctionType;
  public readonly hasInspectionBox: boolean;
  public readonly inspectionBoxDimension: string | null;
  public readonly boxCoverMaterial: BoxCoverMaterial | null;
  public readonly intervenedSurfaceType: IntervenedSurfaceType;
  public readonly requiresSurfaceRestoration: boolean;
  public readonly geomInspectionBox: string | null;
  public readonly geomJunctionPoint: string | null;
  public readonly createdAt: string | null;
  public readonly updatedAt: string | null;

  constructor(props: SewerInstallationDetailProps) {
    this.systemType = props.systemType;
    this.pipeDiameter = props.pipeDiameter;
    this.pipeMaterial = props.pipeMaterial;
    this.connectionLengthMeters = props.connectionLengthMeters;
    this.junctionDepthMeters = props.junctionDepthMeters;
    this.junctionType = props.junctionType;
    this.hasInspectionBox = props.hasInspectionBox;
    this.inspectionBoxDimension = props.inspectionBoxDimension;
    this.boxCoverMaterial = props.boxCoverMaterial;
    this.intervenedSurfaceType = props.intervenedSurfaceType;
    this.requiresSurfaceRestoration = props.requiresSurfaceRestoration;
    this.geomInspectionBox = props.geomInspectionBox;
    this.geomJunctionPoint = props.geomJunctionPoint;
    this.createdAt = props.createdAt ?? null;
    this.updatedAt = props.updatedAt ?? null;
  }
}
