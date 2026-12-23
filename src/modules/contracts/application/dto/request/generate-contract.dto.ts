export class GenerateContractDto {
  solicitudId!: string;
  /** Optional override; automatically generated via sequence (`CTR-EPAA-YYYY-NNNNNN`) when omitted */
  contractNumber?: string | null;
  tariffId?: number | null;
  materialCost!: number;
  laborCost!: number;
  connectionFee!: number;
  generatorId!: string;
  waterGeneratedContractUrl?: string | null;
  sewerGeneratedContractUrl?: string | null;
}
