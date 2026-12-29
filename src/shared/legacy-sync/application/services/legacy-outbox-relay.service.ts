import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import {
  ILegacyOutboxDispatcher,
  LEGACY_OUTBOX_DISPATCHER,
} from '../../domain/contracts/legacy-outbox.dispatcher.interface';
import {
  ILegacyOutboxRepository,
  LEGACY_OUTBOX_REPOSITORY,
} from '../../domain/contracts/legacy-outbox.repository.interface';
import type { LegacyOutboxSourceService } from '../../domain/entities/legacy-outbox-event.entity';
import { LegacyOutboxRetryPolicy } from '../../domain/policies/legacy-outbox-retry.policy';

export const LEGACY_OUTBOX_SOURCE_SERVICE = Symbol(
  'LEGACY_OUTBOX_SOURCE_SERVICE',
);

const DEFAULT_POLL_INTERVAL_MS = 5000;
const BATCH_SIZE = 20;
const STALE_LOCK_SECONDS = 120;

@Injectable()
export class LegacyOutboxRelayService
  implements OnModuleInit, OnModuleDestroy
{
  private static readonly activeRelays = new Map<
    LegacyOutboxSourceService,
    LegacyOutboxRelayService
  >();

  private readonly logger = new Logger(LegacyOutboxRelayService.name);
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private isFlushing = false;
  private schemaReady = false;
  private isPrimaryInstance = false;

  constructor(
    @Inject(LEGACY_OUTBOX_SOURCE_SERVICE)
    private readonly sourceService: LegacyOutboxSourceService,
    @Inject(LEGACY_OUTBOX_REPOSITORY)
    private readonly outboxRepository: ILegacyOutboxRepository,
    @Inject(LEGACY_OUTBOX_DISPATCHER)
    private readonly dispatcher: ILegacyOutboxDispatcher,
  ) {}

  public async onModuleInit(): Promise<void> {
    if (!this.isSyncEnabled()) {
      this.logger.log(
        `⏸️ [OUTBOX:${this.sourceService}] Legacy sync disabled via LEGACY_SYNC_ENABLED=false.`,
      );
      return;
    }

    if (LegacyOutboxRelayService.activeRelays.has(this.sourceService)) {
      this.logger.log(
        `ℹ️ [OUTBOX:${this.sourceService}] Secondary Nest context detected; delegating flushes to primary relay instance.`,
      );
      return;
    }

    this.isPrimaryInstance = true;
    LegacyOutboxRelayService.activeRelays.set(this.sourceService, this);

    this.schemaReady = await this.outboxRepository.ensureSchema();

    const intervalMs = this.resolvePollIntervalMs();
    this.pollTimer = setInterval(() => {
      this.triggerFlush();
    }, intervalMs);
    this.pollTimer.unref?.();

    this.logger.log(
      `🚀 [OUTBOX:${this.sourceService}] Relay worker active (poll=${intervalMs}ms, schemaReady=${this.schemaReady})`,
    );

    this.triggerFlush();
  }

  public onModuleDestroy(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (
      this.isPrimaryInstance &&
      LegacyOutboxRelayService.activeRelays.get(this.sourceService) === this
    ) {
      LegacyOutboxRelayService.activeRelays.delete(this.sourceService);
    }
  }

  public triggerFlush(): void {
    if (!this.isSyncEnabled()) return;
    const primary =
      LegacyOutboxRelayService.activeRelays.get(this.sourceService) ?? this;
    if (primary !== this) {
      primary.triggerFlush();
      return;
    }
    if (this.isFlushing) return;
    void this.flushPendingBatch();
  }

  private async flushPendingBatch(): Promise<void> {
    if (this.isFlushing) return;
    this.isFlushing = true;

    try {
      if (!this.schemaReady) {
        this.schemaReady = await this.outboxRepository.ensureSchema();
        if (!this.schemaReady) return;
      }

      await this.outboxRepository.recoverStaleLocks(
        this.sourceService,
        STALE_LOCK_SECONDS,
      );

      const batch = await this.outboxRepository.claimPendingBatch(
        this.sourceService,
        BATCH_SIZE,
      );

      for (const event of batch) {
        try {
          await this.dispatcher.dispatch(event);
          await this.outboxRepository.markSynced(event.outboxId);
          this.logger.log(
            `✅ [OUTBOX:${this.sourceService}] Synced #${event.outboxId} (${event.kafkaPattern} | key=${event.entityKey})`,
          );
        } catch (dispatchError: unknown) {
          const failure =
            LegacyOutboxRetryPolicy.classifyFailure(dispatchError);

          if (!failure.retryable) {
            await this.outboxRepository.markFailed(
              event.outboxId,
              failure.message,
            );
            this.logger.error(
              `🛑 [OUTBOX:${this.sourceService}] Permanent failure #${event.outboxId} (key=${event.entityKey}): ${failure.message}`,
            );
          } else {
            const nextAttempt = event.attempts + 1;
            const delaySeconds =
              LegacyOutboxRetryPolicy.computeBackoffSeconds(nextAttempt);
            await this.outboxRepository.scheduleRetry(
              event.outboxId,
              delaySeconds,
              failure.message,
            );
            this.logger.warn(
              `⏳ [OUTBOX:${this.sourceService}] Retry #${nextAttempt} scheduled in ${delaySeconds}s for #${event.outboxId} (key=${event.entityKey}): ${failure.message}`,
            );
          }
        }
      }
    } catch (error: unknown) {
      this.logger.warn(
        `⚠️ [OUTBOX:${this.sourceService}] Relay cycle skipped: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } finally {
      this.isFlushing = false;
    }
  }

  private isSyncEnabled(): boolean {
    return process.env.LEGACY_SYNC_ENABLED !== 'false';
  }

  private resolvePollIntervalMs(): number {
    const parsed = Number(process.env.LEGACY_OUTBOX_POLL_MS);
    return Number.isFinite(parsed) && parsed >= 1000
      ? Math.trunc(parsed)
      : DEFAULT_POLL_INTERVAL_MS;
  }
}
