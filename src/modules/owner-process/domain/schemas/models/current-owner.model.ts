/**
 * Modelo de dominio puro para el titular vigente de una acometida (`public.vw_acometida_titular_actual`).
 */
export class CurrentOwnerModel {
  constructor(
    public readonly connectionId: string,
    public readonly cadastralKey: string,
    public readonly propertyCadastralKey: string | null,
    public readonly sector: number,
    public readonly account: number,
    public readonly meterNumber: string | null,
    public readonly currentClientId: string,
    public readonly currentClientName: string,
    public readonly clientIdentificationStatus: string | null,
    public readonly ownerRecordId: string | null,
    public readonly ownershipStartDate: Date | null,
    public readonly cutoffReading: number | null,
    public readonly procedureNumber: string | null,
    public readonly supportDocument: string | null,
    public readonly observation: string | null,
    public readonly documentId: string | null,
    public readonly requestId: string | null,
  ) {}
}
