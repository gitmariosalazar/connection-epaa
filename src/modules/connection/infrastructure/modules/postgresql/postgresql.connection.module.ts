import { Module } from '@nestjs/common';
import { ConnectionController } from '../../controllers/connection.controller';
import { PostgresqlConnectionPersistence } from '../../repositories/postgresql/persistence/postgresql.connection.persistence';
import { MeterHistoryPostgresRecorder } from '../../services/postgresql/meter-history-recorder.service';
import { ConnectionService } from '../../../application/services/connection.service';
import { GetAdvanceDashboardStatsUseCase } from '../../../application/usecases/get-advance-dashboard-stats.usecase';
import { GetDashboardUpdatedRecordsUseCase } from '../../../application/usecases/get-dashboard-updated-records.usecase';
import { KafkaServiceModule } from '../../../../../shared/kafka/kafka-service.module';
import { DatabasePersistenceModule } from '../../../../../shared/connections/database/database-persistence.module';
import { UploadFileService } from '../../../../documents/application/services/upload-file.service';
import { LocalFileStorageService } from '../../../../documents/infrastructure/services/storage/local-file-storage.service';
import { KafkaMeterEventPublisher } from '../../publishers/kafka-meter-event.publisher';
import { KafkaLegacySuspensionPublisher } from '../../publishers/kafka-legacy-suspension.publisher';

@Module({
  imports: [KafkaServiceModule, DatabasePersistenceModule],
  controllers: [ConnectionController],
  providers: [
    ConnectionService,
    GetAdvanceDashboardStatsUseCase,
    GetDashboardUpdatedRecordsUseCase,
    UploadFileService,
    {
      provide: 'ConnectionRepository',
      useClass: PostgresqlConnectionPersistence,
    },
    {
      provide: 'MeterHistoryRecorder',
      useClass: MeterHistoryPostgresRecorder,
    },
    {
      provide: 'InterfaceFileStorageService',
      useClass: LocalFileStorageService,
    },
    {
      provide: 'MeterEventPublisher',
      useClass: KafkaMeterEventPublisher,
    },
    {
      provide: 'LegacySuspensionEventPublisher',
      useClass: KafkaLegacySuspensionPublisher,
    },
  ],
  exports: [],
})
export class PostgresConnectionModule {}
