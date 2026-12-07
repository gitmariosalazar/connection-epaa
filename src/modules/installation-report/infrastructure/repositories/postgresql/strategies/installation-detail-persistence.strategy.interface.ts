import { IDatabaseClient } from '../../../../../../shared/connections/database/abstract/abstract.database';
import { InstallationServiceType } from '../../../../domain/enums/installation-report.enums';
import { InstallationReportModel } from '../../../../domain/schemas/models/InstallationReportModel';
import { SewerInstallationDetailModel } from '../../../../domain/schemas/models/sewer-installation-detail.model';
import { WaterInstallationDetailModel } from '../../../../domain/schemas/models/water-installation-detail.model';

export const INSTALLATION_DETAIL_PERSISTENCE_STRATEGIES =
  'INSTALLATION_DETAIL_PERSISTENCE_STRATEGIES';

export interface PersistedInstallationDetails {
  readonly waterDetail: WaterInstallationDetailModel | null;
  readonly sewerDetail: SewerInstallationDetailModel | null;
}

export interface IInstallationDetailPersistenceStrategy {
  readonly serviceType: InstallationServiceType;

  upsertDetail(
    client: IDatabaseClient,
    reportId: string,
    report: InstallationReportModel,
  ): Promise<PersistedInstallationDetails>;

  deleteDetail(client: IDatabaseClient, reportId: string): Promise<void>;
}
