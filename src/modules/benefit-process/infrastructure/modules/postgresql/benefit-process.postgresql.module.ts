import { Module } from '@nestjs/common';
import { DatabasePersistenceModule } from '../../../../../shared/connections/database/database-persistence.module';
import { KafkaServiceModule } from '../../../../../shared/kafka/kafka-service.module';
import { NotificationSharedModule } from '../../../../../shared/notifications/notification-shared.module';
import { BENEFIT_PROCESS_REPOSITORY } from '../../../domain/contracts/benefit-process.interface.repository';
import { BenefitProcessPostgreSQLPersistence } from '../../repositories/postgresql/persistence/benefit-process.postgresql.persistence';
import { BenefitProcessController } from '../../controllers/benefit-process.controller';
import { GetBenefitRequirementsUseCase } from '../../../application/usecases/GetBenefitRequirementsUseCase';
import { SubmitBenefitRequestUseCase } from '../../../application/usecases/SubmitBenefitRequestUseCase';
import { ValidateBenefitDocumentsUseCase } from '../../../application/usecases/ValidateBenefitDocumentsUseCase';
import { ResubmitBenefitDocumentsUseCase } from '../../../application/usecases/ResubmitBenefitDocumentsUseCase';
import { AdvanceBenefitStatusUseCase } from '../../../application/usecases/AdvanceBenefitStatusUseCase';
import { ExecuteDirectBenefitUseCase } from '../../../application/usecases/ExecuteDirectBenefitUseCase';
import { RevokeBenefitUseCase } from '../../../application/usecases/RevokeBenefitUseCase';
import { GetConnectionBenefitStatusUseCase } from '../../../application/usecases/GetConnectionBenefitStatusUseCase';
import { ListBenefitRequestsUseCase } from '../../../application/usecases/ListBenefitRequestsUseCase';
import { GetBenefitRequestDetailUseCase } from '../../../application/usecases/GetBenefitRequestDetailUseCase';
import { ListBenefitRecordsUseCase } from '../../../application/usecases/ListBenefitRecordsUseCase';
import { GetBenefitRecordsByConnectionUseCase } from '../../../application/usecases/GetBenefitRecordsByConnectionUseCase';

@Module({
  imports: [
    DatabasePersistenceModule,
    KafkaServiceModule,
    NotificationSharedModule,
  ],
  controllers: [BenefitProcessController],
  providers: [
    GetBenefitRequirementsUseCase,
    SubmitBenefitRequestUseCase,
    ValidateBenefitDocumentsUseCase,
    ResubmitBenefitDocumentsUseCase,
    AdvanceBenefitStatusUseCase,
    ExecuteDirectBenefitUseCase,
    RevokeBenefitUseCase,
    GetConnectionBenefitStatusUseCase,
    ListBenefitRequestsUseCase,
    GetBenefitRequestDetailUseCase,
    ListBenefitRecordsUseCase,
    GetBenefitRecordsByConnectionUseCase,
    {
      provide: BENEFIT_PROCESS_REPOSITORY,
      useClass: BenefitProcessPostgreSQLPersistence,
    },
  ],
  exports: [
    GetBenefitRequirementsUseCase,
    SubmitBenefitRequestUseCase,
    ValidateBenefitDocumentsUseCase,
    ResubmitBenefitDocumentsUseCase,
    AdvanceBenefitStatusUseCase,
    ExecuteDirectBenefitUseCase,
    RevokeBenefitUseCase,
    GetConnectionBenefitStatusUseCase,
    ListBenefitRequestsUseCase,
    GetBenefitRequestDetailUseCase,
    ListBenefitRecordsUseCase,
    GetBenefitRecordsByConnectionUseCase,
    BENEFIT_PROCESS_REPOSITORY,
  ],
})
export class BenefitProcessPostgreSQLModule {}
