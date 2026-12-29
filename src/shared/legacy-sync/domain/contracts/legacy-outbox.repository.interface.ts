import type {
  EnqueueLegacyOutboxInput,
  LegacyOutboxEvent,
  LegacyOutboxSourceService,
} from '../entities/legacy-outbox-event.entity';

export const LEGACY_OUTBOX_REPOSITORY = Symbol('LEGACY_OUTBOX_REPOSITORY');

export interface ILegacyOutboxRepository {
  ensureSchema(): Promise<boolean>;
  enqueue(input: EnqueueLegacyOutboxInput): Promise<void>;
  recoverStaleLocks(
    sourceService: LegacyOutboxSourceService,
    staleAfterSeconds: number,
  ): Promise<number>;
  claimPendingBatch(
    sourceService: LegacyOutboxSourceService,
    limit: number,
  ): Promise<readonly LegacyOutboxEvent[]>;
  markSynced(outboxId: number): Promise<void>;
  scheduleRetry(
    outboxId: number,
    delaySeconds: number,
    errorMessage: string,
  ): Promise<void>;
  markFailed(outboxId: number, errorMessage: string): Promise<void>;
}
