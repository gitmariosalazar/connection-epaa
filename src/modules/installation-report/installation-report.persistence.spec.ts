import {
  DatabaseAbstract,
  IDatabaseClient,
  MutationResponse,
} from '../../shared/connections/database/abstract/abstract.database';
import {
  InstallationServiceType,
  IntervenedSurfaceType,
  JunctionType,
  MeterLocation,
  PipeMaterial,
  SewerSystemType,
} from './domain/enums/installation-report.enums';
import { InstallationReportModel } from './domain/schemas/models/InstallationReportModel';
import { SewerInstallationDetailModel } from './domain/schemas/models/sewer-installation-detail.model';
import { WaterInstallationDetailModel } from './domain/schemas/models/water-installation-detail.model';
import { InstallationReportPostgreSQLPersistence } from './infrastructure/repositories/postgresql/persistence/installation-report.postgresql.persistence';
import { SewerInstallationDetailPersistenceStrategy } from './infrastructure/repositories/postgresql/strategies/sewer-installation-detail.persistence.strategy';
import { WaterInstallationDetailPersistenceStrategy } from './infrastructure/repositories/postgresql/strategies/water-installation-detail.persistence.strategy';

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

describe('InstallationReportPostgreSQLPersistence (Transactional Polymorphic Upsert)', () => {
  let db: FakeDatabaseService;
  let repository: InstallationReportPostgreSQLPersistence;

  beforeEach(() => {
    db = new FakeDatabaseService();
    repository = new InstallationReportPostgreSQLPersistence(db, [
      new WaterInstallationDetailPersistenceStrategy(),
      new SewerInstallationDetailPersistenceStrategy(),
    ]);
  });

  it('persists parent + informe_instalacion_agua atomically for AGUA_POTABLE', async () => {
    db.clientQueryMock
      // 1. Check existing report
      .mockResolvedValueOnce([])
      // 2. Upsert parent informe_instalacion
      .mockResolvedValueOnce([
        {
          id_informe: 'inf-water-1',
          id_orden_trabajo: 'ot-1',
          id_solicitud: 'sol-1',
          tipo_servicio: 'AGUA_POTABLE',
          resultado: 'EXITOSO',
          fecha_instalacion: '2026-12-06T12:00:00.000Z',
          condiciones_finales: 'OK',
          observaciones: null,
          firma_cliente: null,
          aprobado: null,
          id_aprobador: null,
          fecha_aprobacion: null,
          created_at: '2026-12-06T12:00:00.000Z',
          updated_at: '2026-12-06T12:00:00.000Z',
        },
      ])
      // 3. Upsert child informe_instalacion_agua
      .mockResolvedValueOnce([
        {
          id_informe: 'inf-water-1',
          tipo_servicio: 'AGUA_POTABLE',
          numero_medidor: 'MED-100',
          marca_medidor: 'ELSTER',
          modelo_medidor: 'V100',
          lectura_inicial: '0.00',
          sello_seguridad: 'SEL-100',
          diametro_conexion: '1/2"',
          presion_red_psi: '40.50',
          ubicacion_medidor: 'ACERA',
          geom_medidor: 'POINT(-78.1173 0.3517)',
          created_at: '2026-12-06T12:00:00.000Z',
          updated_at: '2026-12-06T12:00:00.000Z',
        },
      ]);

    const model = new InstallationReportModel({
      reportId: null,
      workOrderId: 'ot-1',
      solicitudId: 'sol-1',
      serviceType: InstallationServiceType.AGUA_POTABLE,
      result: 'EXITOSO',
      installationDate: null,
      waterDetail: new WaterInstallationDetailModel({
        meterNumber: 'MED-100',
        meterBrand: 'ELSTER',
        meterModel: 'V100',
        initialReading: 0,
        securitySeal: 'SEL-100',
        connectionDiameter: '1/2"',
        networkPressurePsi: 40.5,
        meterLocation: MeterLocation.ACERA,
        geomMeter: 'POINT(-78.1173 0.3517)',
      }),
      sewerDetail: null,
      finalConditions: 'OK',
      observations: null,
      clientSignatureUrl: null,
      approved: null,
      approverId: null,
      approvalDate: null,
      createdAt: null,
      updatedAt: null,
    });

    const saved = await repository.createInstallationReport(model);

    expect(saved?.reportId).toBe('inf-water-1');
    expect(saved?.serviceType).toBe(InstallationServiceType.AGUA_POTABLE);
    expect(saved?.waterDetail?.initialReading).toBe(0);
    expect(saved?.waterDetail?.networkPressurePsi).toBe(40.5);
    expect(saved?.sewerDetail).toBeNull();
    expect(db.clientQueryMock).toHaveBeenCalledTimes(3);
  });

  it('deletes previous water detail BEFORE switching tipo_servicio to ALCANTARILLADO', async () => {
    db.clientQueryMock
      // 1. Existing report was AGUA_POTABLE
      .mockResolvedValueOnce([
        { id_informe: 'inf-switch-1', tipo_servicio: 'AGUA_POTABLE' },
      ])
      // 2. Delete from acometidas.informe_instalacion_agua
      .mockResolvedValueOnce([])
      // 3. Upsert parent with ALCANTARILLADO
      .mockResolvedValueOnce([
        {
          id_informe: 'inf-switch-1',
          id_orden_trabajo: 'ot-2',
          id_solicitud: 'sol-2',
          tipo_servicio: 'ALCANTARILLADO',
          resultado: 'EXITOSO',
          fecha_instalacion: '2026-12-06T12:00:00.000Z',
          condiciones_finales: null,
          observaciones: null,
          firma_cliente: null,
          aprobado: null,
          id_aprobador: null,
          fecha_aprobacion: null,
          created_at: '2026-12-06T12:00:00.000Z',
          updated_at: '2026-12-06T12:00:00.000Z',
        },
      ])
      // 4. Upsert child informe_instalacion_alcantarillado
      .mockResolvedValueOnce([
        {
          id_informe: 'inf-switch-1',
          tipo_servicio: 'ALCANTARILLADO',
          tipo_sistema: 'SANITARIO',
          diametro_tuberia: '160mm (6")',
          material_tuberia: 'PVC',
          longitud_acometida_m: '10.50',
          profundidad_empalme_m: '1.60',
          tipo_empalme: 'SILLETA',
          tiene_caja_revision: true,
          dimension_caja_revision: '0.60x0.60m',
          material_tapa_caja: 'HORMIGON',
          tipo_calzada_intervenida: 'TIERRA',
          requiere_reposicion: false,
          geom_caja_revision: 'POINT(-78.1173 0.3517)',
          geom_punto_empalme: null,
          created_at: '2026-12-06T12:00:00.000Z',
          updated_at: '2026-12-06T12:00:00.000Z',
        },
      ]);

    const model = new InstallationReportModel({
      reportId: null,
      workOrderId: 'ot-2',
      solicitudId: 'sol-2',
      serviceType: InstallationServiceType.ALCANTARILLADO,
      result: 'EXITOSO',
      installationDate: null,
      waterDetail: null,
      sewerDetail: new SewerInstallationDetailModel({
        systemType: SewerSystemType.SANITARIO,
        pipeDiameter: '160mm (6")',
        pipeMaterial: PipeMaterial.PVC,
        connectionLengthMeters: 10.5,
        junctionDepthMeters: 1.6,
        junctionType: JunctionType.SILLETA,
        hasInspectionBox: true,
        inspectionBoxDimension: '0.60x0.60m',
        boxCoverMaterial: null,
        intervenedSurfaceType: IntervenedSurfaceType.TIERRA,
        requiresSurfaceRestoration: false,
        geomInspectionBox: 'POINT(-78.1173 0.3517)',
        geomJunctionPoint: null,
      }),
      finalConditions: null,
      observations: null,
      clientSignatureUrl: null,
      approved: null,
      approverId: null,
      approvalDate: null,
      createdAt: null,
      updatedAt: null,
    });

    const saved = await repository.createInstallationReport(model);

    expect(saved?.serviceType).toBe(InstallationServiceType.ALCANTARILLADO);
    expect(saved?.sewerDetail?.connectionLengthMeters).toBe(10.5);
    expect(saved?.waterDetail).toBeNull();
    // Verify DELETE from informe_instalacion_agua ran as 2nd query (before parent UPDATE)
    const secondQuerySql = db.clientQueryMock.mock.calls[1][0];
    expect(secondQuerySql).toContain(
      'DELETE FROM acometidas.informe_instalacion_agua',
    );
  });
});
