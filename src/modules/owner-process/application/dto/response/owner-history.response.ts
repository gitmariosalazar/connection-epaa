export interface OwnerHistoryEntryResponseDto {
  ownerRecordId: string;
  connectionId: string;
  previousClientId: string | null;
  previousClientName: string | null;
  currentClientId: string;
  currentClientName: string;
  startDate: string;
  endDate: string | null;
  validityStatus: 'VIGENTE' | 'HISTORICO';
  isActive: boolean;
  meterNumber: string | null;
  cutoffReading: number | null;
  procedureNumber: string | null;
  supportDocument: string | null;
  propertyCadastralKey: string | null;
  userId: string | null;
  observation: string | null;
  documentId: string | null;
  requestId: string | null;
  documentOriginalName: string | null;
  documentStoragePath: string | null;
  documentHashSha256: string | null;
  createdAt: string;
}

export interface PaginatedOwnerHistoryResponseDto {
  items: OwnerHistoryEntryResponseDto[];
  total: number;
  limit: number;
  offset: number;
}
