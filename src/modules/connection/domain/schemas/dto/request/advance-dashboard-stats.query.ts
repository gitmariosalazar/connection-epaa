export interface AdvanceDashboardStatsQuery {
  date?: string;
  startDate?: string;
  endDate?: string;
  sector?: number;
  zoneId?: number;
}

export type DashboardUpdatedRecordEntity =
  | 'all'
  | 'acometida'
  | 'ciudadano'
  | 'empresa'
  | 'predio';

export type DashboardFacadeFilter = 'all' | 'yes' | 'no';

export interface DashboardUpdatedRecordsQuery {
  date?: string;
  startDate?: string;
  endDate?: string;
  entity?: DashboardUpdatedRecordEntity;
  sector?: number;
  hasFacade?: DashboardFacadeFilter;
  search?: string;
  limit?: number;
  offset?: number;
}

export class InvalidAdvanceDashboardDateFilterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidAdvanceDashboardDateFilterError';
  }
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_TIMEZONE = 'America/Guayaquil';
const DEFAULT_HISTORY_LOOKBACK_DAYS = 29;
const VALID_ENTITIES: ReadonlyArray<DashboardUpdatedRecordEntity> = [
  'all',
  'acometida',
  'ciudadano',
  'empresa',
  'predio',
];
const VALID_FACADE_FILTERS: ReadonlyArray<DashboardFacadeFilter> = [
  'all',
  'yes',
  'no',
];
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

export class AdvanceDashboardDateFilter {
  public readonly referenceDate: string;
  public readonly startDate: string;
  public readonly endDate: string;
  public readonly historyStartDate: string;
  public readonly historyEndDate: string;
  public readonly sector: number | null;
  public readonly zoneId: number | null;

  private constructor(params: {
    referenceDate: string;
    startDate: string;
    endDate: string;
    historyStartDate: string;
    historyEndDate: string;
    sector: number | null;
    zoneId: number | null;
  }) {
    this.referenceDate = params.referenceDate;
    this.startDate = params.startDate;
    this.endDate = params.endDate;
    this.historyStartDate = params.historyStartDate;
    this.historyEndDate = params.historyEndDate;
    this.sector = params.sector;
    this.zoneId = params.zoneId;
  }

  public static fromQuery(
    query?: AdvanceDashboardStatsQuery,
    now: Date = new Date(),
  ): AdvanceDashboardDateFilter {
    const today = AdvanceDashboardDateFilter.formatDateInTimezone(
      now,
      DEFAULT_TIMEZONE,
    );

    const normalizedDate = AdvanceDashboardDateFilter.normalizeOptionalDate(
      query?.date,
      'date',
    );
    const normalizedStart = AdvanceDashboardDateFilter.normalizeOptionalDate(
      query?.startDate,
      'startDate',
    );
    const normalizedEnd = AdvanceDashboardDateFilter.normalizeOptionalDate(
      query?.endDate,
      'endDate',
    );
    const sector = AdvanceDashboardDateFilter.normalizeOptionalNonNegativeInt(
      query?.sector,
      'sector',
    );
    const zoneId = AdvanceDashboardDateFilter.normalizeOptionalNonNegativeInt(
      query?.zoneId,
      'zoneId',
    );

    const hasExplicitRange = Boolean(normalizedStart || normalizedEnd);

    if (hasExplicitRange) {
      const startDate = normalizedStart ?? normalizedEnd ?? today;
      const endDate = normalizedEnd ?? normalizedStart ?? today;

      if (startDate > endDate) {
        throw new InvalidAdvanceDashboardDateFilterError(
          `startDate (${startDate}) cannot be greater than endDate (${endDate})`,
        );
      }

      const referenceDate = normalizedDate ?? endDate;

      return new AdvanceDashboardDateFilter({
        referenceDate,
        startDate,
        endDate,
        historyStartDate: startDate,
        historyEndDate: endDate,
        sector,
        zoneId,
      });
    }

    const referenceDate = normalizedDate ?? today;
    const historyStartDate = AdvanceDashboardDateFilter.subtractDays(
      referenceDate,
      DEFAULT_HISTORY_LOOKBACK_DAYS,
    );

    return new AdvanceDashboardDateFilter({
      referenceDate,
      startDate: referenceDate,
      endDate: referenceDate,
      historyStartDate,
      historyEndDate: referenceDate,
      sector,
      zoneId,
    });
  }

  public static normalizeOptionalNonNegativeInt(
    rawValue: number | string | undefined | null,
    fieldName: string,
  ): number | null {
    if (rawValue === undefined || rawValue === null || rawValue === '') {
      return null;
    }

    const parsed = Number(rawValue);
    if (!Number.isInteger(parsed) || parsed < 0) {
      throw new InvalidAdvanceDashboardDateFilterError(
        `Invalid ${fieldName} value "${String(rawValue)}". Expected non-negative integer`,
      );
    }

    return parsed;
  }

