import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../settings/environments/status-code';
import {
  AdvanceDashboardDateFilter,
  DashboardUpdatedRecordsFilter,
  InvalidAdvanceDashboardDateFilterError,
} from './domain/schemas/dto/request/advance-dashboard-stats.query';
import { GetAdvanceDashboardStatsUseCase } from './application/usecases/get-advance-dashboard-stats.usecase';
import { GetDashboardUpdatedRecordsUseCase } from './application/usecases/get-dashboard-updated-records.usecase';
import { InterfaceConnectionRepository } from './domain/contracts/connection.interface.repository';
import { AdvanceDashboardAdapter } from './infrastructure/adapters/advance-dashboard.adapter';
import { ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY } from './infrastructure/repositories/postgresql/queries/advance-dashboard-stats.query';
import { DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY } from './infrastructure/repositories/postgresql/queries/dashboard-updated-records.query';
import {
  DASHBOARD_TIMEZONE,
  buildClientContactEventsSubquery,
  buildEcuadorDayEndExclusiveTs,
  buildEcuadorDayStartTs,
  buildLatestClientContactTimestampExpr,
} from './infrastructure/repositories/postgresql/queries/client-contact-activity.sql-fragment';
import { PostgresqlConnectionPersistence } from './infrastructure/repositories/postgresql/persistence/postgresql.connection.persistence';
import {
  DatabaseAbstract,
  IDatabaseClient,
} from '../../shared/connections/database/abstract/abstract.database';
import { IMeterHistoryRecorder } from './infrastructure/services/meter-history-recorder.interface';
import {
  AdvanceDashboardStatsSqlRow,
  DashboardUpdatedRecordSqlRow,
} from './infrastructure/interfaces/sql/advance-dashboard.sql-result';

