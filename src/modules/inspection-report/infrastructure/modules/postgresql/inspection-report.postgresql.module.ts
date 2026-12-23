import { Module } from '@nestjs/common';
import { DatabasePersistenceModule } from '../../../../../shared/connections/database/database-persistence.module';
import { KafkaServiceModule } from '../../../../../shared/kafka/kafka-service.module';
import { NotificationSharedModule } from '../../../../../shared/notifications/notification-shared.module';
import {
  ApproveInspectionReportUseCase,
  GetInspectionReportByWorkOrderUseCase,
  GetWorkOrderInspectionDetailByOrderCodeOrRequestNumberUseCase,
  SubmitInspectionReportUseCase,
  UploadSignedInspectionReportUseCase,
} from '../../../application/usecases/InspectionReportUseCases';
import {
  INSPECTION_DETAIL_POLICY_REGISTRY,
  InspectionDetailPolicyRegistry,
} from '../../../domain/policies/inspection-detail-policy.registry';
import { SewerInspectionDetailPolicy } from '../../../domain/policies/sewer-inspection-detail.policy';
import { WaterInspectionDetailPolicy } from '../../../domain/policies/water-inspection-detail.policy';
import { InspectionReportController } from '../../controllers/inspection-report.controller';
import { InspectionReportPostgreSQLPersistence } from '../../repositories/postgresql/persistence/inspection-report.postgresql.persistence';
import {
  IInspectionDetailPersistenceStrategy,
  INSPECTION_DETAIL_PERSISTENCE_STRATEGIES,
} from '../../repositories/postgresql/strategies/inspection-detail-persistence.strategy.interface';
import { SewerInspectionDetailPersistenceStrategy } from '../../repositories/postgresql/strategies/sewer-inspection-detail.persistence.strategy';
import { WaterInspectionDetailPersistenceStrategy } from '../../repositories/postgresql/strategies/water-inspection-detail.persistence.strategy';

@Module({
  imports: [
    KafkaServiceModule,
    DatabasePersistenceModule,
    NotificationSharedModule,
  ],
  controllers: [InspectionReportController],
  providers: [
    // Domain validation policies (OCP / DIP)
    WaterInspectionDetailPolicy,
    SewerInspectionDetailPolicy,
    {
      provide: INSPECTION_DETAIL_POLICY_REGISTRY,
      useFactory: (
        waterPolicy: WaterInspectionDetailPolicy,
        sewerPolicy: SewerInspectionDetailPolicy,
      ): InspectionDetailPolicyRegistry =>
        new InspectionDetailPolicyRegistry([waterPolicy, sewerPolicy]),
      inject: [WaterInspectionDetailPolicy, SewerInspectionDetailPolicy],
    },

    // Infrastructure persistence strategies (OCP / SRP)
    WaterInspectionDetailPersistenceStrategy,
    SewerInspectionDetailPersistenceStrategy,
    {
      provide: INSPECTION_DETAIL_PERSISTENCE_STRATEGIES,
      useFactory: (
        waterStrategy: WaterInspectionDetailPersistenceStrategy,
        sewerStrategy: SewerInspectionDetailPersistenceStrategy,
      ): readonly IInspectionDetailPersistenceStrategy[] => [
        waterStrategy,
        sewerStrategy,
      ],
      inject: [
        WaterInspectionDetailPersistenceStrategy,
        SewerInspectionDetailPersistenceStrategy,
      ],
    },

    // Application use cases
    SubmitInspectionReportUseCase,
    ApproveInspectionReportUseCase,
    UploadSignedInspectionReportUseCase,
    GetInspectionReportByWorkOrderUseCase,
    GetWorkOrderInspectionDetailByOrderCodeOrRequestNumberUseCase,

    // Repository binding (DIP)
    {
      provide: 'InterfaceInspectionReportRepository',
      useClass: InspectionReportPostgreSQLPersistence,
    },
  ],
})
export class InspectionReportPostgreSQLModule {}
