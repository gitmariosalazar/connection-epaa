import {
  SuspensionChannelEnum,
  SuspensionDocumentValidationDecisionEnum,
  SuspensionPersonTypeEnum,
  SuspensionTypeEnum,
} from '../../../domain/enums/suspension-process.enums';

export interface SubmitSuspensionRequestDto {
  connectionId: string;
  userId: string;
  /** Cédula/RUC del ciudadano si el origen es portal de clientes (`user_type === 'customer'`). */
  requesterClientId?: string;
  suspensionType: SuspensionTypeEnum | 'TEMPORAL' | 'DEFINITIVA';
  reason: string;
  personType?: SuspensionPersonTypeEnum;
  address?: string;
  cadastralKey?: string;
  channelCode?: SuspensionChannelEnum;
  observation?: string;
  additionalData?: Record<string, unknown>;
  documentIds?: string[];
  uploadedDocumentCodes?: string[];
}

export interface ValidateSuspensionDocumentDecisionDto {
  documentId: string;
  validationStatus: SuspensionDocumentValidationDecisionEnum | 'APROBADO' | 'RECHAZADO';
  observation?: string;
}

export interface ValidateSuspensionDocumentsDto {
  requestId: string;
  validatorId: string;
  decisions: ValidateSuspensionDocumentDecisionDto[];
  generalComment?: string;
}

export interface ResubmitSuspensionDocumentItemDto {
  replacedDocumentId?: string | null;
  newDocumentId: string;
}

export interface ResubmitSuspensionDocumentsDto {
  requestId: string;
  userId: string;
  requesterClientId?: string;
  replacements: ResubmitSuspensionDocumentItemDto[];
  observation?: string;
}

export interface UploadSuspensionPaymentReceiptDto {
  requestId: string;
  userId: string;
  requesterClientId?: string;
  documentId: string;
  paymentReference?: string;
  observation?: string;
}

export interface ValidateSuspensionPaymentReceiptDto {
  requestId: string;
  validatorId: string;
  decision: SuspensionDocumentValidationDecisionEnum | 'APROBADO' | 'RECHAZADO';
  documentId?: string;
  observation?: string;
  paymentReference?: string;
}

export interface IssueSuspensionCutOrderDto {
  requestId: string;
  creatorId: string;
  technicianId?: string | null;
  priorityId?: number;
  scheduledDate?: string | null;
  description?: string;
}

export interface UploadSuspensionFieldEvidenceDto {
  requestId: string;
  userId: string;
  documentId: string;
  sealNumber?: string;
  cutoffReading?: number | null;
  observation?: string;
  /** Si true y el estado es OT_INSTALACION_EMITIDA o INSTALACION_EN_PROCESO, avanza automáticamente a INSTALACION_COMPLETADA */
  markFieldCompleted?: boolean;
}

export interface AdvanceSuspensionStatusDto {
  requestId: string;
  targetStatus: string;
  userId: string;
  comment: string;
  rejectionReason?: string;
  paymentReference?: string;
  sealNumber?: string;
  cutoffReading?: number | null;
  extraData?: Record<string, unknown>;
}

export interface ExecuteDirectSuspensionDto {
  connectionId: string;
  suspensionType: SuspensionTypeEnum | 'TEMPORAL' | 'DEFINITIVA';
  userId: string;
  reason: string;
  procedureNumber?: string;
  observations?: string;
  requestId?: string;
  documentId?: string;
  effectiveDate?: string;
}

export interface ListSuspensionRequestsDto {
  status?: string;
  suspensionType?: string;
  connectionId?: string;
  clientId?: string;
  analystId?: string;
  limit?: number;
  offset?: number;
}

export interface ListSuspensionHistoryDto {
  connectionId?: string;
  clientId?: string;
  suspensionType?: string;
  limit?: number;
  offset?: number;
}
