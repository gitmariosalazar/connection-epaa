import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../settings/environments/status-code';
import { INotificationPort } from '../../shared/notifications/notification.port';
import { ApproveInspectionReportDto } from './application/dto/request/approve-inspection-report.dto';
import { SubmitInspectionReportDto } from './application/dto/request/submit-inspection-report.dto';
import { UploadSignedInspectionReportDto } from './application/dto/request/upload-signed-inspection-report.dto';
import { InspectionReportResponseDto } from './application/dto/response/inspection-report.response.dto';
import { ApproveInspectionReportUseCase } from './application/usecases/approve-inspection-report.usecase';
import { SubmitInspectionReportUseCase } from './application/usecases/submit-inspection-report.usecase';
import { UploadSignedInspectionReportUseCase } from './application/usecases/upload-signed-inspection-report.usecase';
import { InterfaceInspectionReportRepository } from './domain/contracts/inspection-report.interface.repository';
import {
  InspectionServiceType,
  RoadSurfaceType,
  SewerCollectorMaterial,
  SewerSystemType,
  WaterMainMaterial,
} from './domain/enums/inspection-report.enums';
import { InspectionDetailPolicyRegistry } from './domain/policies/inspection-detail-policy.registry';
import { SewerInspectionDetailPolicy } from './domain/policies/sewer-inspection-detail.policy';
import { WaterInspectionDetailPolicy } from './domain/policies/water-inspection-detail.policy';
import { InspectionReportModel } from './domain/schemas/models/InspectionReportModel';

