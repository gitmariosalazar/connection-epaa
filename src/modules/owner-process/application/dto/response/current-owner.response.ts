export interface CurrentOwnerResponseDto {
  connectionId: string;
  cadastralKey: string;
  propertyCadastralKey: string | null;
  sector: number;
  account: number;
  meterNumber: string | null;
  currentClientId: string;
  currentClientName: string;
  clientIdentificationStatus: string | null;
  ownerRecordId: string | null;
  ownershipStartDate: string | null;
  cutoffReading: number | null;
  procedureNumber: string | null;
  supportDocument: string | null;
  observation: string | null;
  documentId: string | null;
  requestId: string | null;
}
