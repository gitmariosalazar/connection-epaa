export interface BenefitDocumentModel {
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
  validatedAt: Date | null;
  replacedDocumentId: string | null;
  createdAt: Date;
}
