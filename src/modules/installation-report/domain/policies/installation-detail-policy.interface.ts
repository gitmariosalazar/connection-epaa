import { InstallationServiceType } from '../enums/installation-report.enums';
import { SewerInstallationDetailModel } from '../schemas/models/sewer-installation-detail.model';
import { WaterInstallationDetailModel } from '../schemas/models/water-installation-detail.model';

export interface WaterDetailInput {
  readonly meterNumber?: string | null;
  readonly meterBrand?: string | null;
  readonly meterModel?: string | null;
  readonly initialReading?: number | null;
  readonly securitySeal?: string | null;
  readonly connectionDiameter?: string | null;
  readonly networkPressurePsi?: number | null;
  readonly meterLocation?: string | null;
  readonly geomMeter?: string | null;
}

export interface SewerDetailInput {
  readonly systemType?: string | null;
  readonly pipeDiameter?: string | null;
  readonly pipeMaterial?: string | null;
  readonly connectionLengthMeters?: number | null;
  readonly junctionDepthMeters?: number | null;
  readonly junctionType?: string | null;
  readonly hasInspectionBox?: boolean | null;
  readonly inspectionBoxDimension?: string | null;
  readonly boxCoverMaterial?: string | null;
  readonly intervenedSurfaceType?: string | null;
  readonly requiresSurfaceRestoration?: boolean | null;
  readonly geomInspectionBox?: string | null;
  readonly geomJunctionPoint?: string | null;
}

export interface InstallationDetailSubmissionInput {
  readonly isSuccessful: boolean;
  readonly waterDetail?: WaterDetailInput | null;
  readonly sewerDetail?: SewerDetailInput | null;
  readonly legacyWater?: WaterDetailInput;
}

export interface BuiltInstallationDetails {
  readonly waterDetail: WaterInstallationDetailModel | null;
  readonly sewerDetail: SewerInstallationDetailModel | null;
}

export interface IInstallationDetailPolicy {
  readonly serviceType: InstallationServiceType;
  validateAndBuild(
    input: InstallationDetailSubmissionInput,
  ): BuiltInstallationDetails;
}
