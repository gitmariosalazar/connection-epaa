import { InspectionServiceType } from '../enums/inspection-report.enums';
import { SewerInspectionDetailModel } from '../schemas/models/sewer-inspection-detail.model';
import { WaterInspectionDetailModel } from '../schemas/models/water-inspection-detail.model';

export interface WaterInspectionDetailInput {
  readonly connectionDiameter?: string | null;
  readonly waterMainMaterial?: string | null;
  readonly estimatedPressurePsi?: number | null;
  readonly requiresStreetCrossing?: boolean | null;
}

export interface SewerInspectionDetailInput {
  readonly systemType?: string | null;
  readonly pipeDiameter?: string | null;
  readonly collectorDepthMeters?: number | null;
  readonly gravityDischarge?: boolean | null;
  readonly requiresInspectionBox?: boolean | null;
  readonly collectorMainMaterial?: string | null;
  readonly requiresStreetCrossing?: boolean | null;
}

export interface InspectionDetailSubmissionInput {
  readonly isFeasible: boolean;
  readonly waterDetail?: WaterInspectionDetailInput | null;
  readonly sewerDetail?: SewerInspectionDetailInput | null;
  readonly legacyWater?: WaterInspectionDetailInput;
}

export interface BuiltInspectionDetails {
  readonly waterDetail: WaterInspectionDetailModel | null;
  readonly sewerDetail: SewerInspectionDetailModel | null;
}

export interface IInspectionDetailPolicy {
  readonly serviceType: InspectionServiceType;
  validateAndBuild(
    input: InspectionDetailSubmissionInput,
  ): BuiltInspectionDetails;
}
