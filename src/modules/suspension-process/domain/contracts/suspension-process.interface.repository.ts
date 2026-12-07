import { SuspensionConnectionStatusModel } from '../schemas/models/suspension-connection-status.model';
import { SuspensionDocumentModel } from '../schemas/models/suspension-document.model';
import { SuspensionHistoryEntryModel } from '../schemas/models/suspension-history-entry.model';
import { SuspensionRequestModel } from '../schemas/models/suspension-request.model';
import { SuspensionRequirementModel } from '../schemas/models/suspension-requirement.model';
import {
  SuspensionChannelEnum,
  SuspensionDocumentValidationDecisionEnum,
  SuspensionPersonTypeEnum,
  SuspensionTypeEnum,
} from '../enums/suspension-process.enums';

export interface SuspensionConnectionContext {
  connectionId: string;
  clientId: string;
  cadastralKey: string;
  sector: number;
  account: number;
  address: string | null;
  meterNumber: string | null;
  currentStateId: number;
  currentStateName: string;
}

export interface CreateSuspensionRequestPersistenceInput {
  connectionId: string;
  clientId: string;
  userId: string;
  personType: SuspensionPersonTypeEnum;
  suspensionType: SuspensionTypeEnum;
  reason: string;
  address: string;
  cadastralKey: string | null;
  channelCode: SuspensionChannelEnum;
  observation: string | null;
  additionalData: Record<string, unknown>;
  documentIds: string[];
}

export interface CreateSuspensionRequestPersistenceOutput {
  requestId: string;
  requestNumber: string;
  status: string;
  analystId: string | null;
  linkedDocumentsCount: number;
}

export interface ValidateSuspensionDocumentDecisionItem {
  documentId: string;
  validationStatus: SuspensionDocumentValidationDecisionEnum;
  observation: string | null;
}

export interface ValidateSuspensionDocumentsPersistenceInput {
  requestId: string;
  validatorId: string;
  decisions: ValidateSuspensionDocumentDecisionItem[];
  targetRequestStatus: string | null;
  transitionComment: string | null;
  rejectionSummary: string | null;
}

export interface ValidatedSuspensionDocumentPersistenceOutput {
  documentId: string;
  status: string;
  rejectionReason: string | null;
  validatedBy: string;
  validatedAt: Date;
}

export interface ResubmitSuspensionDocumentReplacementItem {
  replacedDocumentId: string | null;
  newDocumentId: string;
}

export interface ResubmitSuspensionDocumentsPersistenceInput {
  requestId: string;
  userId: string;
  replacements: ResubmitSuspensionDocumentReplacementItem[];
  observation: string | null;
}

export interface ResubmitSuspensionDocumentsPersistenceOutput {
  requestId: string;
  previousStatus: string;
  newStatus: string;
  transitionedToSubmitted: boolean;
  replacedCount: number;
  addedCount: number;
  remainingRejectedCount: number;
  activeDocuments: SuspensionDocumentModel[];
}

export interface AttachSuspensionPaymentReceiptPersistenceInput {
  requestId: string;
  userId: string;
  newDocumentId: string;
  previousReceiptDocumentIds: string[];
  paymentReference: string | null;
  observation: string | null;
}

export interface AttachSuspensionPaymentReceiptPersistenceOutput {
  requestId: string;
  status: string;
  paymentReference: string | null;
  replacedPreviousReceipt: boolean;
  receiptDocument: SuspensionDocumentModel;
  activeDocuments: SuspensionDocumentModel[];
}

export interface ValidateSuspensionPaymentReceiptPersistenceInput {
  requestId: string;
  validatorId: string;
  documentId: string;
  decision: SuspensionDocumentValidationDecisionEnum;
  paymentReference: string | null;
  observation: string | null;
}

export interface ValidateSuspensionPaymentReceiptPersistenceOutput {
  requestId: string;
  previousStatus: string;
  newStatus: string;
  paymentConfirmed: boolean;
  paymentReference: string | null;
  rejectionReason: string | null;
  receiptDocument: SuspensionDocumentModel;
  activeDocuments: SuspensionDocumentModel[];
}

export interface IssueSuspensionCutOrderPersistenceInput {
  requestId: string;
  technicianId: string | null;
  workTypeId: number;
  workTypeName: string;
  priorityId: number;
  scheduledDate: string | null;
  description: string;
  creatorId: string;
}

export interface IssueSuspensionCutOrderPersistenceOutput {
  requestId: string;
  requestNumber: string;
  workOrderId: string;
  workOrderCode: string;
  workOrderStatus: string;
  workTypeId: number;
  workTypeName: string;
  priorityId: number;
  technicianId: string | null;
  scheduledDate: string | null;
  previousStatus: string;
  newStatus: string;
}