describe('Advance Dashboard Stats & Drill-down (Clean Architecture & SOLID)', () => {
  describe('AdvanceDashboardDateFilter', () => {
    it('resolves today in America/Guayaquil with a 30-day history window when no query is provided', () => {
      const utcNight = new Date('2026-11-18T02:30:00.000Z');
      const filter = AdvanceDashboardDateFilter.fromQuery(undefined, utcNight);

      expect(filter.referenceDate).toBe('2026-11-17');
      expect(filter.startDate).toBe('2026-11-17');
      expect(filter.endDate).toBe('2026-11-17');
      expect(filter.historyStartDate).toBe('2026-10-19');
      expect(filter.historyEndDate).toBe('2026-11-17');
      expect(filter.sector).toBeNull();
      expect(filter.zoneId).toBeNull();
    });

    it('resolves sector and zoneId alongside date range', () => {
      const filter = AdvanceDashboardDateFilter.fromQuery({
        startDate: '2026-11-01',
        endDate: '2026-11-17',
        sector: 14,
        zoneId: 2,
      });

      expect(filter.referenceDate).toBe('2026-11-17');
      expect(filter.startDate).toBe('2026-11-01');
      expect(filter.endDate).toBe('2026-11-17');
      expect(filter.sector).toBe(14);
      expect(filter.zoneId).toBe(2);
    });

    it('rejects malformed date, impossible dates, inverted ranges, and negative sector', () => {
      expect(() =>
        AdvanceDashboardDateFilter.fromQuery({ date: '17-11-2026' }),
      ).toThrow(InvalidAdvanceDashboardDateFilterError);
      expect(() =>
        AdvanceDashboardDateFilter.fromQuery({ date: '2026-02-30' }),
      ).toThrow(InvalidAdvanceDashboardDateFilterError);
      expect(() =>
        AdvanceDashboardDateFilter.fromQuery({
          startDate: '2026-11-20',
          endDate: '2026-11-10',
        }),
      ).toThrow(InvalidAdvanceDashboardDateFilterError);
      expect(() =>
        AdvanceDashboardDateFilter.fromQuery({ sector: -1 }),
      ).toThrow(InvalidAdvanceDashboardDateFilterError);
    });
  });

  describe('DashboardUpdatedRecordsFilter & UseCase', () => {
    it('normalizes entity, facade filter, search, and pagination safely', () => {
      const filter = DashboardUpdatedRecordsFilter.fromQuery({
        date: '2026-11-06',
        entity: 'acometida',
        hasFacade: 'no',
        sector: 14,
        search: '  14-685  ',
        limit: 25,
        offset: 50,
      });

      expect(filter.dateFilter.startDate).toBe('2026-11-06');
      expect(filter.dateFilter.sector).toBe(14);
      expect(filter.entity).toBe('acometida');
      expect(filter.hasFacade).toBe('no');
      expect(filter.search).toBe('14-685');
      expect(filter.limit).toBe(25);
      expect(filter.offset).toBe(50);
    });

    it('rejects invalid limit or entity and maps to BAD_REQUEST in use case', async () => {
      const mockRepo = {
        getDashboardUpdatedRecords: jest.fn(),
      } as unknown as InterfaceConnectionRepository;
      const useCase = new GetDashboardUpdatedRecordsUseCase(mockRepo);

      await expect(useCase.execute({ limit: 500 })).rejects.toMatchObject({
        error: { statusCode: statusCode.BAD_REQUEST },
      });
      expect(mockRepo.getDashboardUpdatedRecords).not.toHaveBeenCalled();
    });
  });

  describe('GetAdvanceDashboardStatsUseCase', () => {
    it('passes resolved filter including sector and zoneId to repository', async () => {
      const expectedResponse = AdvanceDashboardAdapter.toResponse(
        {},
        AdvanceDashboardDateFilter.fromQuery({
          date: '2026-11-06',
          sector: 2,
          zoneId: 1,
        }),
      );
      const mockRepo = {
        getAdvanceDashboardStats: jest
          .fn()
          .mockResolvedValue(expectedResponse),
      } as unknown as InterfaceConnectionRepository;

      const useCase = new GetAdvanceDashboardStatsUseCase(mockRepo);
      const result = await useCase.execute({
        date: '2026-11-06',
        sector: 2,
        zoneId: 1,
      });

      expect(result).toEqual(expectedResponse);
      const passedFilter = (
        mockRepo.getAdvanceDashboardStats as jest.Mock
      ).mock.calls[0][0] as AdvanceDashboardDateFilter;
      expect(passedFilter.sector).toBe(2);
      expect(passedFilter.zoneId).toBe(1);
    });

    it('throws RpcException BAD_REQUEST on invalid date input', async () => {
      const mockRepo = {
        getAdvanceDashboardStats: jest.fn(),
      } as unknown as InterfaceConnectionRepository;
      const useCase = new GetAdvanceDashboardStatsUseCase(mockRepo);

      await expect(
        useCase.execute({ date: 'not-a-date' }),
      ).rejects.toMatchObject({
        error: { statusCode: statusCode.BAD_REQUEST },
      });
    });
  });

  describe('SQL Queries & Adapter', () => {
    it('PostgreSQL queries contain zero ? characters and bind all parameters cleanly', () => {
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY.includes('?')).toBe(false);
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain('$6::int');
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain('$7::int');
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain('tiene_fachada');

      expect(DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY.includes('?')).toBe(
        false,
      );
      expect(DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY).toContain('$8::int');
      expect(DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY).toContain(
        'public.ciudadano',
      );
      expect(DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY).toContain(
        'public.empresa',
      );
      expect(DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY).toContain(
        'public.predio',
      );
    });

    it('includes sargable telefono and correo_electronico contact activity for ciudadano and empresa without duplicates', () => {
      expect(buildEcuadorDayStartTs('$1::date')).toBe(
        `(($1::date)::timestamp AT TIME ZONE '${DASHBOARD_TIMEZONE}')`,
      );
      expect(buildEcuadorDayEndExclusiveTs('$2::date')).toBe(
        `((($2::date) + 1)::timestamp AT TIME ZONE '${DASHBOARD_TIMEZONE}')`,
      );

      const contactEventsSql = buildClientContactEventsSubquery({
        startTsExpr: 'p.rango_inicio_ts',
        endTsExpr: 'p.rango_fin_ts',
      });
      expect(contactEventsSql.includes('?')).toBe(false);
      expect(contactEventsSql).toContain('public.telefono');
      expect(contactEventsSql).toContain('public.correo_electronico');
      expect(contactEventsSql).toContain('GREATEST(t.created_at, t.updated_at)');
      expect(contactEventsSql).toContain(
        'GREATEST(ce.created_at, ce.updated_at)',
      );

      const latestCitizenContactSql = buildLatestClientContactTimestampExpr(
        'public.ciudadano',
        'ciudadano_id',
      );
      expect(latestCitizenContactSql.includes('?')).toBe(false);
      expect(latestCitizenContactSql).toContain('public.ciudadano');

      // Query 1: consolidated stats includes contact activity window & latest timestamps
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'cte_contactos_ventana',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'cte_contacto_resumen_cliente',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'cte_ultima_actualizacion_contacto',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'public.telefono',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'public.correo_electronico',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'ventana_inicio_ts',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'max_contacto_en_fecha',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'max_contacto_en_rango',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'actualizaciones_en_rango',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'actualizadasEnRango',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'actualizados_en_rango',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'modificada_en_rango',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'cte_medidores_acumulado',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'cte_medidores_eventos_ventana',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'public.historial_medidores',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'public.foto_acometida',
      );
      expect(ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY).toContain(
        'total_completadas',
      );
      expect(DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY).toContain(
        'public.historial_medidores',
      );

      // Query 2: drill-down uses index-friendly candidate UNIONs and in-range effective_updated_at
      expect(DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY).toContain(
        'contactos_en_rango',
      );
      expect(DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY).toContain(
        'ciudadanos_candidatos',
      );
      expect(DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY).toContain(
        'empresas_candidatas',
      );
      expect(DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY).toContain(
        'public.telefono',
      );
      expect(DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY).toContain(
        'public.correo_electronico',
      );
      expect(DASHBOARD_UPDATED_RECORDS_POSTGRES_QUERY).toContain(
        'effective_updated_at',
      );
    });

    it('maps updated records rows via adapter cleanly', () => {
      const filter = DashboardUpdatedRecordsFilter.fromQuery({
        date: '2026-11-17',
        entity: 'acometida',
      });
      const rows: DashboardUpdatedRecordSqlRow[] = [
        {
          entity: 'acometida',
          record_id: '14-685',
          cadastral_key: '14-685',
          client_id: '0401813738',
          display_name: 'JUAN PEREZ',
          address: 'EL RETORNO Y ROCAFUERTE',
          sector: 14,
          zone_id: 0,
          meter_number: '2025500787',
          has_facade: true,
          meter_updated: true,
          has_route_location: true,
          operation_type: 'ACTUALIZADO',
          updated_at: '2026-11-17T15:55:42.949Z',
          total_count: 1,
        },
      ];

      const mapped = AdvanceDashboardAdapter.toUpdatedRecordsResponse(
        rows,
        filter,
      );

      expect(mapped.total).toBe(1);
      expect(mapped.items[0]).toMatchObject({
        entity: 'acometida',
        recordId: '14-685',
        hasFacade: true,
        meterUpdated: true,
        operationType: 'ACTUALIZADO',
      });
    });
  });

  describe('PostgresqlConnectionPersistence', () => {
    it('passes all 7 parameters to ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY', async () => {
      const mockRow: AdvanceDashboardStatsSqlRow = {
        stats: {
          resumen: {
            total_universo: 50,
            pct_progreso_total: 80,
            actualizaciones_hoy: 0,
            actualizaciones_en_rango: 24,
          },
          actualizacionMedidores: {
            actualizados: 30,
            pendientes: 20,
            porcentaje_actualizados: 60,
            actualizados_en_fecha: 0,
            actualizados_en_rango: 11,
          },
          porSectores: [
            {
              sector: 14,
              total: 50,
              totalActualizadas: 40,
              pendientes: 10,
              porcentaje: 80,
              sinGeolocalizacion: 2,
              sinPredio: 3,
              sinCliente: 5,
              conFachada: 35,
              sinFachada: 15,
              porcentajeFachada: 70,
              medidoresActualizados: 30,
              conUbicacionRuta: 28,
              actualizadasEnFecha: 0,
              actualizadasEnRango: 24,
            },
          ],
          coberturaFachadas: {
            con_fachada: 35,
            sin_fachada: 15,
            porcentaje_fachada: 70,
          },
        },
      };
      const mockDb = {
        query: jest.fn().mockResolvedValue([mockRow]),
      } as unknown as DatabaseAbstract;
      const persistence = new PostgresqlConnectionPersistence(
        mockDb,
        {} as IMeterHistoryRecorder,
      );
      const filter = AdvanceDashboardDateFilter.fromQuery({
        startDate: '2026-11-01',
        endDate: '2026-11-17',
        sector: 14,
        zoneId: 1,
      });

      const response = await persistence.getAdvanceDashboardStats(filter);

      expect(mockDb.query).toHaveBeenCalledWith(
        ADVANCE_DASHBOARD_STATS_POSTGRES_QUERY,
        [
          '2026-11-17',
          '2026-11-01',
          '2026-11-17',
          '2026-11-01',
          '2026-11-17',
          14,
          1,
        ],
      );
      expect(response.avancePorFecha.filtro.sector).toBe(14);
      expect(response.avancePorFecha.filtro.zonaId).toBe(1);
      expect(response.resumen.actualizaciones_hoy).toBe(0);
      expect(response.resumen.actualizaciones_en_rango).toBe(24);
      expect(response.actualizacionMedidores.actualizados_en_fecha).toBe(0);
      expect(response.actualizacionMedidores.actualizados_en_rango).toBe(11);
      expect(response.porSectores[0].actualizadasEnFecha).toBe(0);
      expect(response.porSectores[0].actualizadasEnRango).toBe(24);
    });

    it('marks tiene_fachada = true when facade photos are uploaded in updateConnectionBasic', async () => {
      const clientQuery = jest
        .fn()
        .mockResolvedValueOnce([
          {
            numero_medidor: 'M-100',
            cliente_id: '1001',
            clave_catastral: '14-685',
          },
        ])
        .mockResolvedValueOnce([{ foto_acometida_id: 99 }])
        .mockResolvedValueOnce([]);

      const mockClient = {
        query: clientQuery,
      } as unknown as IDatabaseClient;

      const mockDb = {
        transaction: jest.fn(
          async (cb: (client: IDatabaseClient) => Promise<unknown>) =>
            cb(mockClient),
        ),
      } as unknown as DatabaseAbstract;

      const persistence = new PostgresqlConnectionPersistence(
        mockDb,
        {} as IMeterHistoryRecorder,
      );

      await persistence.updateConnectionBasic(
        '14-685',
        undefined,
        [{ fileUrl: '/uploads/fachada.jpg', description: 'Fachada frontal' }],
        [],
      );

      expect(clientQuery).toHaveBeenCalledWith(
        `UPDATE acometida SET tiene_fachada = true, updated_at = NOW() WHERE acometida_id = ?`,
        ['14-685'],
      );
    });

    it('marks estado_actualizacion = true and fecha_actualizacion_medidor = NOW() when meter photo or number is updated in updateConnectionBasic', async () => {
      const clientQuery = jest
        .fn()
        .mockResolvedValueOnce([
          {
            numero_medidor: 'M-100',
            cliente_id: '1001',
            clave_catastral: '14-685',
          },
        ])
        .mockResolvedValueOnce([{ numero_medidor: 'M-200' }])
        .mockResolvedValueOnce([{ foto_acometida_id: 101 }]);

      const mockClient = {
        query: clientQuery,
      } as unknown as IDatabaseClient;

      const mockDb = {
        transaction: jest.fn(
          async (cb: (client: IDatabaseClient) => Promise<unknown>) =>
            cb(mockClient),
        ),
      } as unknown as DatabaseAbstract;

      const mockMeterRecorder: IMeterHistoryRecorder = {
        recordMeterChange: jest.fn().mockResolvedValue('hist-uuid-1'),
      };

      const persistence = new PostgresqlConnectionPersistence(
        mockDb,
        mockMeterRecorder,
      );

      await persistence.updateConnectionBasic(
        '14-685',
        'M-200',
        [],
        [{ fileUrl: '/uploads/medidor.jpg', description: 'Foto medidor' }],
      );

      expect(clientQuery).toHaveBeenCalledWith(
        `UPDATE acometida SET numero_medidor = ?, nuevo_numero_medidor = ?, estado_actualizacion = true, fecha_actualizacion_medidor = NOW(), updated_at = NOW() WHERE acometida_id = ? RETURNING numero_medidor`,
        ['M-200', 'M-200', '14-685'],
      );
    });

    it('throws RpcException when advance stats query returns empty rows', async () => {
      const mockDb = {
        query: jest.fn().mockResolvedValue([]),
      } as unknown as DatabaseAbstract;
      const persistence = new PostgresqlConnectionPersistence(
        mockDb,
        {} as IMeterHistoryRecorder,
      );

      await expect(
        persistence.getAdvanceDashboardStats(),
      ).rejects.toBeInstanceOf(RpcException);
    });
  });
});
