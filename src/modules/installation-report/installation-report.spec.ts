import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../settings/environments/status-code';
import { SubmitInstallationReportDto } from './application/dto/request/submit-installation-report.dto';
import { InstallationReportResponseDto } from './application/dto/response/installation-report.response.dto';
import { SubmitInstallationReportUseCase } from './application/usecases/submit-installation-report.usecase';
import { InterfaceInstallationReportRepository } from './domain/contracts/installation-report.interface.repository';
import {
  BoxCoverMaterial,
  InstallationServiceType,
  IntervenedSurfaceType,
  JunctionType,
  MeterLocation,
  PipeMaterial,
  SewerSystemType,
} from './domain/enums/installation-report.enums';
import { InstallationDetailPolicyRegistry } from './domain/policies/installation-detail-policy.registry';
import { SewerInstallationDetailPolicy } from './domain/policies/sewer-installation-detail.policy';
import { WaterInstallationDetailPolicy } from './domain/policies/water-installation-detail.policy';
import { InstallationReportModel } from './domain/schemas/models/InstallationReportModel';

describe('InstallationReport Module (Agua Potable & Alcantarillado)', () => {
  let policyRegistry: InstallationDetailPolicyRegistry;
  let repositoryMock: jest.Mocked<InterfaceInstallationReportRepository>;
  let closeWorkOrderMock: jest.Mock;
  let changeRequestStatusMock: jest.Mock;
  let useCase: SubmitInstallationReportUseCase;

  beforeEach(() => {
    policyRegistry = new InstallationDetailPolicyRegistry([
      new WaterInstallationDetailPolicy(),
      new SewerInstallationDetailPolicy(),
    ]);

    closeWorkOrderMock = jest.fn();
    changeRequestStatusMock = jest.fn();

    repositoryMock = {
      resolveWorkOrderContext: jest.fn(),
      createInstallationReport: jest.fn(),
      getReportByWorkOrderId: jest.fn(),
      approveInstallationReport: jest.fn(),
      changeRequestStatus: changeRequestStatusMock,
      closeWorkOrder: closeWorkOrderMock,
      getClientIdBySolicitud: jest.fn(),
      getWorkOrderInstallationDetailByOrderCodeOrRequestNumber: jest.fn(),
    };

    useCase = new SubmitInstallationReportUseCase(
      repositoryMock,
      policyRegistry,
    );
  });

  describe('AGUA_POTABLE submissions', () => {
    it('submits structured AGUA_POTABLE report with all new fields', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-1',
        connectionType: 'AGUA_POTABLE',
      });
      repositoryMock.createInstallationReport.mockImplementation(
        (report: InstallationReportModel) =>
          Promise.resolve(
            new InstallationReportModel({
              ...report,
              reportId: 'rep-water-1',
              installationDate: '2026-12-06T12:00:00.000Z',
            }),
          ),
      );

      const dto: SubmitInstallationReportDto = {
        workOrderId: 'ot-water-1',
        userId: 'tech-1',
        serviceType: InstallationServiceType.AGUA_POTABLE,
        result: 'EXITOSO',
        waterDetail: {
          meterNumber: 'MED-001',
          meterBrand: 'ELSTER',
          meterModel: 'V100',
          initialReading: 1.5,
          securitySeal: 'SEL-123',
          connectionDiameter: '1/2"',
          networkPressurePsi: 42.5,
          meterLocation: MeterLocation.NICHO_FACHADA,
          geomMeter: 'POINT(-78.1173 0.3517)',
        },
        observations: 'Instalación conforme',
      };

      const saved = await useCase.execute(
        dto,
        'tech-1',
        'INSTALACION_EJECUTADA',
      );
      const responseDto = new InstallationReportResponseDto(saved);

      expect(saved.serviceType).toBe(InstallationServiceType.AGUA_POTABLE);
      expect(saved.waterDetail?.meterNumber).toBe('MED-001');
      expect(saved.waterDetail?.meterBrand).toBe('ELSTER');
      expect(saved.waterDetail?.meterLocation).toBe(
        MeterLocation.NICHO_FACHADA,
      );
      expect(saved.sewerDetail).toBeNull();
      // Backwards-compatible flat fields preserved
      expect(responseDto.meterNumber).toBe('MED-001');
      expect(responseDto.initialReading).toBe(1.5);
      expect(responseDto.waterDetail?.networkPressurePsi).toBe(42.5);
      expect(closeWorkOrderMock).toHaveBeenCalledWith(
        'ot-water-1',
        'INSTALACION_EJECUTADA',
        'tech-1',
      );
      expect(changeRequestStatusMock).toHaveBeenCalledWith(
        'sol-1',
        'INSTALACION_COMPLETADA',
        'tech-1',
        'Informe de instalación (AGUA_POTABLE) enviado.',
      );
    });

    it('preserves 100% backwards compatibility with legacy flat water payloads', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-legacy',
        connectionType: 'AGUA_POTABLE',
      });
      repositoryMock.createInstallationReport.mockImplementation(
        (report: InstallationReportModel) =>
          Promise.resolve(
            new InstallationReportModel({
              ...report,
              reportId: 'rep-legacy-1',
            }),
          ),
      );

      const legacyDto: SubmitInstallationReportDto = {
        workOrderId: 'ot-legacy',
        userId: 'tech-1',
        result: 'EXITOSO',
        meterNumber: 'MED-LEGACY',
        initialReading: 0,
        securitySeal: 'SEL-OLD',
        connectionDiameter: '1/2"',
        geomMeter: 'POINT(-78.12 0.35)',
      };

      const saved = await useCase.execute(
        legacyDto,
        'tech-1',
        'INSTALACION_EJECUTADA',
      );

      expect(saved.serviceType).toBe(InstallationServiceType.AGUA_POTABLE);
      expect(saved.waterDetail?.meterNumber).toBe('MED-LEGACY');
      expect(saved.waterDetail?.meterLocation).toBe(MeterLocation.ACERA);
    });

    it('rejects negative initialReading with 400 RpcException', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-1',
        connectionType: 'AGUA_POTABLE',
      });

      const dto: SubmitInstallationReportDto = {
        workOrderId: 'ot-1',
        userId: 'tech-1',
        serviceType: InstallationServiceType.AGUA_POTABLE,
        result: 'EXITOSO',
        waterDetail: {
          meterNumber: 'MED-001',
          initialReading: -5,
          securitySeal: 'SEL-1',
          connectionDiameter: '1/2"',
        },
      };

      await expect(
        useCase.execute(dto, 'tech-1', 'INSTALACION_EJECUTADA'),
      ).rejects.toMatchObject(
        new RpcException({
          message:
            'El campo initialReading (lectura_inicial) debe ser un número mayor o igual a 0',
          statusCode: statusCode.BAD_REQUEST,
        }),
      );
    });
  });

  describe('ALCANTARILLADO submissions', () => {
    it('submits structured ALCANTARILLADO report with all fields', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-sewer-1',
        connectionType: 'ALCANTARILLADO',
      });
      repositoryMock.createInstallationReport.mockImplementation(
        (report: InstallationReportModel) =>
          Promise.resolve(
            new InstallationReportModel({
              ...report,
              reportId: 'rep-sewer-1',
            }),
          ),
      );

      const dto: SubmitInstallationReportDto = {
        workOrderId: 'ot-sewer-1',
        userId: 'tech-2',
        serviceType: InstallationServiceType.ALCANTARILLADO,
        result: 'EXITOSO',
        sewerDetail: {
          systemType: SewerSystemType.SANITARIO,
          pipeDiameter: '160mm (6")',
          pipeMaterial: PipeMaterial.PVC,
          connectionLengthMeters: 12.5,
          junctionDepthMeters: 1.85,
          junctionType: JunctionType.POZO_REVISION,
          hasInspectionBox: true,
          inspectionBoxDimension: '0.60x0.60m',
          boxCoverMaterial: BoxCoverMaterial.HIERRO_DUCTIL,
          intervenedSurfaceType: IntervenedSurfaceType.ADOQUIN,
          requiresSurfaceRestoration: true,
          geomInspectionBox: 'POINT(-78.1173 0.3517)',
          geomJunctionPoint: 'POINT(-78.1175 0.3519)',
        },
      };

      const saved = await useCase.execute(
        dto,
        'tech-2',
        'INSTALACION_EJECUTADA',
      );
      const responseDto = new InstallationReportResponseDto(saved);

      expect(saved.serviceType).toBe(InstallationServiceType.ALCANTARILLADO);
      expect(saved.waterDetail).toBeNull();
      expect(saved.sewerDetail?.systemType).toBe(SewerSystemType.SANITARIO);
      expect(saved.sewerDetail?.connectionLengthMeters).toBe(12.5);
      expect(saved.sewerDetail?.boxCoverMaterial).toBe(
        BoxCoverMaterial.HIERRO_DUCTIL,
      );
      expect(responseDto.sewerDetail?.requiresSurfaceRestoration).toBe(true);
      expect(responseDto.meterNumber).toBeNull();
      expect(changeRequestStatusMock).toHaveBeenCalledWith(
        'sol-sewer-1',
        'INSTALACION_COMPLETADA',
        'tech-2',
        'Informe de instalación (ALCANTARILLADO) enviado.',
      );
    });

    it('allows FALLIDO report without detail and infers ALCANTARILLADO from solicitud', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-sewer-fail',
        connectionType: 'ALCANTARILLADO',
      });
      repositoryMock.createInstallationReport.mockImplementation(
        (report: InstallationReportModel) =>
          Promise.resolve(
            new InstallationReportModel({
              ...report,
              reportId: 'rep-sewer-fail',
            }),
          ),
      );

      const dto: SubmitInstallationReportDto = {
        workOrderId: 'ot-sewer-fail',
        userId: 'tech-2',
        result: 'FALLIDO',
        observations: 'Red matriz obstruida',
      };

      const saved = await useCase.execute(
        dto,
        'tech-2',
        'INSTALACION_EJECUTADA',
      );

      expect(saved.serviceType).toBe(InstallationServiceType.ALCANTARILLADO);
      expect(saved.sewerDetail).toBeNull();
      expect(saved.waterDetail).toBeNull();
      expect(changeRequestStatusMock).toHaveBeenCalledWith(
        'sol-sewer-fail',
        'INSTALACION_FALLIDA',
        'tech-2',
        'Informe de instalación (ALCANTARILLADO) enviado.',
      );
    });

    it('rejects ALCANTARILLADO with non-positive connectionLengthMeters', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-sewer-2',
        connectionType: 'ALCANTARILLADO',
      });

      const dto: SubmitInstallationReportDto = {
        workOrderId: 'ot-sewer-2',
        userId: 'tech-2',
        serviceType: InstallationServiceType.ALCANTARILLADO,
        result: 'EXITOSO',
        sewerDetail: {
          systemType: SewerSystemType.PLUVIAL,
          pipeDiameter: '110mm (4")',
          pipeMaterial: PipeMaterial.PVC,
          connectionLengthMeters: 0,
        },
      };

      await expect(
        useCase.execute(dto, 'tech-2', 'INSTALACION_EJECUTADA'),
      ).rejects.toMatchObject(
        new RpcException({
          message:
            'El campo connectionLengthMeters (longitud_acometida_m) debe ser un número mayor a 0',
          statusCode: statusCode.BAD_REQUEST,
        }),
      );
    });

    it('rejects mismatched waterDetail on ALCANTARILLADO serviceType', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-sewer-3',
        connectionType: 'ALCANTARILLADO',
      });

      const dto: SubmitInstallationReportDto = {
        workOrderId: 'ot-sewer-3',
        userId: 'tech-2',
        serviceType: InstallationServiceType.ALCANTARILLADO,
        result: 'EXITOSO',
        waterDetail: {
          meterNumber: 'MED-1',
          securitySeal: 'SEL-1',
          connectionDiameter: '1/2"',
        },
      };

      await expect(
        useCase.execute(dto, 'tech-2', 'INSTALACION_EJECUTADA'),
      ).rejects.toMatchObject(
        new RpcException({
          message:
            'No se puede enviar waterDetail cuando el tipo de servicio es ALCANTARILLADO',
          statusCode: statusCode.BAD_REQUEST,
        }),
      );
    });
  });
});
