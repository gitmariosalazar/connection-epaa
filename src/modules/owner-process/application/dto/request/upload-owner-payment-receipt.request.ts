export interface UploadOwnerPaymentReceiptDto {
  requestId: string;
  userId: string;
  /** Cédula/RUC del ciudadano si el origen es el portal de clientes (`user_type === 'customer'`). */
  requesterClientId?: string;
  /** UUID del documento COMPROBANTE_PAGO previamente cargado en documents.documento. */
  documentId: string;
  /** Número de depósito, transferencia o recibo (opcional). */
  paymentReference?: string;
  /** Observación o detalle adicional del comprobante (opcional). */
  observation?: string;
}
