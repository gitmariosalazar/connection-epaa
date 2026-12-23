import { ContractSignatureStatus } from '../enums/contract.enums';
import { ContractModel } from '../schemas/models/ContractModel';

export interface AttachGeneratedContractDocumentsParams {
  readonly contractId: string;
  readonly waterGeneratedContractUrl?: string | null;
  readonly sewerGeneratedContractUrl?: string | null;
}

export interface PersistSignContractParams {
  readonly contractId: string;
  readonly signatureStatus: ContractSignatureStatus;
  readonly signedContractUrl: string | null;
  readonly waterSignedContractUrl?: string | null;
  readonly sewerSignedContractUrl?: string | null;
  readonly stampClientSignedAt: boolean;
  readonly stampEpaaSignedAt: boolean;
}

export interface RejectContractSignatureParams {
  readonly contractId: string;
  readonly reason: string;
}

export interface InterfaceContractsRepository {
  generateNextContractNumber(): Promise<string>;

  generateContract(contract: ContractModel): Promise<ContractModel | null>;

  attachGeneratedContractDocuments(
    params: AttachGeneratedContractDocumentsParams,
  ): Promise<ContractModel | null>;

  getContractById(contractId: string): Promise<ContractModel | null>;

  getContractBySolicitudId(solicitudId: string): Promise<ContractModel | null>;

  signContract(
    params: PersistSignContractParams,
  ): Promise<{
    solicitudId: string;
    signatureStatus: ContractSignatureStatus;
  } | null>;

  rejectContractSignature(
    params: RejectContractSignatureParams,
  ): Promise<{
    solicitudId: string;
    contractNumber: string;
    signatureStatus: ContractSignatureStatus;
  } | null>;

  recordContractObservationHistory(
    solicitudId: string,
    reviewerId: string,
    comment: string,
  ): Promise<void>;

  changeRequestStatus(
    solicitudId: string,
    newStatus: string,
    userId: string,
    comment: string,
  ): Promise<void>;

  getClientIdBySolicitud(solicitudId: string): Promise<string | null>;
}
