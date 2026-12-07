import {
  DatabaseAbstract,
  IDatabaseClient,
  MutationResponse,
} from '../../shared/connections/database/abstract/abstract.database';
import {
  InspectionServiceType,
  RoadSurfaceType,
  SewerCollectorMaterial,
  SewerSystemType,
  WaterMainMaterial,
} from './domain/enums/inspection-report.enums';
import { InspectionReportModel } from './domain/schemas/models/InspectionReportModel';
import { SewerInspectionDetailModel } from './domain/schemas/models/sewer-inspection-detail.model';
import { WaterInspectionDetailModel } from './domain/schemas/models/water-inspection-detail.model';
import { InspectionReportPostgreSQLPersistence } from './infrastructure/repositories/postgresql/persistence/inspection-report.postgresql.persistence';
import { SewerInspectionDetailPersistenceStrategy } from './infrastructure/repositories/postgresql/strategies/sewer-inspection-detail.persistence.strategy';
import { WaterInspectionDetailPersistenceStrategy } from './infrastructure/repositories/postgresql/strategies/water-inspection-detail.persistence.strategy';

class FakeDatabaseService extends DatabaseAbstract {
  public readonly clientQueryMock = jest.fn<
    Promise<unknown[]>,
    [string, unknown[]?]
  >();

  connect(): Promise<void> {
    return Promise.resolve();
  }
  query<T>(): Promise<T[]> {
    return Promise.resolve([]);
  }
  execute(): Promise<MutationResponse> {
    return Promise.resolve({ affectedRows: 0 });
  }
  async transaction<T>(
    operations: (client: IDatabaseClient) => Promise<T>,
  ): Promise<T> {
    const client: IDatabaseClient = {
      query: <R>(sql: string, params?: unknown[]): Promise<R[]> =>
        this.clientQueryMock(sql, params) as Promise<R[]>,
      execute: jest.fn(),
      release: jest.fn(),
    };
    return await operations(client);
  }
  getClient(): Promise<IDatabaseClient> {
    return Promise.resolve({
      query: <R>(sql: string, params?: unknown[]): Promise<R[]> =>
        this.clientQueryMock(sql, params) as Promise<R[]>,
      execute: jest.fn(),
      release: jest.fn(),
    });
  }
  close(): Promise<void> {
    return Promise.resolve();
  }
}

