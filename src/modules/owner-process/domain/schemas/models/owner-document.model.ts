/**
 * Modelo de dominio puro para un documento del expediente digital (`documents.documento`).
 */
export class OwnerDocumentModel {
  constructor(
    public readonly documentId: string,
    public readonly documentTypeId: number,
    public readonly documentTypeCode: string,
    public readonly documentTypeName: string,
    public readonly originalName: string,
    public readonly storagePath: string,
    public readonly mimeType: string,
    public readonly fileSizeBytes: number,
    public readonly fileHashSha256: string,
    public readonly status: string,
    public readonly createdAt: Date,
    public readonly rejectionReason: string | null = null,
    public readonly validatedBy: string | null = null,
    public readonly validatedAt: Date | null = null,
    public readonly replacedDocumentId: string | null = null,
  ) {}
}
