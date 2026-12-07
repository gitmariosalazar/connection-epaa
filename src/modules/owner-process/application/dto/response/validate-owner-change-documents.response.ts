export interface ValidatedOwnerDocumentItemResponseDto {
  documentId: string;
  status: string;
  rejectionReason: string | null;
  validatedBy: string;
  validatedAt: string;
}

export interface ValidateOwnerChangeDocumentsResponseDto {
  success: boolean;
  requestId: string;
  requestNumber: string;
  previousStatus: string;
  newStatus: string;
  statusChanged: boolean;
  approvedCount: number;
  rejectedCount: number;
  pendingCount: number;
  validatedDocuments: ValidatedOwnerDocumentItemResponseDto[];
}
