export interface InspectionBillingContext {
  readonly requestId: string;
  readonly requestNumber: string;
  readonly clientId: string;
  readonly connectionId: string | null;
  readonly cadastralKey: string | null;
  readonly address: string | null;
  readonly conceptId: number;
  readonly conceptCode: string | null;
  readonly conceptName: string | null;
}

export interface BillingInvoiceSummary {
  readonly invoiceId: number;
  readonly invoiceUuid: string;
  readonly invoiceNumber: string;
  readonly subTotal: number;
  readonly subtotalVat0: number;
  readonly subtotalVatTaxed: number;
  readonly totalDiscount: number;
  readonly vatAmount: number;
  readonly totalAmount: number;
  readonly invoiceStatus: string;
  readonly sriStatus: string;
  readonly dueDate: string | null;
}