describe('InspectionReport Module (Agua Potable & Alcantarillado)', () => {
  let policyRegistry: InspectionDetailPolicyRegistry;
  let repositoryMock: jest.Mocked<InterfaceInspectionReportRepository>;
  let closeWorkOrderMock: jest.Mock;
  let changeRequestStatusMock: jest.Mock;
  let notifyInformeSubidoMock: jest.Mock;
  let notificationMock: INotificationPort;
  let useCase: SubmitInspectionReportUseCase;

  beforeEach(() => {
    policyRegistry = new InspectionDetailPolicyRegistry([
      new WaterInspectionDetailPolicy(),
      new SewerInspectionDetailPolicy(),
    ]);

    closeWorkOrderMock = jest.fn();
    changeRequestStatusMock = jest.fn();
    notifyInformeSubidoMock = jest.fn();

    repositoryMock = {
      resolveWorkOrderContext: jest.fn(),
      createInspectionReport: jest.fn(),
      approveInspectionReport: jest.fn(),
      attachSignedReportDocument: jest.fn(),
      getSignedReportUrlByReportId: jest.fn(),
      getReportByWorkOrderId: jest.fn(),
      closeWorkOrder: closeWorkOrderMock,
      getClientIdBySolicitud: jest.fn(),
      getAnalystIdBySolicitud: jest.fn().mockResolvedValue('analyst-1'),
      changeRequestStatus: changeRequestStatusMock,
      getWorkOrderInspectionDetailByOrderCodeOrRequestNumber: jest.fn(),
    };

    notificationMock = {
      notifyInformeSubido: notifyInformeSubidoMock,
    } as unknown as INotificationPort;

    useCase = new SubmitInspectionReportUseCase(
      repositoryMock,
      notificationMock,
      policyRegistry,
    );
  });

  describe('AGUA_POTABLE inspections', () => {
    it('submits structured AGUA_POTABLE inspection report with all fields', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-water-1',
        connectionType: 'AGUA_POTABLE',
      });
      repositoryMock.createInspectionReport.mockImplementation(
        (report: InspectionReportModel) =>
          Promise.resolve(
            new InspectionReportModel({
              ...report,
              reportId: 'insp-water-1',
            }),
          ),
      );

      const dto: SubmitInspectionReportDto = {
        workOrderId: 'ot-water-1',
        solicitudId: 'sol-water-1',
        serviceType: InspectionServiceType.AGUA_POTABLE,
        roadSurfaceType: RoadSurfaceType.ASFALTO,
        requiresStreetCrossing: true,
        result: 'FACTIBLE',
        networkDistanceM: 7.5,
        terrainConditions: 'Terreno estable',
        observations: 'Factible conexión',
        longitude: -78.1173,
        latitude: 0,
        materialCost: 80,
        laborCost: 40,
        waterDetail: {
          connectionDiameter: '1/2"',
          waterMainMaterial: WaterMainMaterial.PVC,
          estimatedPressurePsi: 42.5,
        },
        technicianId: 'tech-1',
        completedStatus: 'COMPLETADA',
      };

      const saved = await useCase.execute(dto);
      const responseDto = new InspectionReportResponseDto(saved);

      expect(saved.serviceType).toBe(InspectionServiceType.AGUA_POTABLE);
      expect(saved.roadSurfaceType).toBe(RoadSurfaceType.ASFALTO);
      expect(saved.requiresStreetCrossing).toBe(true);
      expect(saved.geomAcometida).toBe('POINT(-78.1173 0)');
      expect(saved.totalCost).toBe(120);
      expect(saved.waterDetail?.connectionDiameter).toBe('1/2"');
      expect(saved.waterDetail?.waterMainMaterial).toBe(WaterMainMaterial.PVC);
      expect(saved.waterDetail?.estimatedPressurePsi).toBe(42.5);
      expect(saved.sewerDetail).toBeNull();
      expect(responseDto.connectionDiameter).toBe('1/2"');
      expect(closeWorkOrderMock).toHaveBeenCalledWith(
        'ot-water-1',
        'COMPLETADA',
        'tech-1',
      );
      expect(changeRequestStatusMock).toHaveBeenCalledWith(
        'sol-water-1',
        'INFORME_EN_REVISION',
        'tech-1',
        'Informe técnico de inspección (AGUA_POTABLE) enviado, pendiente de revisión administrativa',
      );
      expect(notifyInformeSubidoMock).toHaveBeenCalledWith(
        'analyst-1',
        'sol-water-1',
      );
    });

    it('preserves backwards compatibility with legacy flat payload and completedStatusId', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-legacy',
        connectionType: 'AGUA_POTABLE',
      });
      repositoryMock.createInspectionReport.mockImplementation(
        (report: InspectionReportModel) =>
          Promise.resolve(
            new InspectionReportModel({
              ...report,
              reportId: 'insp-legacy-1',
            }),
          ),
      );

      const legacyDto: SubmitInspectionReportDto = {
        workOrderId: 'ot-legacy',
        solicitudId: 'sol-legacy',
        result: 'FACTIBLE',
        networkDistanceM: 5,
        connectionDiameter: '3/4"',
        technicianId: 'tech-1',
        completedStatusId: 3,
      };

      const saved = await useCase.execute(legacyDto);

      expect(saved.serviceType).toBe(InspectionServiceType.AGUA_POTABLE);
      expect(saved.roadSurfaceType).toBe(RoadSurfaceType.TIERRA);
      expect(saved.requiresStreetCrossing).toBe(false);
      expect(saved.waterDetail?.connectionDiameter).toBe('3/4"');
      expect(closeWorkOrderMock).toHaveBeenCalledWith(
        'ot-legacy',
        'COMPLETADA',
        'tech-1',
      );
    });
  });

  describe('ALCANTARILLADO inspections', () => {
    it('submits structured ALCANTARILLADO inspection report with all fields', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-sewer-1',
        connectionType: 'ALCANTARILLADO',
      });
      repositoryMock.createInspectionReport.mockImplementation(
        (report: InspectionReportModel) =>
          Promise.resolve(
            new InspectionReportModel({
              ...report,
              reportId: 'insp-sewer-1',
            }),
          ),
      );

      const dto: SubmitInspectionReportDto = {
        workOrderId: 'ot-sewer-1',
        serviceType: InspectionServiceType.ALCANTARILLADO,
        roadSurfaceType: RoadSurfaceType.ADOQUIN,
        requiresStreetCrossing: true,
        result: 'FACTIBLE',
        networkDistanceM: 11.2,
        sewerDetail: {
          systemType: SewerSystemType.SANITARIO,
          pipeDiameter: '160mm (6")',
          collectorDepthMeters: 2.15,
          gravityDischarge: true,
          requiresInspectionBox: true,
          collectorMainMaterial: SewerCollectorMaterial.HORMIGON,
        },
        technicianId: 'tech-2',
        completedStatus: 'COMPLETADA',
      };

      const saved = await useCase.execute(dto);
      const responseDto = new InspectionReportResponseDto(saved);

      expect(saved.serviceType).toBe(InspectionServiceType.ALCANTARILLADO);
      expect(saved.waterDetail).toBeNull();
      expect(saved.sewerDetail?.systemType).toBe(SewerSystemType.SANITARIO);
      expect(saved.sewerDetail?.collectorDepthMeters).toBe(2.15);
      expect(saved.sewerDetail?.collectorMainMaterial).toBe(
        SewerCollectorMaterial.HORMIGON,
      );
      expect(responseDto.connectionDiameter).toBeNull();
      expect(responseDto.sewerDetail?.pipeDiameter).toBe('160mm (6")');
    });

    it('allows NO_FACTIBLE for ALCANTARILLADO without sewerDetail', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-sewer-nf',
        connectionType: 'ALCANTARILLADO',
      });
      repositoryMock.createInspectionReport.mockImplementation(
        (report: InspectionReportModel) =>
          Promise.resolve(
            new InspectionReportModel({
              ...report,
              reportId: 'insp-sewer-nf',
            }),
          ),
      );

      const dto: SubmitInspectionReportDto = {
        workOrderId: 'ot-sewer-nf',
        result: 'NO_FACTIBLE',
        observations: 'No existe colector en la calle',
        technicianId: 'tech-2',
      };

      const saved = await useCase.execute(dto);

      expect(saved.serviceType).toBe(InspectionServiceType.ALCANTARILLADO);
      expect(saved.sewerDetail).toBeNull();
      expect(saved.waterDetail).toBeNull();
    });

    it('rejects non-positive collectorDepthMeters with 400 RpcException', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-sewer-err',
        connectionType: 'ALCANTARILLADO',
      });

      const dto: SubmitInspectionReportDto = {
        workOrderId: 'ot-sewer-err',
        serviceType: InspectionServiceType.ALCANTARILLADO,
        result: 'FACTIBLE',
        sewerDetail: {
          systemType: SewerSystemType.PLUVIAL,
          pipeDiameter: '110mm (4")',
          collectorDepthMeters: 0,
        },
        technicianId: 'tech-2',
      };

      await expect(useCase.execute(dto)).rejects.toMatchObject(
        new RpcException({
          message:
            'El campo collectorDepthMeters (profundidad_colector_m) debe ser un número mayor a 0',
          statusCode: statusCode.BAD_REQUEST,
        }),
      );
    });

    it('rejects waterDetail when serviceType is ALCANTARILLADO', async () => {
      repositoryMock.resolveWorkOrderContext.mockResolvedValue({
        solicitudId: 'sol-sewer-mismatch',
        connectionType: 'ALCANTARILLADO',
      });

      const dto: SubmitInspectionReportDto = {
        workOrderId: 'ot-sewer-mismatch',
        serviceType: InspectionServiceType.ALCANTARILLADO,
        result: 'FACTIBLE',
        waterDetail: {
          connectionDiameter: '1/2"',
        },
        technicianId: 'tech-2',
      };

      await expect(useCase.execute(dto)).rejects.toMatchObject(
        new RpcException({
          message:
            'No se puede enviar waterDetail cuando el tipo de servicio es ALCANTARILLADO',
          statusCode: statusCode.BAD_REQUEST,
        }),
      );
    });
  });

  describe('Signed inspection report & Phase 9 approval gate', () => {
    it('attaches signed inspection report PDF URL cleanly', async () => {
      const uploadUseCase = new UploadSignedInspectionReportUseCase(
        repositoryMock,
      );
      repositoryMock.attachSignedReportDocument.mockResolvedValue({
        solicitudId: 'sol-1',
        signedReportUrl: '/Documents/doc-123/preview',
      });

      const dto: UploadSignedInspectionReportDto = {
        reportId: 'insp-1',
        signedReportUrl: '/Documents/doc-123/preview',
        userId: 'user-1',
      };

      const res = await uploadUseCase.execute(dto);

      expect(res).toEqual({
        reportId: 'insp-1',
        solicitudId: 'sol-1',
        signedReportUrl: '/Documents/doc-123/preview',
      });
      expect(repositoryMock.attachSignedReportDocument).toHaveBeenCalledWith(
        'insp-1',
        '/Documents/doc-123/preview',
      );
    });

    it('blocks ApproveInspectionReportUseCase with 400 when signed PDF is missing', async () => {
      const approveUseCase = new ApproveInspectionReportUseCase(
        repositoryMock,
        notificationMock,
      );
      repositoryMock.getSignedReportUrlByReportId.mockResolvedValue({
        solicitudId: 'sol-1',
        signedReportUrl: null,
      });

      const dto: ApproveInspectionReportDto = {
        reportId: 'insp-1',
        approved: true,
        approverId: 'approver-1',
      };

      await expect(approveUseCase.execute(dto)).rejects.toMatchObject(
        new RpcException({
          message:
            'Debe cargar la solicitud/informe técnico PDF firmado antes de emitir el dictamen.',
          statusCode: statusCode.BAD_REQUEST,
        }),
      );
      expect(repositoryMock.approveInspectionReport).not.toHaveBeenCalled();
    });

    it('approves report once signed PDF URL is present', async () => {
      const notifyInformeAprobado = jest.fn();
      const approveNotificationMock = {
        notifyInformeAprobado,
        notifyInformeRechazado: jest.fn(),
      } as unknown as INotificationPort;
      const approveUseCase = new ApproveInspectionReportUseCase(
        repositoryMock,
        approveNotificationMock,
      );

      repositoryMock.getSignedReportUrlByReportId.mockResolvedValue({
        solicitudId: 'sol-1',
        signedReportUrl: '/Documents/doc-123/preview',
      });
      repositoryMock.approveInspectionReport.mockResolvedValue({
        solicitudId: 'sol-1',
      });
      repositoryMock.getClientIdBySolicitud.mockResolvedValue('client-1');

      const res = await approveUseCase.execute({
        reportId: 'insp-1',
        approved: true,
        approverId: 'approver-1',
      });

      expect(res).toEqual({
        solicitudId: 'sol-1',
        newStatus: 'INFORME_APROBADO',
      });
      expect(repositoryMock.approveInspectionReport).toHaveBeenCalledWith(
        'insp-1',
        true,
        null,
        'approver-1',
      );
      expect(changeRequestStatusMock).toHaveBeenCalledWith(
        'sol-1',
        'INFORME_APROBADO',
        'approver-1',
        'Informe técnico aprobado — factibilidad confirmada',
      );
      expect(notifyInformeAprobado).toHaveBeenCalledWith('client-1', 'sol-1');
    });
  });
});
