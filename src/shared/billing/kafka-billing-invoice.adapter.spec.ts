import { ClientKafka } from '@nestjs/microservices';
import { of, throwError } from 'rxjs';
import { CreateInspectionBillingInvoiceCommand } from '../../modules/inspection-invoice/domain/contracts/billing-invoice.port';
import { KafkaBillingInvoiceAdapter } from './kafka-billing-invoice.adapter';
import { BillingTopicProvisioner } from './kafka-billing-topic-provisioner.service';

describe('KafkaBillingInvoiceAdapter', () => {
  const sampleCommand: CreateInspectionBillingInvoiceCommand = {
    clientId: '1002345678',
    invoiceTypeCode: 'INSPECCION_TECNICA',
    description: 'Tasa de inspección técnica',
    dueDays: 30,
    emitImmediately: true,
    additionalData: { requestId: '11111111-1111-4111-8111-111111111111' },
    lineItems: [
      {
        mainCode: 'TASA_INSPECCION',
        description: 'Tasa de inspección técnica',
        unitOfMeasure: 'SERVICIO',
        quantity: 1,
        unitPrice: 15,
        sriTaxCode: 'IVA_0',
      },
    ],
    origins: [
      {
        originType: 'SOLICITUD_TRAMITE',
        requestId: '11111111-1111-4111-8111-111111111111',
        externalReference: 'SOL-2026-0001',
        observation: 'Inspección técnica',
      },
    ],
  };

  it('sends billing.invoices.create on billing_topic and maps response to BillingInvoiceSummary', async () => {
    const subscribeToResponseOf = jest.fn();
    const connect = jest.fn().mockResolvedValue(undefined);
    const close = jest.fn().mockResolvedValue(undefined);
    const send = jest.fn().mockReturnValue(
      of({
        invoiceId: 42,
        invoiceUuid: '55555555-5555-4555-8555-555555555555',
        invoiceNumber: '001-001-000000042',
        subTotal: 15,
        subtotalVat0: 15,
        subtotalVatTaxed: 0,
        totalDiscount: 0,
        vatAmount: 0,
        totalAmount: 15,
        invoiceStatus: 'EMITIDA',
        sriStatus: 'PENDIENTE',
        dueDate: '2027-01-15T00:00:00.000Z',
      }),
    );

    const fakeClient = {
      subscribeToResponseOf,
      connect,
      close,
      send,
    } as unknown as ClientKafka;

    const provisioner: BillingTopicProvisioner = {
      ensureTopics: jest.fn().mockResolvedValue(undefined),
    };

    const adapter = new KafkaBillingInvoiceAdapter(fakeClient, provisioner);
    const summary = await adapter.createInspectionBillingInvoice(sampleCommand);

    expect(summary).toEqual({
      invoiceId: 42,
      invoiceUuid: '55555555-5555-4555-8555-555555555555',
      invoiceNumber: '001-001-000000042',
      subTotal: 15,
      subtotalVat0: 15,
      subtotalVatTaxed: 0,
      totalDiscount: 0,
      vatAmount: 0,
      totalAmount: 15,
      invoiceStatus: 'EMITIDA',
      sriStatus: 'PENDIENTE',
      dueDate: '2027-01-15T00:00:00.000Z',
    });
    expect(send).toHaveBeenCalledWith('billing_topic', {
      pattern: 'billing.invoices.create',
      data: sampleCommand,
    });
  });

  it('recovers and retries once when Kafka responds with UNKNOWN_TOPIC_OR_PARTITION', async () => {
    const subscribeToResponseOf = jest.fn();
    const connect = jest.fn().mockResolvedValue(undefined);
    const close = jest.fn().mockResolvedValue(undefined);
    const send = jest
      .fn()
      .mockReturnValueOnce(
        throwError(() => ({
          type: 'UNKNOWN_TOPIC_OR_PARTITION',
          code: 3,
          message: 'This server does not host this topic-partition',
        })),
      )
      .mockReturnValueOnce(
        of({
          invoiceId: 43,
          invoiceUuid: '66666666-6666-4666-8666-666666666666',
          invoiceNumber: '001-001-000000043',
          totalAmount: 15,
          invoiceStatus: 'EMITIDA',
          sriStatus: 'PENDIENTE',
        }),
      );

    const fakeClient = {
      subscribeToResponseOf,
      connect,
      close,
      send,
    } as unknown as ClientKafka;

    const ensureTopics = jest.fn().mockResolvedValue(undefined);
    const adapter = new KafkaBillingInvoiceAdapter(fakeClient, {
      ensureTopics,
    });

    const summary = await adapter.createInspectionBillingInvoice(sampleCommand);

    expect(summary.invoiceId).toBe(43);
    expect(close).toHaveBeenCalledTimes(1);
    expect(ensureTopics).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
