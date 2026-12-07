import { Module } from '@nestjs/common';
import { KafkaServiceModule } from '../../../../../shared/kafka/kafka-service.module';
import { DatabasePersistenceModule } from '../../../../../shared/connections/database/database-persistence.module';
import { CadastralController } from '../../controllers/cadastral.controller';
import { RegisterCadastralAndActivateUseCase } from '../../../application/usecases/RegisterCadastralAndActivateUseCase';
import { CadastralPostgreSQLPersistence } from '../../repositories/postgresql/persistence/cadastral.postgresql.persistence';
import { StateHistoryConnectionActivationAdapter } from '../../adapters/state-history-connection-activation.adapter';
import { PostgreSqlInitialReadingAdapter } from '../../adapters/postgresql-initial-reading.adapter';
import { CONNECTION_ACTIVATION_PORT } from '../../../domain/contracts/connection-activation.port';
import { INITIAL_READING_PORT } from '../../../domain/contracts/initial-reading.port';
import { NotificationSharedModule } from '../../../../../shared/notifications/notification-shared.module';
import { StateHistoryPostgreSQLModule } from '../../../../state-history/infrastructure/modules/postgresql/state-history.postgresql.module';

@Module({
  imports: [
    KafkaServiceModule,
    DatabasePersistenceModule,
    NotificationSharedModule,
    StateHistoryPostgreSQLModule,
  ],
  controllers: [CadastralController],
  providers: [
    RegisterCadastralAndActivateUseCase,
    {
      provide: 'InterfaceCadastralRepository',
      useClass: CadastralPostgreSQLPersistence,
    },
    {
      provide: CONNECTION_ACTIVATION_PORT,
      useClass: StateHistoryConnectionActivationAdapter,
    },
    {
      provide: INITIAL_READING_PORT,
      useClass: PostgreSqlInitialReadingAdapter,
    },
  ],
})
export class CadastralPostgreSQLModule {}
