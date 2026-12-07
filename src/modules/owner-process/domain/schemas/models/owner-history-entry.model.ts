/**
 * Modelo de dominio puro para una entrada del Kardex de Titularidad (`public.propietario_acometida`).
 */
export class OwnerHistoryEntryModel {
  constructor(
    public readonly ownerRecordId: string,
    public readonly connectionId: string,
    public readonly previousClientId: string | null,
    public readonly previousClientName: string | null,
    public readonly currentClientId: string,
    public readonly currentClientName: string,
    public readonly startDate: Date,
    public readonly endDate: Date | null,
    public readonly isActive: boolean,
    public readonly meterNumber: string | null,
    public readonly cutoffReading: number | null,
    public readonly procedureNumber: string | null,
    public readonly supportDocument: string | null,
    public readonly propertyCadastralKey: string | null,
    public readonly userId: string | null,
    public readonly observation: string | null,
    public readonly documentId: string | null,
    public readonly requestId: string | null,
    public readonly documentOriginalName: string | null,
    public readonly documentStoragePath: string | null,
    public readonly documentHashSha256: string | null,
    public readonly createdAt: Date,
  ) {}
}
