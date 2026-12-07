import { OwnerDocumentResponseDto } from './owner-change-request.response';

export interface UploadOwnerPaymentReceiptResponseDto {
  success: boolean;
  requestId: string;
  requestNumber: string;
  status: string;
  paymentReference: string | null;
  replacedPreviousReceipt: boolean;
  receiptDocument: OwnerDocumentResponseDto;
  documents: OwnerDocumentResponseDto[];
}

export interface ValidateOwnerPaymentReceiptResponseDto {
  success: boolean;
  requestId: string;
  requestNumber: string;
  previousStatus: string;
  newStatus: string;
  paymentConfirmed: boolean;
  decision: 'APROBADO' | 'RECHAZADO';
  paymentReference: string | null;
  rejectionReason: string | null;
  receiptDocument: OwnerDocumentResponseDto;
  documents: OwnerDocumentResponseDto[];
}
