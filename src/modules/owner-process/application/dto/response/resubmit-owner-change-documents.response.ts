import { OwnerDocumentResponseDto } from './owner-change-request.response';

export interface ResubmitOwnerChangeDocumentsResponseDto {
  success: boolean;
  requestId: string;
  requestNumber: string;
  previousStatus: string;
  newStatus: string;
  transitionedToSubmitted: boolean;
  replacedCount: number;
  addedCount: number;
  remainingRejectedCount: number;
  documents: OwnerDocumentResponseDto[];
}
