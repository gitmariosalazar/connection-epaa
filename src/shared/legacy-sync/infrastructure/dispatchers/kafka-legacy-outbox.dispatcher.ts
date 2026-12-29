import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import type { ILegacyOutboxDispatcher } from '../../domain/contracts/legacy-outbox.dispatcher.interface';
import type { LegacyOutboxEvent } from '../../domain/entities/legacy-outbox-event.entity';

export const CONNECTION_LEGACY_SYNC_KAFKA_CLIENT =
  'CONNECTION_LEGACY_SYNC_KAFKA_CLIENT';
const EPAA_LEGACY_TOPIC = 'epaa_database_legacy_topic';
const DISPATCH_ACK_TIMEOUT_MS = 15000;

@Injectable()
export class KafkaLegacyOutboxDispatcher
  implements ILegacyOutboxDispatcher, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(KafkaLegacyOutboxDispatcher.name);
  private subscribed = false;

  constructor(
    @Inject(CONNECTION_LEGACY_SYNC_KAFKA_CLIENT)
    private readonly kafkaClient: ClientKafka,
  ) {}

  public async onModuleInit(): Promise<void> {
    try {
      this.subscribeOnce();
      await this.kafkaClient.connect();
    } catch (error: unknown) {
      this.logger.warn(
        `⚠️ [OUTBOX-KAFKA] Deferred Kafka connect (will retry automatically on flush): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      await this.kafkaClient.close().catch(() => undefined);
    }
  }

  public async onModuleDestroy(): Promise<void> {
    await this.kafkaClient.close().catch(() => undefined);
  }

  public async dispatch(event: LegacyOutboxEvent): Promise<void> {
    this.subscribeOnce();
    const startedAt = Date.now();
    this.logger.log(
      `📤 [OUTBOX-KAFKA:SEND][${event.sourceService}] outboxId=${event.outboxId} attempt=${event.attempts + 1} entity=${event.entityType} key=${event.entityKey} pattern=${event.kafkaPattern} payload=${this.safeJson(event.payload)}`,
    );
    try {
      await this.kafkaClient.connect();
      const response = await firstValueFrom(
        this.kafkaClient
          .send<unknown>(EPAA_LEGACY_TOPIC, {
            pattern: event.kafkaPattern,
            data: event.payload,
          })
          .pipe(timeout(DISPATCH_ACK_TIMEOUT_MS)),
      );
      this.logger.log(
        `📥 [OUTBOX-KAFKA:ACK][${event.sourceService}] outboxId=${event.outboxId} entity=${event.entityType} key=${event.entityKey} pattern=${event.kafkaPattern} durationMs=${Date.now() - startedAt} response=${this.safeJson(response)}`,
      );
    } catch (error: unknown) {
      this.logger.error(
        `❌ [OUTBOX-KAFKA:ERROR][${event.sourceService}] outboxId=${event.outboxId} entity=${event.entityType} key=${event.entityKey} pattern=${event.kafkaPattern} durationMs=${Date.now() - startedAt} error=${error instanceof Error ? error.message : this.safeJson(error)} payload=${this.safeJson(event.payload)}`,
      );
      if (this.isTransportError(error)) {
        await this.kafkaClient.close().catch(() => undefined);
      }
      throw error;
    }
  }

  private safeJson(value: unknown): string {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  private subscribeOnce(): void {
    if (this.subscribed) return;
    this.kafkaClient.subscribeToResponseOf(EPAA_LEGACY_TOPIC);
    this.subscribed = true;
  }

  private isTransportError(error: unknown): boolean {
    const text =
      error instanceof Error ? error.message : String(error ?? '');
    return /timeout|disconnect|broker|econnrefused|closed|topic|partition/i.test(
      text,
    );
  }
}
