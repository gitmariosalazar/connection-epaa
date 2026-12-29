import type { LegacyOutboxEvent } from '../entities/legacy-outbox-event.entity';

export const LEGACY_OUTBOX_DISPATCHER = Symbol('LEGACY_OUTBOX_DISPATCHER');

export interface ILegacyOutboxDispatcher {
  dispatch(event: LegacyOutboxEvent): Promise<void>;
}