describe('InspectionReportPostgreSQLPersistence (Transactional Polymorphic Upsert)', () => {
  let db: FakeDatabaseService;
  let repository: InspectionReportPostgreSQLPersistence;

  beforeEach(() => {
    db = new FakeDatabaseService();
    repository = new InspectionReportPostgreSQLPersistence(db, [
      new WaterInspectionDetailPersistenceStrategy(),
      new SewerInspectionDetailPersistenceStrategy(),
    ]);
  });

  it('persists parent + informe_inspeccion_agua atomically for AGUA_POTABLE', async () => {
    db.clientQueryMock
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id_informe: 'insp-water-1',
          id_orden_trabajo: 'ot-1',
          id_solicitud: 'sol-1',
          tipo_servicio: 'AGUA_POTABLE',
          tipo_calzada: 'ASFALTO',
          requiere_cruce_calle: true,
          resultado: 'FACTIBLE',
          distancia_red_m: '8.50',
          condiciones_terreno: 'Firme',
          observaciones: null,
          geom_acometida: 'POINT(-78.1173 0.3517)',
          costo_materiales: '80.00',
          costo_mano_obra: '45.00',
          costo_total: '125.00',
          aprobado: null,
          motivo_rechazo: null,
          id_aprobador: null,
          fecha_aprobacion: null,
          created_at: '2026-12-06T12:00:00.000Z',
          updated_at: '2026-12-06T12:00:00.000Z',
        },
      ])
      .mockResolvedValueOnce([
        {
          id_informe: 'insp-water-1',
          tipo_servicio: 'AGUA_POTABLE',
          diametro_conexion: '1/2"',
          material_red_matriz: 'PVC',
          presion_estimada_psi: '40.50',
          created_at: '2026-12-06T12:00:00.000Z',
          updated_at: '2026-12-06T12:00:00.000Z',
        },
      ]);

    const model = new InspectionReportModel({
      reportId: null,
      workOrderId: 'ot-1',
      solicitudId: 'sol-1',
      serviceType: InspectionServiceType.AGUA_POTABLE,
      roadSurfaceType: RoadSurfaceType.ASFALTO,
      requiresStreetCrossing: true,
      result: 'FACTIBLE',
      networkDistanceM: 8.5,
      terrainConditions: 'Firme',
      observations: null,
      geomAcometida: 'POINT(-78.1173 0.3517)',
      materialCost: 80,
      laborCost: 45,
      waterDetail: new WaterInspectionDetailModel({
        connectionDiameter: '1/2"',
        waterMainMaterial: WaterMainMaterial.PVC,
        estimatedPressurePsi: 40.5,
      }),
      sewerDetail: null,
      approved: null,
      rejectionReason: null,
      approverId: null,
      approvalDate: null,
    });

    const saved = await repository.createInspectionReport(model);

    expect(saved?.reportId).toBe('insp-water-1');
    expect(saved?.serviceType).toBe(InspectionServiceType.AGUA_POTABLE);
    expect(saved?.totalCost).toBe(125);
    expect(saved?.waterDetail?.estimatedPressurePsi).toBe(40.5);
    expect(saved?.sewerDetail).toBeNull();
    expect(db.clientQueryMock).toHaveBeenCalledTimes(3);
  });

  it('deletes previous water detail BEFORE switching tipo_servicio to ALCANTARILLADO', async () => {
    db.clientQueryMock
      .mockResolvedValueOnce([
        { id_informe: 'insp-switch-1', tipo_servicio: 'AGUA_POTABLE' },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id_informe: 'insp-switch-1',
          id_orden_trabajo: 'ot-2',
          id_solicitud: 'sol-2',
          tipo_servicio: 'ALCANTARILLADO',
          tipo_calzada: 'ADOQUIN',
          requiere_cruce_calle: false,
          resultado: 'FACTIBLE',
          distancia_red_m: '10.00',
          condiciones_terreno: null,
          observaciones: null,
          geom_acometida: null,
          costo_materiales: '100.00',
          costo_mano_obra: '60.00',
          costo_total: '160.00',
          aprobado: null,
          motivo_rechazo: null,
          id_aprobador: null,
          fecha_aprobacion: null,
          created_at: '2026-12-06T12:00:00.000Z',
          updated_at: '2026-12-06T12:00:00.000Z',
        },
      ])
      .mockResolvedValueOnce([
        {
          id_informe: 'insp-switch-1',
          tipo_servicio: 'ALCANTARILLADO',
          tipo_sistema: 'SANITARIO',
          diametro_tuberia: '160mm (6")',
          profundidad_colector_m: '2.10',
          descarga_por_gravedad: true,
          requiere_caja_revision: true,
          material_colector_matriz: 'HORMIGON',
          created_at: '2026-12-06T12:00:00.000Z',
          updated_at: '2026-12-06T12:00:00.000Z',
        },
      ]);

    const model = new InspectionReportModel({
      reportId: null,
      workOrderId: 'ot-2',
      solicitudId: 'sol-2',
      serviceType: InspectionServiceType.ALCANTARILLADO,
      roadSurfaceType: RoadSurfaceType.ADOQUIN,
      requiresStreetCrossing: false,
      result: 'FACTIBLE',
      networkDistanceM: 10,
      terrainConditions: null,
      observations: null,
      geomAcometida: null,
      materialCost: 100,
      laborCost: 60,
      waterDetail: null,
      sewerDetail: new SewerInspectionDetailModel({
        systemType: SewerSystemType.SANITARIO,
        pipeDiameter: '160mm (6")',
        collectorDepthMeters: 2.1,
        gravityDischarge: true,
        requiresInspectionBox: true,
        collectorMainMaterial: SewerCollectorMaterial.HORMIGON,
      }),
      approved: null,
      rejectionReason: null,
      approverId: null,
      approvalDate: null,
    });

    const saved = await repository.createInspectionReport(model);

    expect(saved?.serviceType).toBe(InspectionServiceType.ALCANTARILLADO);
    expect(saved?.sewerDetail?.collectorDepthMeters).toBe(2.1);
    expect(saved?.waterDetail).toBeNull();
    const secondQuerySql = db.clientQueryMock.mock.calls[1][0];
    expect(secondQuerySql).toContain(
      'DELETE FROM acometidas.informe_inspeccion_agua',
    );
  });
});
