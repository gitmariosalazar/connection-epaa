import { Module } from '@nestjs/common';
import { DatabasePersistenceModule } from '../../../../../shared/connections/database/database-persistence.module';
import {
  GetInstallationReportByWorkOrderUseCase,
  GetWorkOrderInstallationDetailByOrderCodeOrRequestNumberUseCase,
  SubmitInstallationReportUseCase,
} from '../../../application/usecases/InstallationReportUseCases';
import {
  INSTALLATION_DETAIL_POLICY_REGISTRY,
  InstallationDetailPolicyRegistry,
} from '../../../domain/policies/installation-detail-policy.registry';
import { SewerInstallationDetailPolicy } from '../../../domain/policies/sewer-installation-detail.policy';
import { WaterInstallationDetailPolicy } from '../../../domain/policies/water-installation-detail.policy';
import { InstallationReportController } from '../../controllers/installation-report.controller';
import { InstallationReportPostgreSQLPersistence } from '../../repositories/postgresql/persistence/installation-report.postgresql.persistence';
import {
  IInstallationDetailPersistenceStrategy,
  INSTALLATION_DETAIL_PERSISTENCE_STRATEGIES,
} from '../../repositories/postgresql/strategies/installation-detail-persistence.strategy.interface';
import { SewerInstallationDetailPersistenceStrategy } from '../../repositories/postgresql/strategies/sewer-installation-detail.persistence.strategy';
import { WaterInstallationDetailPersistenceStrategy } from '../../repositories/postgresql/strategies/water-installation-detail.persistence.strategy';

@Module({
  imports: [DatabasePersistenceModule],
  controllers: [InstallationReportController],
  providers: [
    // Domain validation policies (OCP / DIP)
    WaterInstallationDetailPolicy,
    SewerInstallationDetailPolicy,
    {
      provide: INSTALLATION_DETAIL_POLICY_REGISTRY,
      useFactory: (
        waterPolicy: WaterInstallationDetailPolicy,
        sewerPolicy: SewerInstallationDetailPolicy,
      ): InstallationDetailPolicyRegistry =>
        new InstallationDetailPolicyRegistry([waterPolicy, sewerPolicy]),
      inject: [WaterInstallationDetailPolicy, SewerInstallationDetailPolicy],
    },

    // Infrastructure persistence strategies (OCP / SRP)
    WaterInstallationDetailPersistenceStrategy,
    SewerInstallationDetailPersistenceStrategy,
    {
      provide: INSTALLATION_DETAIL_PERSISTENCE_STRATEGIES,
      useFactory: (
        waterStrategy: WaterInstallationDetailPersistenceStrategy,
        sewerStrategy: SewerInstallationDetailPersistenceStrategy,
      ): readonly IInstallationDetailPersistenceStrategy[] => [
        waterStrategy,
        sewerStrategy,
      ],
      inject: [
        WaterInstallationDetailPersistenceStrategy,
        SewerInstallationDetailPersistenceStrategy,
      ],
    },

    // Application use cases
    SubmitInstallationReportUseCase,
    GetInstallationReportByWorkOrderUseCase,
    GetWorkOrderInstallationDetailByOrderCodeOrRequestNumberUseCase,

    // Repository binding (DIP)
    {
      provide: 'InterfaceInstallationReportRepository',
      useClass: InstallationReportPostgreSQLPersistence,
    },
  ],
})
export class InstallationReportPostgreSQLModule {}
