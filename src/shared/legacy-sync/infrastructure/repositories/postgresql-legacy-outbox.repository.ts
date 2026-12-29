import { Injectable, Logger } from '@nestjs/common';
import { DatabaseAbstract } from '../../../connections/database/abstract/abstract.database';
import type { ILegacyOutboxRepository } from '../../domain/contracts/legacy-outbox.repository.interface';
import type {
  EnqueueLegacyOutboxInput,
  LegacyOutboxEntityType,
  LegacyOutboxEvent,
  LegacyOutboxSourceService,
  LegacyOutboxStatus,
} from '../../domain/entities/legacy-outbox-event.entity';

interface OutboxSqlRow {
  readonly outbox_id: number | string;
  readonly source_service: string;
  readonly entity_type: string;
  readonly entity_key: string;
  readonly kafka_pattern: string;
  readonly payload: Readonly<Record<string, unknown>> | string;
  readonly status: string;
  readonly attempts: number | string;
  readonly next_retry_at: Date | string;
  readonly locked_at: Date | string | null;
  readonly last_error: string | null;
  readonly created_at: Date | string;
  readonly updated_at: Date | string;
  readonly synced_at: Date | string | null;
}

interface PendingIdRow {
  readonly outbox_id: number | string;
}

@Injectable()
export class PostgresLegacyOutboxRepository implements ILegacyOutboxRepository {
  private readonly logger = new Logger(PostgresLegacyOutboxRepository.name);

  constructor(private readonly databaseService: DatabaseAbstract) {}

