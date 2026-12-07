import { OwnerDocumentValidationDecisionEnum } from '../../../domain/enums/owner-process.enums';

export interface ValidateOwnerPaymentReceiptDto {
  requestId: string;
  validatorId: string;
  decision: OwnerDocumentValidationDecisionEnum | 'APROBADO' | 'RECHAZADO';
  /** UUID opcional del documento COMPROBANTE_PAGO; si se omite se toma el comprobante vigente. */
  documentId?: string;
  /** Motivo obligatorio al rechazar o comentario de auditoría al aprobar. */
  observation?: string;
  /** Número de referencia/comprobante verificado en recaudación (opcional). */
  paymentReference?: string;
}
