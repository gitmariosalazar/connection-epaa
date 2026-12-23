import { Module } from '@nestjs/common';
import { DatabasePersistenceModule } from '../../../../../shared/connections/database/database-persistence.module';
import { KafkaServiceModule } from '../../../../../shared/kafka/kafka-service.module';
import { NotificationSharedModule } from '../../../../../shared/notifications/notification-shared.module';
import {
  AttachGeneratedContractDocumentsUseCase,
  GenerateContractUseCase,
  GetContractBySolicitudUseCase,
  RejectContractSignatureUseCase,
  SignContractUseCase,
} from '../../../application/usecases/ContractUseCases';
import { ContractsController } from '../../controllers/contracts.controller';
import { ContractsPostgreSQLPersistence } from '../../repositories/postgresql/persistence/contracts.postgresql.persistence';

@Module({
  imports: [
    KafkaServiceModule,
    DatabasePersistenceModule,
    NotificationSharedModule,
  ],
  controllers: [ContractsController],
  providers: [
    GenerateContractUseCase,
    AttachGeneratedContractDocumentsUseCase,
    SignContractUseCase,
    RejectContractSignatureUseCase,
    GetContractBySolicitudUseCase,
    {
      provide: 'InterfaceContractsRepository',
      useClass: ContractsPostgreSQLPersistence,
    },
  ],
})
export class ContractsPostgreSQLModule {}
