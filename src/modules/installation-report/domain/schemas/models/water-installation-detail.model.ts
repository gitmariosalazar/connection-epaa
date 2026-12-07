import {
  InstallationServiceType,
  MeterLocation,
} from '../../enums/installation-report.enums';

export interface WaterInstallationDetailProps {
  readonly meterNumber: string;
  readonly meterBrand: string | null;
  readonly meterModel: string | null;
  readonly initialReading: number;
  readonly securitySeal: string;
  readonly connectionDiameter: string;
  readonly networkPressurePsi: number | null;
  readonly meterLocation: MeterLocation;
  readonly geomMeter: string | null;
  readonly createdAt?: string | null;
  readonly updatedAt?: string | null;
}

export class WaterInstallationDetailModel {
  public readonly serviceType: InstallationServiceType.AGUA_POTABLE =
    InstallationServiceType.AGUA_POTABLE;
  public readonly meterNumber: string;
  public readonly meterBrand: string | null;
  public readonly meterModel: string | null;
  public readonly initialReading: number;
  public readonly securitySeal: string;
  public readonly connectionDiameter: string;
  public readonly networkPressurePsi: number | null;
  public readonly meterLocation: MeterLocation;
  public readonly geomMeter: string | null;
  public readonly createdAt: string | null;
  public readonly updatedAt: string | null;

  constructor(props: WaterInstallationDetailProps) {
    this.meterNumber = props.meterNumber;
    this.meterBrand = props.meterBrand;
    this.meterModel = props.meterModel;
    this.initialReading = props.initialReading;
    this.securitySeal = props.securitySeal;
    this.connectionDiameter = props.connectionDiameter;
    this.networkPressurePsi = props.networkPressurePsi;
    this.meterLocation = props.meterLocation;
    this.geomMeter = props.geomMeter;
    this.createdAt = props.createdAt ?? null;
    this.updatedAt = props.updatedAt ?? null;
  }
}
