import { INotificationPort } from '../../shared/notifications/notification.port';
import {
  DatabaseAbstract,
  IDatabaseClient,
  MutationResponse,
} from '../../shared/connections/database/abstract/abstract.database';
import {
  RegisterCadastralAndActivateUseCase,
  RegisterCadastralDto,
} from './application/usecases/RegisterCadastralAndActivateUseCase';
import { InterfaceCadastralRepository } from './domain/contracts/cadastral.interface.repository';
import { IConnectionActivationPort } from './domain/contracts/connection-activation.port';
import { IInitialReadingPort } from './domain/contracts/initial-reading.port';
import { CadastralRegistrationModel } from './domain/schemas/models/CadastralRegistrationModel';
import { PostgreSqlInitialReadingAdapter } from './infrastructure/adapters/postgresql-initial-reading.adapter';

class FakeCadastralDb extends DatabaseAbstract {
  public readonly transactionMock = jest.fn();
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
    this.transactionMock();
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

const buildBaseDto = (
  overrides: Partial<RegisterCadastralDto> = {},
): RegisterCadastralDto => ({
  solicitudId: 'sol-1',
  contractId: 'ctr-1',
  cadastralKey: '01-02-003',
  meterNumber: 'MED-001',
  exactAddress: 'Calle Bolívar 123',
  longitude: -78.1173,
  latitude: 0.3517,
  connectionDiameter: '1/2"',
  serviceType: 'AGUA_POTABLE',
  installationDate: '2026-12-06',
  accountNumber: 'CTA-001',
  registratorId: 'user-1',
  ...overrides,
});

describe('Cadastral Initial Reading Eligibility (AGUA_POTABLE vs ALCANTARILLADO)', () => {
  let repositoryMock: jest.Mocked<InterfaceCadastralRepository>;
  let activationMock: jest.Mocked<IConnectionActivationPort>;
  let initialReadingMock: jest.Mocked<IInitialReadingPort>;
  let registerInitialReadingFn: jest.Mock;
  let notificationMock: INotificationPort;
  let useCase: RegisterCadastralAndActivateUseCase;

  beforeEach(() => {
    registerInitialReadingFn = jest.fn().mockResolvedValue(null);

    repositoryMock = {
      registerCadastral: jest
        .fn()
        .mockImplementation((reg: CadastralRegistrationModel) =>
          Promise.resolve(
            new CadastralRegistrationModel(
              'reg-1',
              reg.solicitudId,
              reg.contractId,
              reg.cadastralKey,
              reg.meterNumber,
              reg.exactAddress,
              reg.longitude,
              reg.latitude,
              reg.connectionDiameter,
              reg.serviceType,
              reg.installationDate,
              reg.accountNumber,
              reg.registratorId,
            ),
          ),
        ),
      changeRequestStatus: jest.fn().mockResolvedValue(undefined),
      getClientIdBySolicitud: jest.fn().mockResolvedValue('client-1'),
      getSolicitudServiceType: jest.fn().mockResolvedValue(null),
      ensureConnectionActiveState: jest.fn().mockResolvedValue(undefined),
    };

    activationMock = {
      activateConnection: jest.fn().mockResolvedValue({
        connectionId: '01-02-003',
        previousStateId: 1,
        newStateId: 2,
      }),
    };

    initialReadingMock = {
      registerInitialReading: registerInitialReadingFn,
    };

    notificationMock = {
      notifySuministroActivo: jest.fn(),
    } as unknown as INotificationPort;

    useCase = new RegisterCadastralAndActivateUseCase(
      repositoryMock,
      activationMock,
      initialReadingMock,
      notificationMock,
    );
  });

  it('registers initial reading when serviceType is AGUA_POTABLE', async () => {
    await useCase.execute(buildBaseDto({ serviceType: 'AGUA_POTABLE' }));

    expect(registerInitialReadingFn).toHaveBeenCalledTimes(1);
    expect(registerInitialReadingFn).toHaveBeenCalledWith(
      expect.objectContaining({
        solicitudId: 'sol-1',
        serviceType: 'AGUA_POTABLE',
      }),
    );
  });

  it('skips initial reading when serviceType is ALCANTARILLADO', async () => {
    await useCase.execute(buildBaseDto({ serviceType: 'ALCANTARILLADO' }));

    expect(registerInitialReadingFn).not.toHaveBeenCalled();
  });

  it('resolves ALCANTARILLADO from DB when dto.serviceType is omitted and skips initial reading', async () => {
    repositoryMock.getSolicitudServiceType.mockResolvedValue('ALCANTARILLADO');

    await useCase.execute(buildBaseDto({ serviceType: undefined }));

    expect(registerInitialReadingFn).not.toHaveBeenCalled();
  });

  it('resolves AGUA_POTABLE from DB when dto.serviceType is omitted and registers initial reading', async () => {
    repositoryMock.getSolicitudServiceType.mockResolvedValue('AGUA_POTABLE');

    await useCase.execute(buildBaseDto({ serviceType: undefined }));

    expect(registerInitialReadingFn).toHaveBeenCalledTimes(1);
  });

  it('PostgreSqlInitialReadingAdapter skips DB transaction immediately for ALCANTARILLADO', async () => {
    const db = new FakeCadastralDb();
    const adapter = new PostgreSqlInitialReadingAdapter(db);

    const result = await adapter.registerInitialReading({
      connectionId: '01-02-003',
      cadastralKey: '01-02-003',
      solicitudId: 'sol-sewer',
      meterNumber: 'S/M',
      serviceType: 'ALCANTARILLADO',
      userId: 'user-1',
    });

    expect(result).toBeNull();
    expect(db.transactionMock).not.toHaveBeenCalled();
  });

  it('PostgreSqlInitialReadingAdapter skips INSERT INTO public.lectura when DB reports ALCANTARILLADO', async () => {
    const db = new FakeCadastralDb();
    const adapter = new PostgreSqlInitialReadingAdapter(db);

    db.clientQueryMock
      // 1. public.acometida lookup
      .mockResolvedValueOnce([
        {
          acometida_id: '01-02-003',
          sector: 1,
          cuenta: 2,
          clave_catastral: '01-02-003',
        },
      ])
      // 2. existing reading check
      .mockResolvedValueOnce([])
      // 3. report + solicitud lookup returns ALCANTARILLADO
      .mockResolvedValueOnce([
        {
          lectura_inicial: null,
          tipo_servicio: 'ALCANTARILLADO',
        },
      ]);

    const result = await adapter.registerInitialReading({
      connectionId: '01-02-003',
      cadastralKey: '01-02-003',
      solicitudId: 'sol-sewer',
      meterNumber: 'S/M',
      userId: 'user-1',
    });

    expect(result).toBeNull();
    expect(db.clientQueryMock).toHaveBeenCalledTimes(3);
  });
});
