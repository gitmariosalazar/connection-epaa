import { INotificationPort } from '../../shared/notifications/notification.port';
import { SubmitSolicitudWithDocumentsRequestDto } from './application/dto/request/submit-with-documents.request';
import { SubmitWithDocumentsUseCase } from './application/usecases/commands/SubmitWithDocumentsUseCase';
import { InterfaceConnectionRequestRepository } from './domain/contracts/new-connection-request.interface.repository';
import { SolicitudIntakeChannelPolicy } from './domain/policies/solicitud-intake-channel.policy';

describe('Requests Hybrid Intake & Notification Routing', () => {
  describe('SolicitudIntakeChannelPolicy', () => {
    it('resolves PRESENCIAL when actor is an internal employee', () => {
      expect(SolicitudIntakeChannelPolicy.resolve(undefined, true)).toBe(
        'PRESENCIAL',
      );
      expect(SolicitudIntakeChannelPolicy.resolve('PORTAL_WEB', true)).toBe(
        'PRESENCIAL',
      );
    });

    it('resolves PORTAL_WEB when actor is external citizen', () => {
      expect(SolicitudIntakeChannelPolicy.resolve(undefined, false)).toBe(
        'PORTAL_WEB',
      );
    });

    it('builds channel-specific audit comment and enriches additionalInfo', () => {
      expect(
        SolicitudIntakeChannelPolicy.buildInitialSubmissionComment('PRESENCIAL'),
      ).toContain('ventanilla');
      expect(
        SolicitudIntakeChannelPolicy.enrichAdditionalInfo(
          { nombres: 'Juan' },
          'PRESENCIAL',
        ),
      ).toEqual({
        nombres: 'Juan',
        canal_ingreso: 'PRESENCIAL',
      });
    });
  });

  describe('SubmitWithDocumentsUseCase', () => {
    it('does NOT notify the employee when walk-in citizen has no portal account', async () => {
      const submitWithDocumentsMock = jest.fn().mockResolvedValue({
        solicitudId: 'sol-walkin-1',
        numeroSolicitud: 'SOL-EPAA-2026-0000101',
        estado: 'DOCS_SUBMITTED',
        documentosInsertados: 3,
        analistaId: 'analyst-uuid',
        clienteUsuarioId: null,
        intakeChannel: 'PRESENCIAL',
      });

      const repositoryMock = {
        submitWithDocuments: submitWithDocumentsMock,
      } as unknown as InterfaceConnectionRequestRepository;

      const notifyAnalystNewSolicitudMock = jest.fn();
      const notifyDocsSubmittedMock = jest.fn();
      const notificationsMock = {
        notifyAnalystNewSolicitud: notifyAnalystNewSolicitudMock,
        notifyDocsSubmitted: notifyDocsSubmittedMock,
      } as unknown as INotificationPort;

      const useCase = new SubmitWithDocumentsUseCase(
        repositoryMock,
        notificationsMock,
      );

      await useCase.execute(
        new SubmitSolicitudWithDocumentsRequestDto(
          '1002003004',
          'employee-uuid-ventanilla',
          'NATURAL',
          'AGUA_POTABLE',
          'RESIDENCIAL',
          'Av. Principal 123',
          null,
          null,
          null,
          { nombres: 'Carlos' },
          [],
          1,
          null,
          'PRESENCIAL',
        ),
      );

      expect(notifyAnalystNewSolicitudMock).toHaveBeenCalledTimes(1);
      expect(notifyDocsSubmittedMock).not.toHaveBeenCalled();
    });

    it('notifies the citizen portal account (not the employee) when walk-in citizen already has an account', async () => {
      const submitWithDocumentsMock = jest.fn().mockResolvedValue({
        solicitudId: 'sol-walkin-2',
        numeroSolicitud: 'SOL-EPAA-2026-0000102',
        estado: 'DOCS_SUBMITTED',
        documentosInsertados: 2,
        analistaId: 'analyst-uuid',
        clienteUsuarioId: 'citizen-portal-uuid',
        intakeChannel: 'PRESENCIAL',
      });

      const repositoryMock = {
        submitWithDocuments: submitWithDocumentsMock,
      } as unknown as InterfaceConnectionRequestRepository;

      const notifyAnalystNewSolicitudMock = jest.fn();
      const notifyDocsSubmittedMock = jest.fn();
      const notificationsMock = {
        notifyAnalystNewSolicitud: notifyAnalystNewSolicitudMock,
        notifyDocsSubmitted: notifyDocsSubmittedMock,
      } as unknown as INotificationPort;

      const useCase = new SubmitWithDocumentsUseCase(
        repositoryMock,
        notificationsMock,
      );

      await useCase.execute(
        new SubmitSolicitudWithDocumentsRequestDto(
          '1002003004',
          'employee-uuid-ventanilla',
          'NATURAL',
          'AGUA_POTABLE',
          'RESIDENCIAL',
          'Av. Principal 123',
          null,
          null,
          null,
          { nombres: 'Carlos' },
          [],
          1,
          null,
          'PRESENCIAL',
        ),
      );

      expect(notifyDocsSubmittedMock).toHaveBeenCalledWith(
        'citizen-portal-uuid',
        'sol-walkin-2',
        2,
        expect.objectContaining({ numeroSolicitud: 'SOL-EPAA-2026-0000102' }),
      );
    });
  });
});
