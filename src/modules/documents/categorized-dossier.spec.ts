import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../settings/environments/status-code';
import { GetCategorizedDocumentDossierUseCase } from './application/usecases/GetCategorizedDocumentDossierUseCase';
import type { ISolicitudDossierReadRepository } from './domain/contracts/dossier-read.interface.repository';
import type { SolicitudDossierRawSnapshot } from './domain/models/categorized-dossier.model';

describe('Categorized Document Dossier (Clean Architecture & SOLID)', () => {
  let repositoryMock: jest.Mocked<ISolicitudDossierReadRepository>;
  let useCase: GetCategorizedDocumentDossierUseCase;

  beforeEach(() => {
    repositoryMock = {
      getSolicitudDossierSnapshot: jest.fn(),
    };
    useCase = new GetCategorizedDocumentDossierUseCase(repositoryMock);
  });

  it('categorizes all 5 lifecycle groups with normalized statuses and summary metrics', async () => {
    const snapshot: SolicitudDossierRawSnapshot = {
      header: {
        solicitudId: 'sol-uuid-1',
        numeroSolicitud: 'SOL-EPAA-2026-0000042',
        estadoSolicitud: 'CONTRATO_GENERADO',
        tipoAcometida: 'AMBAS',
        clienteId: '1002003004',
      },
      attachedDocuments: [
        {
          documentId: 'doc-1',
          documentTypeId: 1,
          catalogTypeName: 'Cédula de Identidad',
          originalName: 'cedula.pdf',
          fileUrl: '/uploads/connection-documents/cedula.pdf',
          mimeType: 'application/pdf',
          sizeInBytes: 120000,
          validationStatus: 'VALIDO',
          additionalDescription: 'Cédula del Titular',
          observation: null,
          validationDate: '2026-12-20T10:00:00Z',
          createdAt: '2026-12-19T10:00:00Z',
          updatedAt: '2026-12-20T10:00:00Z',
        },
        {
          documentId: 'doc-2',
          documentTypeId: 16,
          catalogTypeName: 'Solicitud Oficial EPAA-SERV',
          originalName: 'epaa-serv.pdf',
          fileUrl: '/uploads/connection-documents/epaa-serv.pdf',
          mimeType: 'application/pdf',
          sizeInBytes: 240000,
          validationStatus: 'RECHAZADO',
          additionalDescription: 'Croquis del Predio',
          observation: 'Falta referencia de calle secundaria',
          validationDate: '2026-12-20T10:05:00Z',
          createdAt: '2026-12-19T10:00:00Z',
          updatedAt: '2026-12-20T10:05:00Z',
        },
      ],
      invoice: {
        invoiceId: 'inv-1',
        invoiceNumber: 'FAC-2026-001',
        amount: 25.0,
        status: 'PAGADO',
        paymentMethod: 'TRANSFERENCIA',
        paymentReference: 'TRF-9988',
        proofOfPaymentUrl: '/Documents/receipt-1/preview',
        paymentDate: '2026-12-21T12:00:00Z',
        createdAt: '2026-12-20T12:00:00Z',
        updatedAt: '2026-12-21T12:00:00Z',
      },
      inspectionReport: {
        reportId: 'rep-1',
        serviceType: 'AGUA_POTABLE',
        result: 'FACTIBLE',
        signedReportUrl: '/Documents/report-signed/preview',
        approved: true,
        rejectionReason: null,
        approvalDate: '2026-12-22T09:00:00Z',
        createdAt: '2026-12-21T15:00:00Z',
        updatedAt: '2026-12-22T09:00:00Z',
      },
      contract: {
        contractId: 'ctr-1',
        contractNumber: 'CTR-EPAA-2026-000008',
        signatureStatus: 'FIRMADO_USUARIO',
        signedContractUrl: '/Documents/water-signed/preview',
        waterGeneratedContractUrl: '/Documents/water-gen/preview',
        sewerGeneratedContractUrl: '/Documents/sewer-gen/preview',
        waterSignedContractUrl: '/Documents/water-signed/preview',
        sewerSignedContractUrl: '/Documents/sewer-signed/preview',
        signatureObservation: null,
        clientSignedAt: '2026-12-23T15:23:17Z',
        epaaSignedAt: null,
        createdAt: '2026-12-23T15:01:33Z',
        updatedAt: '2026-12-23T15:23:17Z',
      },
      installationReport: null,
    };

    repositoryMock.getSolicitudDossierSnapshot.mockResolvedValue(snapshot);

    const dossier = await useCase.execute('SOL-EPAA-2026-0000042');

    expect(dossier.solicitudId).toBe('sol-uuid-1');
    expect(dossier.categories).toHaveLength(5);

    const reqCat = dossier.categories[0];
    expect(reqCat.code).toBe('REQUISITOS_INICIALES');
    expect(reqCat.documents).toHaveLength(2);
    expect(reqCat.documents[0].status).toBe('APROBADO');
    expect(reqCat.documents[1].status).toBe('RECHAZADO');
    expect(reqCat.documents[1].observation).toBe(
      'Falta referencia de calle secundaria',
    );

    const paymentCat = dossier.categories[1];
    expect(paymentCat.documents[0].status).toBe('APROBADO');

    const inspectionCat = dossier.categories[2];
    expect(inspectionCat.documents[0].status).toBe('APROBADO');

    const contractCat = dossier.categories[3];
    expect(contractCat.documents).toHaveLength(4);
    expect(contractCat.documents[0].status).toBe('GENERADO');
    expect(contractCat.documents[2].status).toBe('FIRMADO_PARCIAL');
    expect(contractCat.documents[3].status).toBe('FIRMADO_PARCIAL');

    expect(dossier.summary.total).toBe(8);
    expect(dossier.summary.available).toBe(8);
    expect(dossier.summary.approved).toBe(5);
    expect(dossier.summary.inReview).toBe(2);
    expect(dossier.summary.rejected).toBe(1);
  });

  it('marks signed contract documents as OBSERVADO when signatureObservation is set', async () => {
    repositoryMock.getSolicitudDossierSnapshot.mockResolvedValue({
      header: {
        solicitudId: 'sol-uuid-2',
        numeroSolicitud: 'SOL-EPAA-2026-0000043',
        estadoSolicitud: 'CONTRATO_GENERADO',
        tipoAcometida: 'AGUA_POTABLE',
        clienteId: '1002003005',
      },
      attachedDocuments: [],
      invoice: null,
      inspectionReport: {
        reportId: 'rep-2',
        serviceType: 'AGUA_POTABLE',
        result: 'FACTIBLE',
        signedReportUrl: null,
        approved: null,
        rejectionReason: null,
        approvalDate: null,
        createdAt: '2026-12-22T09:00:00Z',
        updatedAt: '2026-12-22T09:00:00Z',
      },
      contract: {
        contractId: 'ctr-2',
        contractNumber: 'CTR-EPAA-2026-000009',
        signatureStatus: 'PENDIENTE',
        signedContractUrl: null,
        waterGeneratedContractUrl: '/Documents/water-gen/preview',
        sewerGeneratedContractUrl: null,
        waterSignedContractUrl: null,
        sewerSignedContractUrl: null,
        signatureObservation: 'Firma ilegible en la última página',
        clientSignedAt: null,
        epaaSignedAt: null,
        createdAt: '2026-12-23T15:01:33Z',
        updatedAt: '2026-12-23T15:23:17Z',
      },
      installationReport: null,
    });

    const dossier = await useCase.execute('sol-uuid-2');

    expect(dossier.categories[2].documents[0].status).toBe('FALTANTE');
    const waterSignedItem = dossier.categories[3].documents.find(
      (d) => d.documentCode === 'EPAA-AA-FCO-07-FIRMADO',
    );
    expect(waterSignedItem?.status).toBe('OBSERVADO');
    expect(waterSignedItem?.observation).toBe(
      'Firma ilegible en la última página',
    );
  });

  it('throws NOT_FOUND when solicitud does not exist', async () => {
    repositoryMock.getSolicitudDossierSnapshot.mockResolvedValue(null);

    await expect(useCase.execute('SOL-NO-EXISTE')).rejects.toMatchObject(
      new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: 'No se encontró la solicitud "SOL-NO-EXISTE".',
      }),
    );
  });
});
