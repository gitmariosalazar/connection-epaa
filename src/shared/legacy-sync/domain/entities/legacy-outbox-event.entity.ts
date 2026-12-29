export type LegacyOutboxStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'SYNCED'
  | 'FAILED';

export type LegacyOutboxEntityType = 'CITIZEN' | 'CONNECTION' | 'INCOME_DATA';

export type LegacyOutboxSourceService = 'clients' | 'companies' | 'connection';

export interface LegacyOutboxEvent {
  readonly outboxId: number;
  readonly sourceService: LegacyOutboxSourceService;
  readonly entityType: LegacyOutboxEntityType;
  readonly entityKey: string;
  readonly kafkaPattern: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly status: LegacyOutboxStatus;
  readonly attempts: number;
  readonly nextRetryAt: Date;
  readonly lockedAt: Date | null;
  readonly lastError: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly syncedAt: Date | null;
}

export interface EnqueueLegacyOutboxInput {
  readonly sourceService: LegacyOutboxSourceService;
  readonly entityType: LegacyOutboxEntityType;
  readonly entityKey: string;
  readonly kafkaPattern: string;
  readonly payload: Readonly<Record<string, unknown>>;
}
