import { OwnerHistoryEntryResponseDto } from './owner-history.response';

export interface OwnerDocumentResponseDto {
  documentId: string;
  documentTypeId: number;
  documentTypeCode: string;
  documentTypeName: string;
  originalName: string;
  storagePath: string;
  mimeType: string;
  fileSizeBytes: number;
  fileHashSha256: string;
  status: string;
  rejectionReason: string | null;
  validatedBy: string | null;
  validatedAt: string | null;
  replacedDocumentId: string | null;
  createdAt: string;
}

export interface OwnerRequestStatusHistoryResponseDto {
  historyId: string;
  previousStatus: string | null;
  newStatus: string;
  actionUserId: string | null;
  comment: string | null;
  changedAt: string;
}

export interface OwnerRequestStepperResponseDto {
  stepOrder: number;
  statusCode: string;
  label: string;
  description: string | null;
  isInitial: boolean;
  isTerminal: boolean;
  color: string | null;
  icon: string | null;
}

export interface SubmitOwnerChangeResponseDto {
  requestId: string;
  requestNumber: string;
  connectionId: string;
  previousClientId: string;
  newClientId: string;
  status: string;
  analystId: string | null;
  linkedDocumentsCount: number;
}

export interface AdvanceOwnerChangeStatusResponseDto {
  requestId: string;
  requestNumber: string;
  connectionId: string | null;
  previousStatus: string;
  newStatus: string;
  ownershipTransferred: boolean;
  newOwnerRecord: OwnerHistoryEntryResponseDto | null;
}

export interface OwnerChangeRequestResponseDto {
  requestId: string;
  requestNumber: string;
  requestTypeId: number;
  connectionId: string | null;
  newClientId: string;
  newClientName: string | null;
  previousClientId: string | null;
  previousClientName: string | null;
  personType: string;
  address: string;
  cadastralKey: string | null;
  status: string;
  analystId: string | null;
  channelCode: string | null;
  rejectionReason: string | null;
  additionalData: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  documents: OwnerDocumentResponseDto[];
  statusHistory: OwnerRequestStatusHistoryResponseDto[];
  stepper: OwnerRequestStepperResponseDto[];
}

export interface PaginatedOwnerChangeRequestsResponseDto {
  items: OwnerChangeRequestResponseDto[];
  total: number;
  limit: number;
  offset: number;
}
