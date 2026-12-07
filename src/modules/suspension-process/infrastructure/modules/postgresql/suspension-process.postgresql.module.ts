import { Module } from '@nestjs/common';
import { DatabasePersistenceModule } from '../../../../../shared/connections/database/database-persistence.module';
import { KafkaServiceModule } from '../../../../../shared/kafka/kafka-service.module';
import { NotificationSharedModule } from '../../../../../shared/notifications/notification-shared.module';
import { KafkaConnectionSuspendedEventPublisher } from '../../../../state-history/infrastructure/publishers/kafka-connection-suspended.publisher';
import { SUSPENSION_PROCESS_REPOSITORY } from '../../../domain/contracts/suspension-process.interface.repository';
import { SuspensionProcessPostgreSQLPersistence } from '../../repositories/postgresql/persistence/suspension-process.postgresql.persistence';
import { SuspensionProcessController } from '../../controllers/suspension-process.controller';
import { GetSuspensionRequirementsUseCase } from '../../../application/usecases/GetSuspensionRequirementsUseCase';
import { SubmitSuspensionRequestUseCase } from '../../../application/usecases/SubmitSuspensionRequestUseCase';
import { ValidateSuspensionDocumentsUseCase } from '../../../application/usecases/ValidateSuspensionDocumentsUseCase';
import { ResubmitSuspensionDocumentsUseCase } from '../../../application/usecases/ResubmitSuspensionDocumentsUseCase';
import { UploadSuspensionPaymentReceiptUseCase } from '../../../application/usecases/UploadSuspensionPaymentReceiptUseCase';
import { ValidateSuspensionPaymentReceiptUseCase } from '../../../application/usecases/ValidateSuspensionPaymentReceiptUseCase';
import { IssueSuspensionCutOrderUseCase } from '../../../application/usecases/IssueSuspensionCutOrderUseCase';
import { UploadSuspensionFieldEvidenceUseCase } from '../../../application/usecases/UploadSuspensionFieldEvidenceUseCase';
import { AdvanceSuspensionStatusUseCase } from '../../../application/usecases/AdvanceSuspensionStatusUseCase';
import { ExecuteDirectSuspensionUseCase } from '../../../application/usecases/ExecuteDirectSuspensionUseCase';
import { GetConnectionSuspensionStatusUseCase } from '../../../application/usecases/GetConnectionSuspensionStatusUseCase';
import { GetSuspensionHistoryUseCase } from '../../../application/usecases/GetSuspensionHistoryUseCase';
import { GetSuspensionHistoryByConnectionUseCase } from '../../../application/usecases/GetSuspensionHistoryByConnectionUseCase';
import { ListSuspensionRequestsUseCase } from '../../../application/usecases/ListSuspensionRequestsUseCase';
import { GetSuspensionRequestDetailUseCase } from '../../../application/usecases/GetSuspensionRequestDetailUseCase';

@Module({
  imports: [
    DatabasePersistenceModule,
    KafkaServiceModule,
    NotificationSharedModule,
  ],
  controllers: [SuspensionProcessController],
  providers: [
    GetSuspensionRequirementsUseCase,
    SubmitSuspensionRequestUseCase,
    ValidateSuspensionDocumentsUseCase,
    ResubmitSuspensionDocumentsUseCase,
    UploadSuspensionPaymentReceiptUseCase,
    ValidateSuspensionPaymentReceiptUseCase,
    IssueSuspensionCutOrderUseCase,
    UploadSuspensionFieldEvidenceUseCase,
    AdvanceSuspensionStatusUseCase,
    ExecuteDirectSuspensionUseCase,
    GetConnectionSuspensionStatusUseCase,
    GetSuspensionHistoryUseCase,
    GetSuspensionHistoryByConnectionUseCase,
    ListSuspensionRequestsUseCase,
    GetSuspensionRequestDetailUseCase,
    {
      provide: SUSPENSION_PROCESS_REPOSITORY,
      useClass: SuspensionProcessPostgreSQLPersistence,
    },
    {
      provide: 'IConnectionSuspendedEventPublisher',
      useClass: KafkaConnectionSuspendedEventPublisher,
    },
  ],
  exports: [
    GetSuspensionRequirementsUseCase,
    SubmitSuspensionRequestUseCase,
    ValidateSuspensionDocumentsUseCase,
    ResubmitSuspensionDocumentsUseCase,
    UploadSuspensionPaymentReceiptUseCase,
    ValidateSuspensionPaymentReceiptUseCase,
    IssueSuspensionCutOrderUseCase,
    UploadSuspensionFieldEvidenceUseCase,
    AdvanceSuspensionStatusUseCase,
    ExecuteDirectSuspensionUseCase,
    GetConnectionSuspensionStatusUseCase,
    GetSuspensionHistoryUseCase,
    GetSuspensionHistoryByConnectionUseCase,
    ListSuspensionRequestsUseCase,
    GetSuspensionRequestDetailUseCase,
    SUSPENSION_PROCESS_REPOSITORY,
  ],
})
export class SuspensionProcessPostgreSQLModule {}
