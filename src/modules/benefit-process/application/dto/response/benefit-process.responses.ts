export interface BenefitRequirementResponseDto {
  requirementId: string;
  requestTypeId: number;
  benefitType: 'TERCERA_EDAD' | 'DISCAPACIDAD';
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

export interface BenefitDocumentResponseDto {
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

export interface BenefitStatusHistoryResponseDto {
  historyId: string;
  previousStatus: string | null;
  newStatus: string;
  actionUserId: string | null;
  comment: string | null;
  changedAt: string;
}

export interface BenefitStepperResponseDto {
  stepOrder: number;
  statusCode: string;
  label: string;
  description: string | null;
  isInitial: boolean;
  isTerminal: boolean;
  color: string | null;
  icon: string | null;
}

export interface BenefitRecordResponseDto {
  benefitId: string;
  connectionId: string;
  clientId: string;
  clientName: string;
  benefitTypeId: number;
  benefitTypeCode: 'TERCERA_EDAD' | 'DISCAPACIDAD';
  benefitTypeName: string;
  chargeConceptId: number;
  benefitGroup: string;
  isAccumulable: boolean;
  resolutionNumber: string | null;
  conadisCard: string | null;
  disabilityPercentage: number | null;
  startDate: string;
  expirationDate: string | null;
  endDate: string | null;
  terminationReason: string | null;
  status: string;
  requestId: string | null;
  requestNumber: string | null;
  supportDocumentId: string | null;
  supportDocumentName: string | null;
  supportDocumentStoragePath: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedBenefitRecordsResponseDto {
  items: BenefitRecordResponseDto[];
  total: number;
  limit: number;
  offset: number;
}

export interface BenefitConnectionStatusResponseDto {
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
  activeBenefit: BenefitRecordResponseDto | null;
  clientActiveBenefitOtherConnection: BenefitRecordResponseDto | null;
  activeRequestNumber: string | null;
  canApplyTerceraEdad: boolean;
  canApplyDiscapacidad: boolean;
}

export interface BenefitRequestResponseDto {
  requestId: string;
  requestNumber: string;
  requestTypeId: number;
  benefitType: 'TERCERA_EDAD' | 'DISCAPACIDAD';
  connectionId: string | null;
  clientId: string;
  clientName: string | null;
  personType: string;
  status: string;
  channel: string;
  address: string;
  cadastralKey: string | null;
  analystId: string | null;
  rejectionReason: string | null;
  conadisCard: string | null;
  disabilityPercentage: number | null;
  expirationDate: string | null;
  observation: string | null;
  additionalData: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  documents: BenefitDocumentResponseDto[];
  statusHistory: BenefitStatusHistoryResponseDto[];
  stepper: BenefitStepperResponseDto[];
  appliedBenefit: BenefitRecordResponseDto | null;
}

export interface PaginatedBenefitRequestsResponseDto {
  items: BenefitRequestResponseDto[];
  total: number;
  limit: number;
  offset: number;
}

export interface SubmitBenefitResponseDto {
  requestId: string;
  requestNumber: string;
  requestTypeId: number;
  connectionId: string;
  clientId: string;
  benefitType: 'TERCERA_EDAD' | 'DISCAPACIDAD';
  status: string;
  analystId: string | null;
  linkedDocumentsCount: number;
}

export interface ValidatedBenefitDocumentItemResponseDto {
  documentId: string;
  status: string;
  rejectionReason: string | null;
  validatedBy: string;
  validatedAt: string;
}

export interface ValidateBenefitDocumentsResponseDto {
  success: boolean;
  requestId: string;
  requestNumber: string;
  previousStatus: string;
  newStatus: string;
  statusTransitioned: boolean;
  approvedCount: number;
  rejectedCount: number;
  pendingCount: number;
  validatedDocuments: ValidatedBenefitDocumentItemResponseDto[];
}

export interface ResubmitBenefitDocumentsResponseDto {
  success: boolean;
  requestId: string;
  requestNumber: string;
  previousStatus: string;
  newStatus: string;
  transitionedToSubmitted: boolean;
  replacedCount: number;
  addedCount: number;
  remainingRejectedCount: number;
  documents: BenefitDocumentResponseDto[];
}

export interface AdvanceBenefitStatusResponseDto {
  requestId: string;
  requestNumber: string;
  connectionId: string | null;
  benefitType: 'TERCERA_EDAD' | 'DISCAPACIDAD';
  previousStatus: string;
  newStatus: string;
  benefitApplied: boolean;
  benefitRecord: BenefitRecordResponseDto | null;
}
