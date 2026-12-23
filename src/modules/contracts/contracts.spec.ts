import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../settings/environments/status-code';
import { INotificationPort } from '../../shared/notifications/notification.port';
import { AttachGeneratedContractDocumentsUseCase } from './application/usecases/attach-generated-contract-documents.usecase';
import { GenerateContractUseCase } from './application/usecases/generate-contract.usecase';
import { RejectContractSignatureUseCase } from './application/usecases/reject-contract-signature.usecase';
import { SignContractUseCase } from './application/usecases/sign-contract.usecase';
import { InterfaceContractsRepository } from './domain/contracts/contracts.interface.repository';
import { ContractSignatureStatus } from './domain/enums/contract.enums';
import { ContractNumberPolicy } from './domain/policies/contract-number.policy';
import { ContractModel } from './domain/schemas/models/ContractModel';

describe('Contracts Module (Auto-numbering, Dual Documents & Client/EPAA Signing)', () => {
  let repositoryMock: jest.Mocked<InterfaceContractsRepository>;
  let notifyContratoGeneradoMock: jest.Mock;
  let notifyDocsRechazadosMock: jest.Mock;
  let notificationMock: INotificationPort;

  beforeEach(() => {
    notifyContratoGeneradoMock = jest.fn();
    notifyDocsRechazadosMock = jest.fn();

    repositoryMock = {
      generateNextContractNumber: jest.fn(),
      generateContract: jest.fn(),
      attachGeneratedContractDocuments: jest.fn(),
      getContractById: jest.fn(),
      getContractBySolicitudId: jest.fn(),
      signContract: jest.fn(),
      rejectContractSignature: jest.fn(),
      recordContractObservationHistory: jest.fn(),
      changeRequestStatus: jest.fn(),
      getClientIdBySolicitud: jest.fn(),
    };

    notificationMock = {
      notifyContratoGenerado: notifyContratoGeneradoMock,
      notifyDocsRechazados: notifyDocsRechazadosMock,
    } as unknown as INotificationPort;
  });

  describe('ContractNumberPolicy', () => {
    it('formats sequential numbers as CTR-EPAA-YYYY-NNNNNN', () => {
      const formatted = ContractNumberPolicy.format(
        42,
        new Date('2026-12-23T00:00:00Z'),
      );
      expect(formatted).toBe('CTR-EPAA-2026-000042');
    });
  });

  describe('GenerateContractUseCase', () => {
    it('automatically generates sequential contractNumber when omitted and notifies client', async () => {
      const useCase = new GenerateContractUseCase(
        repositoryMock,
        notificationMock,
      );

      repositoryMock.generateNextContractNumber.mockResolvedValue(
        'CTR-EPAA-2026-000007',
      );
      repositoryMock.generateContract.mockImplementation((model) =>
        Promise.resolve(
          new ContractModel({
            ...model,
            contractId: 'ctr-uuid-1',
          }),
        ),
      );
      repositoryMock.getClientIdBySolicitud.mockResolvedValue('client-1');

      const saved = await useCase.execute({
        solicitudId: 'sol-1',
        materialCost: 80,
        laborCost: 40,
        connectionFee: 30,
        tariffId: 1,
        generatorId: 'user-1',
      });

      expect(repositoryMock.generateNextContractNumber).toHaveBeenCalledTimes(1);
      expect(saved.contractNumber).toBe('CTR-EPAA-2026-000007');
      expect(saved.signatureStatus).toBe(ContractSignatureStatus.PENDIENTE);
      expect(saved.totalValue).toBe(150);
      expect(repositoryMock.changeRequestStatus).toHaveBeenCalledWith(
        'sol-1',
        'CONTRATO_GENERADO',
        'user-1',
        'Contrato N° CTR-EPAA-2026-000007 generado y listo para firmas (Agua Potable y Canalización)',
      );
      expect(notifyContratoGeneradoMock).toHaveBeenCalledWith(
        'client-1',
        'sol-1',
        'CTR-EPAA-2026-000007',
      );
    });
  });

  describe('AttachGeneratedContractDocumentsUseCase', () => {
    it('attaches both water and sewer generated PDF URLs', async () => {
      const useCase = new AttachGeneratedContractDocumentsUseCase(
        repositoryMock,
      );

      repositoryMock.attachGeneratedContractDocuments.mockResolvedValue(
        new ContractModel({
          contractId: 'ctr-uuid-1',
          solicitudId: 'sol-1',
          contractNumber: 'CTR-EPAA-2026-000007',
          tariffId: 1,
          materialCost: 80,
          laborCost: 40,
          connectionFee: 30,
          signatureStatus: ContractSignatureStatus.PENDIENTE,
          signedContractUrl: null,
          waterGeneratedContractUrl: '/Documents/water-gen/preview',
          sewerGeneratedContractUrl: '/Documents/sewer-gen/preview',
          generatorId: 'user-1',
        }),
      );

      const updated = await useCase.execute({
        contractId: 'ctr-uuid-1',
        waterGeneratedContractUrl: '/Documents/water-gen/preview',
        sewerGeneratedContractUrl: '/Documents/sewer-gen/preview',
      });

      expect(updated.waterGeneratedContractUrl).toBe(
        '/Documents/water-gen/preview',
      );
      expect(updated.sewerGeneratedContractUrl).toBe(
        '/Documents/sewer-gen/preview',
      );
    });
  });

  describe('SignContractUseCase', () => {
    it('records client signature (FIRMADO_USUARIO, including legacy alias FIRMADO_CLIENTE) with 2 documents without prematurely closing solicitud', async () => {
      const useCase = new SignContractUseCase(repositoryMock);

      repositoryMock.getContractById.mockResolvedValue(
        new ContractModel({
          contractId: 'ctr-uuid-1',
          solicitudId: 'sol-1',
          contractNumber: 'CTR-EPAA-2026-000007',
          tariffId: 1,
          materialCost: 80,
          laborCost: 40,
          connectionFee: 30,
          signatureStatus: ContractSignatureStatus.PENDIENTE,
          signedContractUrl: null,
          generatorId: 'user-1',
        }),
      );
      repositoryMock.signContract.mockResolvedValue({
        solicitudId: 'sol-1',
        signatureStatus: ContractSignatureStatus.FIRMADO_USUARIO,
      });

      const res = await useCase.execute({
        contractId: 'ctr-uuid-1',
        signatureStatus: 'FIRMADO_CLIENTE',
        waterSignedContractUrl: '/Documents/water-signed/preview',
        sewerSignedContractUrl: '/Documents/sewer-signed/preview',
        userId: 'client-user-1',
      });

      expect(res.newStatus).toBe(ContractSignatureStatus.FIRMADO_USUARIO);
      expect(repositoryMock.signContract).toHaveBeenCalledWith({
        contractId: 'ctr-uuid-1',
        signatureStatus: ContractSignatureStatus.FIRMADO_USUARIO,
        signedContractUrl: '/Documents/water-signed/preview',
        waterSignedContractUrl: '/Documents/water-signed/preview',
        sewerSignedContractUrl: '/Documents/sewer-signed/preview',
        stampClientSignedAt: true,
        stampEpaaSignedAt: false,
      });
      expect(repositoryMock.changeRequestStatus).not.toHaveBeenCalled();
    });

    it('auto-promotes to COMPLETO and transitions solicitud to CONTRATO_FIRMADO when EPAA countersigns after client', async () => {
      const useCase = new SignContractUseCase(repositoryMock);

      repositoryMock.getContractById.mockResolvedValue(
        new ContractModel({
          contractId: 'ctr-uuid-1',
          solicitudId: 'sol-1',
          contractNumber: 'CTR-EPAA-2026-000007',
          tariffId: 1,
          materialCost: 80,
          laborCost: 40,
          connectionFee: 30,
          signatureStatus: ContractSignatureStatus.FIRMADO_USUARIO,
          signedContractUrl: '/Documents/water-client/preview',
          waterSignedContractUrl: '/Documents/water-client/preview',
          sewerSignedContractUrl: '/Documents/sewer-client/preview',
          generatorId: 'user-1',
        }),
      );
      repositoryMock.signContract.mockResolvedValue({
        solicitudId: 'sol-1',
        signatureStatus: ContractSignatureStatus.COMPLETO,
      });

      const res = await useCase.execute({
        contractId: 'ctr-uuid-1',
        signatureStatus: 'FIRMADO_EPAA',
        waterSignedContractUrl: '/Documents/water-final/preview',
        sewerSignedContractUrl: '/Documents/sewer-final/preview',
        userId: 'epaa-manager-1',
      });

      expect(res.newStatus).toBe(ContractSignatureStatus.COMPLETO);
      expect(repositoryMock.changeRequestStatus).toHaveBeenCalledWith(
        'sol-1',
        'CONTRATO_FIRMADO',
        'epaa-manager-1',
        'Contratos de servicio legalmente suscritos por ambas partes',
      );
    });

    it('rejects signing when no signed document URL is provided', async () => {
      const useCase = new SignContractUseCase(repositoryMock);

      repositoryMock.getContractById.mockResolvedValue(
        new ContractModel({
          contractId: 'ctr-uuid-1',
          solicitudId: 'sol-1',
          contractNumber: 'CTR-EPAA-2026-000007',
          tariffId: 1,
          materialCost: 80,
          laborCost: 40,
          connectionFee: 30,
          signatureStatus: ContractSignatureStatus.PENDIENTE,
          signedContractUrl: null,
          generatorId: 'user-1',
        }),
      );

      await expect(
        useCase.execute({
          contractId: 'ctr-uuid-1',
          signatureStatus: 'COMPLETO',
          userId: 'user-1',
        }),
      ).rejects.toMatchObject(
        new RpcException({
          message:
            'Debe adjuntar al menos un documento de contrato firmado (Agua Potable y/o Canalización).',
          statusCode: statusCode.BAD_REQUEST,
        }),
      );
    });
  });

  describe('RejectContractSignatureUseCase', () => {
    it('returns contract signature to PENDIENTE, logs history, and notifies client', async () => {
      const useCase = new RejectContractSignatureUseCase(
        repositoryMock,
        notificationMock,
      );

      repositoryMock.getContractById.mockResolvedValue(
        new ContractModel({
          contractId: 'ctr-uuid-1',
          solicitudId: 'sol-1',
          contractNumber: 'CTR-EPAA-2026-000007',
          tariffId: 1,
          materialCost: 80,
          laborCost: 40,
          connectionFee: 30,
          signatureStatus: ContractSignatureStatus.FIRMADO_USUARIO,
          signedContractUrl: '/Documents/water-client/preview',
          generatorId: 'user-1',
        }),
      );
      repositoryMock.rejectContractSignature.mockResolvedValue({
        solicitudId: 'sol-1',
        contractNumber: 'CTR-EPAA-2026-000007',
        signatureStatus: ContractSignatureStatus.PENDIENTE,
      });
      repositoryMock.getClientIdBySolicitud.mockResolvedValue('client-user-1');

      const result = await useCase.execute({
        contractId: 'ctr-uuid-1',
        reason: 'La firma en la página 3 está cortada e ilegible',
        reviewerId: 'analyst-1',
      });

      expect(result).toEqual({
        contractId: 'ctr-uuid-1',
        solicitudId: 'sol-1',
        signatureStatus: ContractSignatureStatus.PENDIENTE,
        observation: 'La firma en la página 3 está cortada e ilegible',
      });
      expect(repositoryMock.recordContractObservationHistory).toHaveBeenCalledWith(
        'sol-1',
        'analyst-1',
        'Firma de contrato N° CTR-EPAA-2026-000007 observada por EPAA-AA: La firma en la página 3 está cortada e ilegible',
      );
      expect(notifyDocsRechazadosMock).toHaveBeenCalledWith(
        'client-user-1',
        'sol-1',
        'Observación en firma del contrato N° CTR-EPAA-2026-000007: La firma en la página 3 está cortada e ilegible',
      );
    });

    it('rejects observation when contract is already COMPLETO', async () => {
      const useCase = new RejectContractSignatureUseCase(
        repositoryMock,
        notificationMock,
      );

      repositoryMock.getContractById.mockResolvedValue(
        new ContractModel({
          contractId: 'ctr-uuid-1',
          solicitudId: 'sol-1',
          contractNumber: 'CTR-EPAA-2026-000007',
          tariffId: 1,
          materialCost: 80,
          laborCost: 40,
          connectionFee: 30,
          signatureStatus: ContractSignatureStatus.COMPLETO,
          signedContractUrl: '/Documents/water-final/preview',
          generatorId: 'user-1',
        }),
      );

      await expect(
        useCase.execute({
          contractId: 'ctr-uuid-1',
          reason: 'Intento inválido sobre contrato cerrado',
          reviewerId: 'analyst-1',
        }),
      ).rejects.toMatchObject(
        new RpcException({
          message:
            'No se puede observar un contrato que ya fue formalizado por ambas partes (COMPLETO).',
          statusCode: statusCode.BAD_REQUEST,
        }),
      );
    });
  });
});