  public async ensureSchema(): Promise<boolean> {
    try {
      await this.databaseService.execute(/*sql*/ `
        CREATE TABLE IF NOT EXISTS public.legacy_sync_outbox (
          outbox_id       BIGSERIAL PRIMARY KEY,
          source_service  VARCHAR(40)  NOT NULL,
          entity_type     VARCHAR(40)  NOT NULL,
          entity_key      VARCHAR(64)  NOT NULL,
          kafka_pattern   VARCHAR(120) NOT NULL,
          payload         JSONB        NOT NULL,
          status          VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
          attempts        INTEGER      NOT NULL DEFAULT 0,
          next_retry_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
          locked_at       TIMESTAMPTZ,
          last_error      TEXT,
          created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
          updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
          synced_at       TIMESTAMPTZ
        );
      `);
      await this.databaseService.execute(/*sql*/ `
        CREATE INDEX IF NOT EXISTS idx_legacy_sync_outbox_pending
          ON public.legacy_sync_outbox (source_service, status, next_retry_at, outbox_id)
          WHERE status IN ('PENDING', 'PROCESSING');
      `);
      return true;
    } catch (error: unknown) {
      this.logger.warn(
        `⚠️ [OUTBOX] Could not auto-create public.legacy_sync_outbox (verify migration 003): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }
  }

  public async enqueue(input: EnqueueLegacyOutboxInput): Promise<void> {
    const serializedPayload = JSON.stringify(input.payload);

    await this.databaseService.transaction(async (client) => {
      const existing = await client.query<PendingIdRow>(
        /*sql*/ `
          SELECT outbox_id
          FROM public.legacy_sync_outbox
          WHERE source_service = $1
            AND entity_type = $2
            AND entity_key = $3
            AND status = 'PENDING'
          ORDER BY outbox_id DESC
          LIMIT 1
          FOR UPDATE SKIP LOCKED;
        `,
        [input.sourceService, input.entityType, input.entityKey],
      );

      if (existing.length > 0) {
        await client.execute(
          /*sql*/ `
            UPDATE public.legacy_sync_outbox
            SET kafka_pattern = $1,
                payload       = $2::jsonb,
                next_retry_at = NOW(),
                updated_at    = NOW()
            WHERE outbox_id = $3;
          `,
          [
            input.kafkaPattern,
            serializedPayload,
            Number(existing[0].outbox_id),
          ],
        );
        return;
      }

      await client.execute(
        /*sql*/ `
          INSERT INTO public.legacy_sync_outbox (
            source_service,
            entity_type,
            entity_key,
            kafka_pattern,
            payload,
            status,
            attempts,
            next_retry_at
          )
          VALUES ($1, $2, $3, $4, $5::jsonb, 'PENDING', 0, NOW());
        `,
        [
          input.sourceService,
          input.entityType,
          input.entityKey,
          input.kafkaPattern,
          serializedPayload,
        ],
      );
    });
  }

  public async recoverStaleLocks(
    sourceService: LegacyOutboxSourceService,
    staleAfterSeconds: number,
  ): Promise<number> {
    const result = await this.databaseService.execute(
      /*sql*/ `
        UPDATE public.legacy_sync_outbox
        SET status        = 'PENDING',
            locked_at     = NULL,
            next_retry_at = NOW(),
            updated_at    = NOW()
        WHERE source_service = $1
          AND status = 'PROCESSING'
          AND locked_at < NOW() - ($2 * INTERVAL '1 second');
      `,
      [sourceService, Math.max(30, Math.trunc(staleAfterSeconds))],
    );
    return result.affectedRows;
  }

  public async claimPendingBatch(
    sourceService: LegacyOutboxSourceService,
    limit: number,
  ): Promise<readonly LegacyOutboxEvent[]> {
    const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
    const rows = await this.databaseService.query<OutboxSqlRow>(
      /*sql*/ `
        WITH claimed AS (
          SELECT outbox_id
          FROM public.legacy_sync_outbox
          WHERE source_service = $1
            AND status = 'PENDING'
            AND next_retry_at <= NOW()
          ORDER BY outbox_id ASC
          LIMIT $2
          FOR UPDATE SKIP LOCKED
        )
        UPDATE public.legacy_sync_outbox o
        SET status     = 'PROCESSING',
            locked_at  = NOW(),
            updated_at = NOW()
        FROM claimed
        WHERE o.outbox_id = claimed.outbox_id
        RETURNING o.*;
      `,
      [sourceService, safeLimit],
    );

    return rows.map((row) => this.toEntity(row));
  }

  public async markSynced(outboxId: number): Promise<void> {
    await this.databaseService.execute(
      /*sql*/ `
        UPDATE public.legacy_sync_outbox
        SET status     = 'SYNCED',
            locked_at  = NULL,
            last_error = NULL,
            synced_at  = NOW(),
            updated_at = NOW()
        WHERE outbox_id = $1;
      `,
      [outboxId],
    );
  }

  public async scheduleRetry(
    outboxId: number,
    delaySeconds: number,
    errorMessage: string,
  ): Promise<void> {
    await this.databaseService.execute(
      /*sql*/ `
        UPDATE public.legacy_sync_outbox
        SET status        = 'PENDING',
            attempts      = attempts + 1,
            locked_at     = NULL,
            next_retry_at = NOW() + ($2 * INTERVAL '1 second'),
            last_error    = $3,
            updated_at    = NOW()
        WHERE outbox_id = $1;
      `,
      [outboxId, Math.max(1, Math.trunc(delaySeconds)), errorMessage],
    );
  }

  public async markFailed(
    outboxId: number,
    errorMessage: string,
  ): Promise<void> {
    await this.databaseService.execute(
      /*sql*/ `
        UPDATE public.legacy_sync_outbox
        SET status     = 'FAILED',
            attempts   = attempts + 1,
            locked_at  = NULL,
            last_error = $2,
            updated_at = NOW()
        WHERE outbox_id = $1;
      `,
      [outboxId, errorMessage],
    );
  }

  private toEntity(row: OutboxSqlRow): LegacyOutboxEvent {
    const parsedPayload: Readonly<Record<string, unknown>> =
      typeof row.payload === 'string'
        ? (JSON.parse(row.payload) as Record<string, unknown>)
        : row.payload;

    return {
      outboxId: Number(row.outbox_id),
      sourceService: row.source_service as LegacyOutboxSourceService,
      entityType: row.entity_type as LegacyOutboxEntityType,
      entityKey: row.entity_key,
      kafkaPattern: row.kafka_pattern,
      payload: parsedPayload,
      status: row.status as LegacyOutboxStatus,
      attempts: Number(row.attempts ?? 0),
      nextRetryAt: new Date(row.next_retry_at),
      lockedAt: row.locked_at ? new Date(row.locked_at) : null,
      lastError: row.last_error,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      syncedAt: row.synced_at ? new Date(row.synced_at) : null,
    };
  }
}
