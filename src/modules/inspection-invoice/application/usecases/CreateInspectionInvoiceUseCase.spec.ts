import { RpcException } from '@nestjs/microservices';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { InterfaceBillingInvoicePort } from '../../domain/contracts/billing-invoice.port';
import { InterfaceInspectionInvoiceRepository } from '../../domain/contracts/inspection-invoice.interface.repository';
import {
  BillingInvoiceSummary,
  InspectionBillingContext,
} from '../../domain/schemas/models/inspection-billing-context.model';
import { InspectionInvoiceModel } from '../../domain/schemas/models/InspectionInvoiceModel';
import { CreateInspectionInvoiceRequest } from '../dto/request/create-inspection-invoice.request';
import { CreateInspectionInvoiceUseCase } from './CreateInspectionInvoiceUseCase';

describe('CreateInspectionInvoiceUseCase', () => {
  let useCase: CreateInspectionInvoiceUseCase;
  let repository: jest.Mocked<InterfaceInspectionInvoiceRepository>;
  let notification: jest.Mocked<INotificationPort>;
  let billingPort: jest.Mocked<InterfaceBillingInvoicePort>;

  const requestId = '11111111-1111-4111-8111-111111111111';
  const inspectionInvoiceId = '22222222-2222-4222-8222-222222222222';
  const collectorId = '33333333-3333-4333-8333-333333333333';

  const billingContext: InspectionBillingContext = {
    requestId,
    requestNumber: 'SOL-2026-00045',
    clientId: '1002345678',
    connectionId: 'ACOM-1001',
    cadastralKey: '01-02-003-004',
    address: 'Av. Atahualpa y Sucre',
    conceptId: 1,
    conceptCode: 'TASA_INSPECCION',
    conceptName: 'Tasa de inspección técnica de acometida',
  };

  const createdOfficialModel = new InspectionInvoiceModel(
    inspectionInvoiceId,
    requestId,
    '001-001-000000123',
    1,
    25.0,
    'PENDIENTE',
    new Date('2027-01-15T00:00:00.000Z'),
    null,
    null,
    null,
    null,
    collectorId,
    new Date('2026-12-16T00:00:00.000Z'),
    new Date('2026-12-16T00:00:00.000Z'),
  );

  const billingSummary: BillingInvoiceSummary = {
    invoiceId: 9001,
    invoiceUuid: '44444444-4444-4444-8444-444444444444',
    invoiceNumber: '001-001-000000123',
    subTotal: 25.0,
    subtotalVat0: 25.0,
    subtotalVatTaxed: 0,
    totalDiscount: 0,
    vatAmount: 0,
    totalAmount: 25.0,
    invoiceStatus: 'EMITIDA',
    sriStatus: 'PENDIENTE',
    dueDate: '2027-01-15T00:00:00.000Z',
  };

  beforeEach(() => {
    repository = {
      createInspectionInvoice: jest.fn(),
      getInspectionInvoiceById: jest.fn(),
      updateInspectionInvoice: jest.fn(),
      deleteInspectionInvoice: jest.fn(),
      findAllInspectionInvoices: jest.fn(),
      findAllInspectionInvoicesByRequestId: jest.fn(),
      getClientIdBySolicitud: jest.fn(),
      existsInspectionInvoiceForRequest: jest.fn(),
      getInspectionBillingContext: jest.fn(),
      updateInspectionInvoiceNumber: jest.fn(),
      compensateCreatedInspectionInvoice: jest.fn(),
    };

    notification = {
      notifyDocsSubmitted: jest.fn(),
      notifyAnalystNewSolicitud: jest.fn(),
      notifyDocsRechazados: jest.fn(),
      notifyDocsAprobados: jest.fn(),
      notifyInspeccionAsignada: jest.fn(),
      notifyOTInstalacionEmitida: jest.fn(),
      notifyInformeSubido: jest.fn(),
      notifyInformeAprobado: jest.fn(),
      notifyInformeRechazado: jest.fn(),
      notifyFacturaEmitida: jest.fn(),
      notifyPagoConfirmado: jest.fn(),
      notifyContratoGenerado: jest.fn(),
      notifySuministroActivo: jest.fn(),
    };

    billingPort = {
      createInspectionBillingInvoice: jest.fn(),
      attachInspectionInvoiceOrigin: jest.fn(),
    };

    useCase = new CreateInspectionInvoiceUseCase(
      repository,
      notification,
      billingPort,
    );
  });

  it('emits SRI invoice first, inserts directly into factura_inspeccion with the official number, and links FACTURA_INSPECCION origin', async () => {
    repository.existsInspectionInvoiceForRequest.mockResolvedValue(false);
    repository.getInspectionBillingContext.mockResolvedValue(billingContext);
    billingPort.createInspectionBillingInvoice.mockResolvedValue(
      billingSummary,
    );
    repository.createInspectionInvoice.mockResolvedValue(createdOfficialModel);
    billingPort.attachInspectionInvoiceOrigin.mockResolvedValue(undefined);
    repository.getClientIdBySolicitud.mockResolvedValue('user-client-uuid');

    const request = new CreateInspectionInvoiceRequest(
      requestId,
      undefined,
      1,
      25.0,
      new Date('2027-01-15T00:00:00.000Z'),
      undefined,
      undefined,
      undefined,
      collectorId,
    );

    const response = await useCase.execute(request);

    expect(billingPort.createInspectionBillingInvoice).toHaveBeenCalledWith(
      expect.objectContaining({
        clientId: '1002345678',
        invoiceTypeCode: 'INSPECCION_TECNICA',
        emitImmediately: true,
        origins: [
          expect.objectContaining({
            originType: 'SOLICITUD_TRAMITE',
            requestId,
          }),
        ],
      }),
    );

    expect(repository.createInspectionInvoice).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId,
        invoiceNumber: '001-001-000000123',
        amount: 25.0,
      }),
    );

    expect(billingPort.attachInspectionInvoiceOrigin).toHaveBeenCalledWith(
      expect.objectContaining({
        invoiceId: 9001,
        originType: 'FACTURA_INSPECCION',
        inspectionInvoiceId,
        externalReference: '001-001-000000123',
      }),
    );

    expect(notification.notifyFacturaEmitida).toHaveBeenCalledWith(
      'user-client-uuid',
      requestId,
      25.0,
      '001-001-000000123',
    );
    expect(response.invoiceNumber).toBe('001-001-000000123');
    expect(response.billingInvoice).toEqual(billingSummary);
  });

  it('prevents duplicate inspection invoice before consuming an SRI sequential in billing', async () => {
    repository.existsInspectionInvoiceForRequest.mockResolvedValue(true);

    const request = new CreateInspectionInvoiceRequest(
      requestId,
      undefined,
      1,
      25.0,
      new Date('2027-01-15T00:00:00.000Z'),
    );

    await expect(useCase.execute(request)).rejects.toBeInstanceOf(RpcException);

    expect(billingPort.createInspectionBillingInvoice).not.toHaveBeenCalled();
    expect(repository.createInspectionInvoice).not.toHaveBeenCalled();
  });

  it('does not write to factura_inspeccion or trigger state change when billing emission fails', async () => {
    repository.existsInspectionInvoiceForRequest.mockResolvedValue(false);
    repository.getInspectionBillingContext.mockResolvedValue(billingContext);
    billingPort.createInspectionBillingInvoice.mockRejectedValue(
      new RpcException({
        statusCode: 503,
        message: 'Billing service unavailable',
      }),
    );

    const request = new CreateInspectionInvoiceRequest(
      requestId,
      undefined,
      1,
      25.0,
      new Date('2027-01-15T00:00:00.000Z'),
    );

    await expect(useCase.execute(request)).rejects.toBeInstanceOf(RpcException);

    expect(repository.createInspectionInvoice).not.toHaveBeenCalled();
    expect(notification.notifyFacturaEmitida).not.toHaveBeenCalled();
  });

  it('rejects early before writing when solicitud billing context does not exist', async () => {
    repository.existsInspectionInvoiceForRequest.mockResolvedValue(false);
    repository.getInspectionBillingContext.mockResolvedValue(null);

    const request = new CreateInspectionInvoiceRequest(
      requestId,
      undefined,
      1,
      25.0,
      new Date('2027-01-15T00:00:00.000Z'),
    );

    await expect(useCase.execute(request)).rejects.toBeInstanceOf(RpcException);

    expect(billingPort.createInspectionBillingInvoice).not.toHaveBeenCalled();
    expect(repository.createInspectionInvoice).not.toHaveBeenCalled();
  });
});