export interface AttachSuspensionFieldEvidencePersistenceInput {
  requestId: string;
  userId: string;
  documentId: string;
  sealNumber: string | null;
  cutoffReading: number | null;
  observation: string | null;
  markFieldCompleted: boolean;
}

export interface AttachSuspensionFieldEvidencePersistenceOutput {
  requestId: string;
  previousStatus: string;
  newStatus: string;
  transitionedToCompleted: boolean;
  evidenceDocument: SuspensionDocumentModel;
  activeDocuments: SuspensionDocumentModel[];
}

export interface AdvanceSuspensionStatusPersistenceInput {
  requestId: string;
  targetStatus: string;
  userId: string;
  comment: string;
  rejectionReason?: string | null;
  paymentReference?: string | null;
  sealNumber?: string | null;
  cutoffReading?: number | null;
  extraData?: Record<string, unknown>;
}

export interface ExecuteDirectSuspensionPersistenceInput {
  connectionId: string;
  suspensionType: SuspensionTypeEnum;
  userId: string;
  procedureNumber: string | null;
  reason: string;
  observations: string | null;
  requestId: string | null;
  documentId: string | null;
  effectiveDate: Date | null;
}

export interface ListSuspensionRequestsCriteria {
  status?: string;
  suspensionType?: string;
  connectionId?: string;
  clientId?: string;
  analystId?: string;
  limit: number;
  offset: number;
}

export interface ListSuspensionHistoryCriteria {
  connectionId?: string;
  clientId?: string;
  suspensionType?: string;
  limit: number;
  offset: number;
}

/**
 * Puerto de repositorio de dominio (DIP) para el proceso de Suspensión de Servicio (Trámite 7).
 */
export interface ISuspensionProcessRepository {
  getRequirements(): Promise<SuspensionRequirementModel[]>;

  findConnectionContext(
    connectionId: string,
  ): Promise<SuspensionConnectionContext | null>;

  findConnectionSuspensionStatus(
    connectionId: string,
  ): Promise<SuspensionConnectionStatusModel | null>;

  hasActiveSuspensionRequest(connectionId: string): Promise<string | null>;

  createAndSubmitSuspensionRequest(
    input: CreateSuspensionRequestPersistenceInput,
  ): Promise<CreateSuspensionRequestPersistenceOutput>;

  findSuspensionRequestSummary(
    requestId: string,
  ): Promise<SuspensionRequestModel | null>;

  findSuspensionRequestDetail(
    requestId: string,
  ): Promise<SuspensionRequestModel | null>;

  findDocumentsByRequestId(
    requestId: string,
  ): Promise<SuspensionDocumentModel[]>;

  findDocumentTypeCodesByIds(documentIds: string[]): Promise<string[]>;

  validateDocumentsAndTransition(
    input: ValidateSuspensionDocumentsPersistenceInput,
  ): Promise<ValidatedSuspensionDocumentPersistenceOutput[]>;

  resubmitRejectedDocuments(
    input: ResubmitSuspensionDocumentsPersistenceInput,
  ): Promise<ResubmitSuspensionDocumentsPersistenceOutput>;

  attachPaymentReceipt(
    input: AttachSuspensionPaymentReceiptPersistenceInput,
  ): Promise<AttachSuspensionPaymentReceiptPersistenceOutput>;

  validatePaymentReceiptAndTransition(
    input: ValidateSuspensionPaymentReceiptPersistenceInput,
  ): Promise<ValidateSuspensionPaymentReceiptPersistenceOutput>;

  issueCutWorkOrder(
    input: IssueSuspensionCutOrderPersistenceInput,
  ): Promise<IssueSuspensionCutOrderPersistenceOutput>;

  attachFieldEvidence(
    input: AttachSuspensionFieldEvidencePersistenceInput,
  ): Promise<AttachSuspensionFieldEvidencePersistenceOutput>;

  advanceSuspensionStatus(
    input: AdvanceSuspensionStatusPersistenceInput,
  ): Promise<void>;

  executeDirectSuspension(
    input: ExecuteDirectSuspensionPersistenceInput,
  ): Promise<number>;

  listSuspensionRequests(
    criteria: ListSuspensionRequestsCriteria,
  ): Promise<{ items: SuspensionRequestModel[]; total: number }>;

  findSuspensionHistory(
    criteria: ListSuspensionHistoryCriteria,
  ): Promise<{ items: SuspensionHistoryEntryModel[]; total: number }>;

  findSuspensionHistoryById(
    historyId: number,
  ): Promise<SuspensionHistoryEntryModel | null>;

  findLatestSuspensionHistoryByConnectionId(
    connectionId: string,
  ): Promise<SuspensionHistoryEntryModel | null>;

  findNotificationRecipientBySolicitudId(
    requestId: string,
  ): Promise<string | null>;
}

export const SUSPENSION_PROCESS_REPOSITORY = 'ISuspensionProcessRepository';
