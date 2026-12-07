export class SuspensionDocumentModel {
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
    public readonly rejectionReason: string | null,
    public readonly validatedBy: string | null,
    public readonly validatedAt: Date | null,
    public readonly replacedDocumentId: string | null,
    public readonly createdAt: Date,
  ) {}
}
