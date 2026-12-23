import {
  ContractSignatureStatus,
  isContractSignatureStatus,
} from '../../enums/contract.enums';

export interface ContractModelProps {
  readonly contractId: string | null;
  readonly solicitudId: string;
  readonly contractNumber: string;
  readonly tariffId: number | null;
  readonly materialCost: number;
  readonly laborCost: number;
  readonly connectionFee: number;
  readonly totalValue?: number | null;
  readonly signatureStatus: ContractSignatureStatus | string;
  readonly signedContractUrl: string | null;
  readonly waterGeneratedContractUrl?: string | null;
  readonly sewerGeneratedContractUrl?: string | null;
  readonly waterSignedContractUrl?: string | null;
  readonly sewerSignedContractUrl?: string | null;
  readonly clientSignedAt?: Date | null;
  readonly epaaSignedAt?: Date | null;
  readonly signatureObservation?: string | null;
  readonly generatorId: string | null;
  readonly createdAt?: Date;
  readonly updatedAt?: Date;
}

export class ContractModel {
  public readonly contractId: string | null;
  public readonly solicitudId: string;
  public readonly contractNumber: string;
  public readonly tariffId: number | null;
  public readonly materialCost: number;
  public readonly laborCost: number;
  public readonly connectionFee: number;
  public readonly totalValue: number;
  public readonly signatureStatus: ContractSignatureStatus;
  public readonly signedContractUrl: string | null;
  public readonly waterGeneratedContractUrl: string | null;
  public readonly sewerGeneratedContractUrl: string | null;
  public readonly waterSignedContractUrl: string | null;
  public readonly sewerSignedContractUrl: string | null;
  public readonly clientSignedAt: Date | null;
  public readonly epaaSignedAt: Date | null;
  public readonly signatureObservation: string | null;
  public readonly generatorId: string | null;
  public readonly createdAt?: Date;
  public readonly updatedAt?: Date;

  constructor(props: ContractModelProps) {
    this.contractId = props.contractId;
    this.solicitudId = props.solicitudId;
    this.contractNumber = props.contractNumber;
    this.tariffId = props.tariffId;
    this.materialCost = props.materialCost;
    this.laborCost = props.laborCost;
    this.connectionFee = props.connectionFee;
    this.totalValue =
      props.totalValue !== undefined && props.totalValue !== null
        ? props.totalValue
        : props.materialCost + props.laborCost + props.connectionFee;
    this.signatureStatus = isContractSignatureStatus(props.signatureStatus)
      ? props.signatureStatus
      : ContractSignatureStatus.PENDIENTE;
    this.signedContractUrl = props.signedContractUrl;
    this.waterGeneratedContractUrl = props.waterGeneratedContractUrl ?? null;
    this.sewerGeneratedContractUrl = props.sewerGeneratedContractUrl ?? null;
    this.waterSignedContractUrl = props.waterSignedContractUrl ?? null;
    this.sewerSignedContractUrl = props.sewerSignedContractUrl ?? null;
    this.clientSignedAt = props.clientSignedAt ?? null;
    this.epaaSignedAt = props.epaaSignedAt ?? null;
    this.signatureObservation = props.signatureObservation ?? null;
    this.generatorId = props.generatorId;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  get hasGeneratedDocuments(): boolean {
    return Boolean(
      this.waterGeneratedContractUrl?.trim() ||
        this.sewerGeneratedContractUrl?.trim(),
    );
  }
}
