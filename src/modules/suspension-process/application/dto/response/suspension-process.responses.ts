export interface SuspensionRequirementResponseDto {
  requirementId: string;
  requestTypeId: number;
  documentTypeId: number;
  documentTypeCode: string;
  documentTypeName: string;
  description: string;
  requirementType: string;
  isMandatory: boolean;
  cost: number;
  note: string | null;
  order: number;
  allowedExtensions: string[];
  maxSizeMb: number;
}

export interface SuspensionDocumentResponseDto {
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

export interface SuspensionStatusHistoryResponseDto {
  historyId: string;
  previousStatus: string | null;
  newStatus: string;
  actionUserId: string | null;
  comment: string | null;
  changedAt: string;
}

export interface SuspensionStepperResponseDto {
  stepOrder: number;
  statusCode: string;
  label: string;
  description: string | null;
  isInitial: boolean;
  isTerminal: boolean;
  color: string | null;
  icon: string | null;
}

export interface SuspensionConnectionStatusResponseDto {
  connectionId: string;
  cadastralKey: string;
  propertyCadastralKey: string | null;
  sector: number;
  account: number;
  meterNumber: string | null;
  address: string | null;
  clientId: string;
  clientName: string;
  currentStateId: number;
  currentStateName: string;
  isServiceActive: boolean;
  allowsBilling: boolean;
  allowsReading: boolean;
  canSuspendTemporarily: boolean;
  canSuspendDefinitively: boolean;
  activeRequestNumber: string | null;
}

export interface SuspensionHistoryEntryResponseDto {
  historyId: number;
  connectionId: string;
  clientId: string;
  clientName: string;
  previousStateId: number | null;
  previousStateName: string | null;
  newStateId: number;
  newStateName: string;
  suspensionType: 'TEMPORAL' | 'DEFINITIVA';
  changeDate: string;
  effectiveDate: string;
  reason: string;
  procedureNumber: string | null;
  observations: string | null;
  operatorUserId: string | null;
  operatorUsername: string | null;
  origin: string;
  documentId: string | null;
  documentName: string | null;
  documentStoragePath: string | null;
  documentHashSha256: string | null;
}

export interface PaginatedSuspensionHistoryResponseDto {
  items: SuspensionHistoryEntryResponseDto[];
  total: number;
  limit: number;
  offset: number;
}

export interface SuspensionRequestResponseDto {
  requestId: string;
  requestNumber: string;
  requestTypeId: number;
  connectionId: string | null;
  clientId: string;
  clientName: string | null;
  personType: string;
  suspensionType: 'TEMPORAL' | 'DEFINITIVA';
  reason: string | null;
  status: string;
  channel: string;
  address: string;
  cadastralKey: string | null;
  analystId: string | null;
  rejectionReason: string | null;
  additionalData: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  documents: SuspensionDocumentResponseDto[];
  statusHistory: SuspensionStatusHistoryResponseDto[];
  stepper: SuspensionStepperResponseDto[];
}

export interface PaginatedSuspensionRequestsResponseDto {
  items: SuspensionRequestResponseDto[];
  total: number;
  limit: number;
  offset: number;
}

export interface SubmitSuspensionResponseDto {
  requestId: string;
  requestNumber: string;
  connectionId: string;
  clientId: string;
  suspensionType: 'TEMPORAL' | 'DEFINITIVA';
  status: string;
  analystId: string | null;
  linkedDocumentsCount: number;
}

export interface ValidatedSuspensionDocumentItemResponseDto {
  documentId: string;
  status: string;
  rejectionReason: string | null;
  validatedBy: string;
  validatedAt: string;
}

export interface ValidateSuspensionDocumentsResponseDto {
  success: boolean;
  requestId: string;
  requestNumber: string;
  previousStatus: string;
  newStatus: string;
  statusTransitioned: boolean;
  approvedCount: number;
  rejectedCount: number;
  pendingCount: number;
  validatedDocuments: ValidatedSuspensionDocumentItemResponseDto[];
}

export interface ResubmitSuspensionDocumentsResponseDto {
  success: boolean;
  requestId: string;
  requestNumber: string;
  previousStatus: string;
  newStatus: string;
  transitionedToSubmitted: boolean;
  replacedCount: number;
  addedCount: number;
  remainingRejectedCount: number;
  documents: SuspensionDocumentResponseDto[];
}

export interface UploadSuspensionPaymentReceiptResponseDto {
  success: boolean;
  requestId: string;
  requestNumber: string;
  status: string;
  paymentReference: string | null;
  replacedPreviousReceipt: boolean;
  receiptDocument: SuspensionDocumentResponseDto;
  documents: SuspensionDocumentResponseDto[];
}

export interface ValidateSuspensionPaymentReceiptResponseDto {
  success: boolean;
  requestId: string;
  requestNumber: string;
  previousStatus: string;
  newStatus: string;
  paymentConfirmed: boolean;
  decision: 'APROBADO' | 'RECHAZADO';
  paymentReference: string | null;
  rejectionReason: string | null;
  receiptDocument: SuspensionDocumentResponseDto;
  documents: SuspensionDocumentResponseDto[];
}

export interface IssueSuspensionCutOrderResponseDto {
  success: boolean;
  requestId: string;
  requestNumber: string;
  suspensionType: 'TEMPORAL' | 'DEFINITIVA';
  workOrderId: string;
  workOrderCode: string;
  workOrderStatus: string;
  workTypeId: number;
  workTypeName: string;
  priorityId: number;
  technicianId: string | null;
  scheduledDate: string | null;
  previousStatus: string;
  newStatus: string;
}

export interface UploadSuspensionFieldEvidenceResponseDto {
  success: boolean;
  requestId: string;
  requestNumber: string;
  previousStatus: string;
  newStatus: string;
  transitionedToCompleted: boolean;
  evidenceDocument: SuspensionDocumentResponseDto;
  documents: SuspensionDocumentResponseDto[];
}

export interface AdvanceSuspensionStatusResponseDto {
  requestId: string;
  requestNumber: string;
  connectionId: string | null;
  suspensionType: 'TEMPORAL' | 'DEFINITIVA';
  previousStatus: string;
  newStatus: string;
  suspensionApplied: boolean;
  suspensionRecord: SuspensionHistoryEntryResponseDto | null;
}
