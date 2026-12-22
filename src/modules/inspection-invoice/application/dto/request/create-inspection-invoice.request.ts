import { UUID } from 'crypto';

export interface CreateInspectionInvoiceLineItemRequest {
  readonly billingConceptId?: number;
  readonly mainCode: string;
  readonly auxiliaryCode?: string;
  readonly description: string;
  readonly unitOfMeasure?: string;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly discount?: number;
  readonly sriTaxId?: number;
  readonly sriTaxCode?: string;
}

export class CreateInspectionInvoiceRequest {
  constructor(
    public readonly requestId: string,
    public readonly invoiceNumber: string | undefined,
    public readonly conceptId: number,
    public readonly amount: number,
    public readonly expirationDate: Date,
    public readonly paymentMethod?: string,
    public readonly paymentReference?: string,
    public readonly proofOfPayment?: string,
    public readonly collectorId?: UUID,
    public readonly description?: string,
    public readonly sriTaxCode?: string,
    public readonly lineItems?: readonly CreateInspectionInvoiceLineItemRequest[],
  ) {}
}
