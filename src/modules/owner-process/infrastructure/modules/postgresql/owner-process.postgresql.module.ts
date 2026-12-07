import { Module } from '@nestjs/common';
import { DatabasePersistenceModule } from '../../../../../shared/connections/database/database-persistence.module';
import { KafkaServiceModule } from '../../../../../shared/kafka/kafka-service.module';
import { NotificationSharedModule } from '../../../../../shared/notifications/notification-shared.module';
import { OWNER_PROCESS_REPOSITORY } from '../../../domain/contracts/owner-process.interface.repository';
import { OwnerProcessPostgreSQLPersistence } from '../../repositories/postgresql/persistence/owner-process.postgresql.persistence';
import { OwnerProcessController } from '../../controllers/owner-process.controller';
import { GetOwnerChangeRequirementsUseCase } from '../../../application/usecases/GetOwnerChangeRequirementsUseCase';
import { SubmitOwnerChangeRequestUseCase } from '../../../application/usecases/SubmitOwnerChangeRequestUseCase';
import { ValidateOwnerChangeDocumentsUseCase } from '../../../application/usecases/ValidateOwnerChangeDocumentsUseCase';
import { ResubmitOwnerChangeDocumentsUseCase } from '../../../application/usecases/ResubmitOwnerChangeDocumentsUseCase';
import { UploadOwnerPaymentReceiptUseCase } from '../../../application/usecases/UploadOwnerPaymentReceiptUseCase';
import { ValidateOwnerPaymentReceiptUseCase } from '../../../application/usecases/ValidateOwnerPaymentReceiptUseCase';
import { AdvanceOwnerChangeStatusUseCase } from '../../../application/usecases/AdvanceOwnerChangeStatusUseCase';
import { ExecuteDirectOwnerChangeUseCase } from '../../../application/usecases/ExecuteDirectOwnerChangeUseCase';
import { GetCurrentOwnerUseCase } from '../../../application/usecases/GetCurrentOwnerUseCase';
import { GetOwnerHistoryByConnectionUseCase } from '../../../application/usecases/GetOwnerHistoryByConnectionUseCase';
import { GetOwnerHistoryByClientUseCase } from '../../../application/usecases/GetOwnerHistoryByClientUseCase';
import { ListOwnerChangeRequestsUseCase } from '../../../application/usecases/ListOwnerChangeRequestsUseCase';
import { GetOwnerChangeRequestDetailUseCase } from '../../../application/usecases/GetOwnerChangeRequestDetailUseCase';

@Module({
  imports: [
    DatabasePersistenceModule,
    KafkaServiceModule,
    NotificationSharedModule,
  ],
  controllers: [OwnerProcessController],
  providers: [
    GetOwnerChangeRequirementsUseCase,
    SubmitOwnerChangeRequestUseCase,
    ValidateOwnerChangeDocumentsUseCase,
    ResubmitOwnerChangeDocumentsUseCase,
    UploadOwnerPaymentReceiptUseCase,
    ValidateOwnerPaymentReceiptUseCase,
    AdvanceOwnerChangeStatusUseCase,
    ExecuteDirectOwnerChangeUseCase,
    GetCurrentOwnerUseCase,
    GetOwnerHistoryByConnectionUseCase,
    GetOwnerHistoryByClientUseCase,
    ListOwnerChangeRequestsUseCase,
    GetOwnerChangeRequestDetailUseCase,
    {
      provide: OWNER_PROCESS_REPOSITORY,
      useClass: OwnerProcessPostgreSQLPersistence,
    },
  ],
  exports: [
    GetOwnerChangeRequirementsUseCase,
    SubmitOwnerChangeRequestUseCase,
    ValidateOwnerChangeDocumentsUseCase,
    ResubmitOwnerChangeDocumentsUseCase,
    UploadOwnerPaymentReceiptUseCase,
    ValidateOwnerPaymentReceiptUseCase,
    AdvanceOwnerChangeStatusUseCase,
    ExecuteDirectOwnerChangeUseCase,
    GetCurrentOwnerUseCase,
    GetOwnerHistoryByConnectionUseCase,
    GetOwnerHistoryByClientUseCase,
    ListOwnerChangeRequestsUseCase,
    GetOwnerChangeRequestDetailUseCase,
    OWNER_PROCESS_REPOSITORY,
  ],
})
export class OwnerProcessPostgreSQLModule {}
