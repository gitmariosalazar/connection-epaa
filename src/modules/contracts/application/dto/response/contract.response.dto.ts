import { ContractSignatureStatus } from '../../../domain/enums/contract.enums';
import { ContractModel } from '../../../domain/schemas/models/ContractModel';

export class ContractResponseDto {
  contractId: string | null;
  solicitudId: string;
  contractNumber: string;
  tariffId: number | null;
  materialCost: number;
  laborCost: number;
  connectionFee: number;
  totalValue: number;
  signatureStatus: ContractSignatureStatus;
  signedContractUrl: string | null;
  waterGeneratedContractUrl: string | null;
  sewerGeneratedContractUrl: string | null;
  waterSignedContractUrl: string | null;
  sewerSignedContractUrl: string | null;
  clientSignedAt: Date | null;
  epaaSignedAt: Date | null;
  signatureObservation: string | null;
  generatorId: string | null;
  createdAt?: Date;
  updatedAt?: Date;

  constructor(model: ContractModel) {
    this.contractId = model.contractId;
    this.solicitudId = model.solicitudId;
    this.contractNumber = model.contractNumber;
    this.tariffId = model.tariffId;
    this.materialCost = model.materialCost;
    this.laborCost = model.laborCost;
    this.connectionFee = model.connectionFee;
    this.totalValue = model.totalValue;
    this.signatureStatus = model.signatureStatus;
    this.signedContractUrl = model.signedContractUrl;
    this.waterGeneratedContractUrl = model.waterGeneratedContractUrl;
    this.sewerGeneratedContractUrl = model.sewerGeneratedContractUrl;
    this.waterSignedContractUrl = model.waterSignedContractUrl;
    this.sewerSignedContractUrl = model.sewerSignedContractUrl;
    this.clientSignedAt = model.clientSignedAt;
    this.epaaSignedAt = model.epaaSignedAt;
    this.signatureObservation = model.signatureObservation;
    this.generatorId = model.generatorId;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }
}
