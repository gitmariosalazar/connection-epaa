export interface LegacyOutboxFailureClassification {
  readonly retryable: boolean;
  readonly message: string;
}

export class LegacyOutboxRetryPolicy {
  private static readonly BASE_DELAY_SECONDS = 5;
  private static readonly MAX_DELAY_SECONDS = 300;

  public static computeBackoffSeconds(nextAttemptNumber: number): number {
    const safeAttempt = Math.max(1, Math.trunc(nextAttemptNumber));
    const delay =
      LegacyOutboxRetryPolicy.BASE_DELAY_SECONDS * Math.pow(2, safeAttempt - 1);
    return Math.min(LegacyOutboxRetryPolicy.MAX_DELAY_SECONDS, delay);
  }

  public static classifyFailure(
    error: unknown,
  ): LegacyOutboxFailureClassification {
    const statusCode = LegacyOutboxRetryPolicy.extractStatusCode(error);
    const message = LegacyOutboxRetryPolicy.extractMessage(error);

    if (
      statusCode !== null &&
      statusCode >= 400 &&
      statusCode < 500 &&
      statusCode !== 408 &&
      statusCode !== 429
    ) {
      return { retryable: false, message };
    }

    return { retryable: true, message };
  }

  private static extractStatusCode(error: unknown): number | null {
    if (typeof error !== 'object' || error === null) return null;
    const record = error as Record<string, unknown>;

    if (typeof record.statusCode === 'number') return record.statusCode;
    if (typeof record.status === 'number') return record.status;

    const nested = record.error;
    if (typeof nested === 'object' && nested !== null) {
      const nestedRecord = nested as Record<string, unknown>;
      if (typeof nestedRecord.statusCode === 'number') {
        return nestedRecord.statusCode;
      }
      if (typeof nestedRecord.status === 'number') {
        return nestedRecord.status;
      }
    }

    return null;
  }

  private static extractMessage(error: unknown): string {
    if (typeof error === 'string' && error.trim().length > 0) {
      return error.trim().slice(0, 1000);
    }
    if (error instanceof Error && error.message.trim().length > 0) {
      return error.message.trim().slice(0, 1000);
    }
    if (typeof error === 'object' && error !== null) {
      const record = error as Record<string, unknown>;
      if (typeof record.message === 'string' && record.message.trim().length > 0) {
        return record.message.trim().slice(0, 1000);
      }
      if (typeof record.error === 'object' && record.error !== null) {
        const nested = record.error as Record<string, unknown>;
        if (typeof nested.message === 'string' && nested.message.trim().length > 0) {
          return nested.message.trim().slice(0, 1000);
        }
      }
      try {
        return JSON.stringify(error).slice(0, 1000);
      } catch {
        return 'Unknown outbox dispatch error';
      }
    }
    return String(error).slice(0, 1000);
  }
}