  private static normalizeOptionalDate(
    rawValue: string | undefined,
    fieldName: string,
  ): string | undefined {
    if (rawValue === undefined || rawValue === null) {
      return undefined;
    }

    const trimmed = rawValue.trim();
    if (trimmed === '') {
      return undefined;
    }

    if (!ISO_DATE_REGEX.test(trimmed)) {
      throw new InvalidAdvanceDashboardDateFilterError(
        `Invalid ${fieldName} format "${rawValue}". Expected YYYY-MM-DD`,
      );
    }

    const [yearStr, monthStr, dayStr] = trimmed.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);

    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() + 1 !== month ||
      parsed.getUTCDate() !== day
    ) {
      throw new InvalidAdvanceDashboardDateFilterError(
        `Invalid calendar date for ${fieldName}: "${rawValue}"`,
      );
    }

    return trimmed;
  }

  private static formatDateInTimezone(date: Date, timeZone: string): string {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);

    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    const day = parts.find((part) => part.type === 'day')?.value;

    if (!year || !month || !day) {
      throw new InvalidAdvanceDashboardDateFilterError(
        'Could not resolve current date in timezone',
      );
    }

    return `${year}-${month}-${day}`;
  }

  private static subtractDays(isoDate: string, days: number): string {
    const [yearStr, monthStr, dayStr] = isoDate.split('-');
    const utcDate = new Date(
      Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr)),
    );
    utcDate.setUTCDate(utcDate.getUTCDate() - days);

    const year = String(utcDate.getUTCFullYear()).padStart(4, '0');
    const month = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
    const day = String(utcDate.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

export class DashboardUpdatedRecordsFilter {
  public readonly dateFilter: AdvanceDashboardDateFilter;
  public readonly entity: DashboardUpdatedRecordEntity;
  public readonly hasFacade: DashboardFacadeFilter;
  public readonly search: string | null;
  public readonly limit: number;
  public readonly offset: number;

  private constructor(params: {
    dateFilter: AdvanceDashboardDateFilter;
    entity: DashboardUpdatedRecordEntity;
    hasFacade: DashboardFacadeFilter;
    search: string | null;
    limit: number;
    offset: number;
  }) {
    this.dateFilter = params.dateFilter;
    this.entity = params.entity;
    this.hasFacade = params.hasFacade;
    this.search = params.search;
    this.limit = params.limit;
    this.offset = params.offset;
  }

  public static fromQuery(
    query?: DashboardUpdatedRecordsQuery,
    now: Date = new Date(),
  ): DashboardUpdatedRecordsFilter {
    const dateFilter = AdvanceDashboardDateFilter.fromQuery(
      {
        date: query?.date,
        startDate: query?.startDate,
        endDate: query?.endDate,
        sector: query?.sector,
      },
      now,
    );

    const rawEntity = (query?.entity ?? 'all').trim().toLowerCase();
    if (
      !VALID_ENTITIES.includes(rawEntity as DashboardUpdatedRecordEntity)
    ) {
      throw new InvalidAdvanceDashboardDateFilterError(
        `Invalid entity "${String(query?.entity)}". Allowed: ${VALID_ENTITIES.join(', ')}`,
      );
    }

    const rawFacade = (query?.hasFacade ?? 'all').trim().toLowerCase();
    if (
      !VALID_FACADE_FILTERS.includes(rawFacade as DashboardFacadeFilter)
    ) {
      throw new InvalidAdvanceDashboardDateFilterError(
        `Invalid hasFacade "${String(query?.hasFacade)}". Allowed: ${VALID_FACADE_FILTERS.join(', ')}`,
      );
    }

    const parsedLimit =
      query?.limit !== undefined && query?.limit !== null
        ? Number(query.limit)
        : DEFAULT_LIMIT;
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > MAX_LIMIT) {
      throw new InvalidAdvanceDashboardDateFilterError(
        `Invalid limit "${String(query?.limit)}". Expected integer between 1 and ${MAX_LIMIT}`,
      );
    }

    const parsedOffset =
      query?.offset !== undefined && query?.offset !== null
        ? Number(query.offset)
        : 0;
    if (!Number.isInteger(parsedOffset) || parsedOffset < 0) {
      throw new InvalidAdvanceDashboardDateFilterError(
        `Invalid offset "${String(query?.offset)}". Expected non-negative integer`,
      );
    }

    const trimmedSearch = query?.search?.trim() ?? '';

    return new DashboardUpdatedRecordsFilter({
      dateFilter,
      entity: rawEntity as DashboardUpdatedRecordEntity,
      hasFacade: rawFacade as DashboardFacadeFilter,
      search: trimmedSearch === '' ? null : trimmedSearch,
      limit: parsedLimit,
      offset: parsedOffset,
    });
  }
}
