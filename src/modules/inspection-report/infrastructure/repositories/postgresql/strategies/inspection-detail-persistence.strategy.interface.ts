import { IDatabaseClient } from '../../../../../../shared/connections/database/abstract/abstract.database';
import { InspectionServiceType } from '../../../../domain/enums/inspection-report.enums';
import { InspectionReportModel } from '../../../../domain/schemas/models/InspectionReportModel';
import { SewerInspectionDetailModel } from '../../../../domain/schemas/models/sewer-inspection-detail.model';
import { WaterInspectionDetailModel } from '../../../../domain/schemas/models/water-inspection-detail.model';

export const INSPECTION_DETAIL_PERSISTENCE_STRATEGIES =
  'INSPECTION_DETAIL_PERSISTENCE_STRATEGIES';

export interface PersistedInspectionDetails {
  readonly waterDetail: WaterInspectionDetailModel | null;
  readonly sewerDetail: SewerInspectionDetailModel | null;
}

export interface IInspectionDetailPersistenceStrategy {
  readonly serviceType: InspectionServiceType;

  upsertDetail(
    client: IDatabaseClient,
    reportId: string,
    report: InspectionReportModel,
  ): Promise<PersistedInspectionDetails>;

  deleteDetail(client: IDatabaseClient, reportId: string): Promise<void>;
}
