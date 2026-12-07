export interface ExecuteDirectOwnerChangeRequestDto {
  connectionId: string;
  newClientId: string;
  userId: string;
  procedureNumber?: string;
  supportDocument?: string;
  cutoffReading?: number | null;
  observation?: string;
  documentId?: string;
  requestId?: string;
}
