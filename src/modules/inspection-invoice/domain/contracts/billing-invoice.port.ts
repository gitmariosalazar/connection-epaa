import { BillingInvoiceSummary } from '../schemas/models/inspection-billing-context.model';

export const BILLING_INVOICE_PORT = Symbol('BILLING_INVOICE_PORT');

export interface BillingInvoiceLineItemCommand {
  readonly billingConceptId?: number;
  readonly mainCode: string;
  readonly auxiliaryCode?: string;
  readonly description: string;
  readonly unitOfMeasure: string;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly discount?: number;
  readonly sriTaxId?: number;
  readonly sriTaxCode?: string;
  readonly metadata?: Record<string, unknown>;
}

/**
 * Matches `public.factura_origen` exclusive-arc constraint (`chk_factura_origen_exclusivo`):
 * each origin row references exactly ONE foreign key according to `originType`.
 */
export type BillingInvoiceOriginCommand =
  | {
      readonly originType: 'SOLICITUD_TRAMITE';
      readonly requestId: string;
      readonly externalReference: string;
      readonly observation: string;
    }
  | {
      readonly originType: 'FACTURA_INSPECCION';
      readonly inspectionInvoiceId: string;
      readonly externalReference: string;
      readonly observation: string;
    };

export interface CreateInspectionBillingInvoiceCommand {
  readonly clientId: string;
  readonly invoiceTypeCode: 'INSPECCION_TECNICA';
  readonly connectionId?: string;
  readonly cadastralKey?: string;
  readonly description: string;
  readonly dueDays: number;
  readonly emitImmediately: boolean;
  readonly issuedBy?: string;
  readonly recipientAddress?: string;
  readonly additionalData: Record<string, unknown>;
  readonly lineItems: readonly BillingInvoiceLineItemCommand[];
  readonly origins: readonly BillingInvoiceOriginCommand[];
}

export interface AttachInspectionOriginCommand {
  readonly invoiceId: number;
  readonly originType: 'FACTURA_INSPECCION';
  readonly inspectionInvoiceId: string;
  readonly externalReference: string;
  readonly observation: string;
}

export interface InterfaceBillingInvoicePort {
  createInspectionBillingInvoice(
    command: CreateInspectionBillingInvoiceCommand,
  ): Promise<BillingInvoiceSummary>;

  attachInspectionInvoiceOrigin(
    command: AttachInspectionOriginCommand,
  ): Promise<void>;
}
