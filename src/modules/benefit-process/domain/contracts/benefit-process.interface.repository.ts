import { BenefitConnectionStatusModel } from '../schemas/models/benefit-connection-status.model';
import { BenefitDocumentModel } from '../schemas/models/benefit-document.model';
import { BenefitRecordModel } from '../schemas/models/benefit-record.model';
import { BenefitRequestModel } from '../schemas/models/benefit-request.model';
import { BenefitRequirementModel } from '../schemas/models/benefit-requirement.model';
import {
  BenefitChannelEnum,
  BenefitDocumentValidationDecisionEnum,
  BenefitPersonTypeEnum,
  BenefitTypeEnum,
} from '../enums/benefit-process.enums';

export interface BenefitConnectionContext {
  connectionId: string;
  clientId: string;
  cadastralKey: string;
  sector: number;
  account: number;
  address: string | null;
  meterNumber: string | null;
  currentStateId: number;
  currentStateName: string;
  isServiceActive: boolean;
}

export interface CreateBenefitRequestPersistenceInput {
  requestTypeId: number;
  benefitType: BenefitTypeEnum;
  connectionId: string;
  beneficiaryClientId: string;
  userId: string;
  personType: BenefitPersonTypeEnum;
  address: string;
  cadastralKey: string | null;
  channelCode: BenefitChannelEnum;
  observation: string | null;
  additionalData: Record<string, unknown>;
  documentIds: string[];
}

export interface CreateBenefitRequestPersistenceOutput {
  requestId: string;
  requestNumber: string;
  requestTypeId: number;
  status: string;
  analystId: string | null;
  linkedDocumentsCount: number;
}

export interface ValidateBenefitDocumentDecisionItem {
  documentId: string;
  validationStatus: BenefitDocumentValidationDecisionEnum;
  observation: string | null;
}

export interface ValidateBenefitDocumentsPersistenceInput {
  requestId: string;
  validatorId: string;
  decisions: ValidateBenefitDocumentDecisionItem[];
  targetRequestStatus: string | null;
  transitionComment: string | null;
  rejectionSummary: string | null;
}

export interface ValidatedBenefitDocumentPersistenceOutput {
  documentId: string;
  status: string;
  rejectionReason: string | null;
  validatedBy: string;
  validatedAt: Date;
}

export interface ResubmitBenefitDocumentReplacementItem {
  replacedDocumentId: string | null;
  newDocumentId: string;
}

export interface ResubmitBenefitDocumentsPersistenceInput {
  requestId: string;
  userId: string;
  replacements: ResubmitBenefitDocumentReplacementItem[];
  observation: string | null;
}

export interface ResubmitBenefitDocumentsPersistenceOutput {
  requestId: string;
  previousStatus: string;
  newStatus: string;
  transitionedToSubmitted: boolean;
  replacedCount: number;
  addedCount: number;
  remainingRejectedCount: number;
  activeDocuments: BenefitDocumentModel[];
}

export interface AdvanceBenefitStatusPersistenceInput {
  requestId: string;
  targetStatus: string;
  userId: string;
  comment: string;
  rejectionReason?: string | null;
  conadisCard?: string | null;
  disabilityPercentage?: number | null;
  expirationDate?: string | null;
  extraData?: Record<string, unknown>;
}

export interface ExecuteDirectBenefitPersistenceInput {
  connectionId: string;
  beneficiaryClientId: string;
  benefitType: BenefitTypeEnum;
  userId: string;
  resolutionNumber: string | null;
  conadisCard: string | null;
  disabilityPercentage: number | null;
  startDate: string | null;
  expirationDate: string | null;
  requestId: string | null;
  documentId: string | null;
}

export interface RevokeBenefitPersistenceInput {
  benefitId: string;
  terminationReason: string;
  userId: string;
}

export interface ListBenefitRequestsCriteria {
  status?: string;
  benefitType?: string;
  connectionId?: string;
  clientId?: string;
  analystId?: string;
  limit: number;
  offset: number;
}

export interface ListBenefitRecordsCriteria {
  connectionId?: string;
  clientId?: string;
  benefitType?: string;
  status?: string;
  limit: number;
  offset: number;
}

/**
 * Puerto de repositorio de dominio (DIP) para el proceso de Beneficios Sociales (Trámites 5 y 6).
 */
export interface IBenefitProcessRepository {
  getRequirements(
    benefitType?: BenefitTypeEnum,
  ): Promise<BenefitRequirementModel[]>;

  findConnectionContext(
    connectionId: string,
  ): Promise<BenefitConnectionContext | null>;

  clientExists(clientId: string): Promise<boolean>;

  findConnectionBenefitStatus(
    connectionId: string,
  ): Promise<BenefitConnectionStatusModel | null>;

  hasActiveBenefitRequest(connectionId: string): Promise<string | null>;

  createAndSubmitBenefitRequest(
    input: CreateBenefitRequestPersistenceInput,
  ): Promise<CreateBenefitRequestPersistenceOutput>;

  findBenefitRequestSummary(
    requestId: string,
  ): Promise<BenefitRequestModel | null>;

  findBenefitRequestDetail(
    requestId: string,
  ): Promise<BenefitRequestModel | null>;

  findDocumentsByRequestId(
    requestId: string,
  ): Promise<BenefitDocumentModel[]>;

  findDocumentTypeCodesByIds(documentIds: string[]): Promise<string[]>;

  validateDocumentsAndTransition(
    input: ValidateBenefitDocumentsPersistenceInput,
  ): Promise<ValidatedBenefitDocumentPersistenceOutput[]>;

  resubmitRejectedDocuments(
    input: ResubmitBenefitDocumentsPersistenceInput,
  ): Promise<ResubmitBenefitDocumentsPersistenceOutput>;

  advanceBenefitStatus(
    input: AdvanceBenefitStatusPersistenceInput,
  ): Promise<void>;

  executeDirectBenefit(
    input: ExecuteDirectBenefitPersistenceInput,
  ): Promise<string>;

  revokeBenefit(input: RevokeBenefitPersistenceInput): Promise<BenefitRecordModel>;

  listBenefitRequests(
    criteria: ListBenefitRequestsCriteria,
  ): Promise<{ items: BenefitRequestModel[]; total: number }>;

  listBenefitRecords(
    criteria: ListBenefitRecordsCriteria,
  ): Promise<{ items: BenefitRecordModel[]; total: number }>;

  findBenefitRecordById(benefitId: string): Promise<BenefitRecordModel | null>;

  findBenefitRecordByRequestId(
    requestId: string,
  ): Promise<BenefitRecordModel | null>;

  findBenefitRecordsByConnectionId(
    connectionId: string,
  ): Promise<BenefitRecordModel[]>;

  findNotificationRecipientBySolicitudId(
    requestId: string,
  ): Promise<string | null>;
}

export const BENEFIT_PROCESS_REPOSITORY = 'IBenefitProcessRepository';
