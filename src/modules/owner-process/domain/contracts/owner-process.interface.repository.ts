import { CurrentOwnerModel } from '../schemas/models/current-owner.model';
import { OwnerChangeRequestModel } from '../schemas/models/owner-change-request.model';
import { OwnerDocumentModel } from '../schemas/models/owner-document.model';
import { OwnerHistoryEntryModel } from '../schemas/models/owner-history-entry.model';
import { OwnerRequirementModel } from '../schemas/models/owner-requirement.model';
import {
  OwnerChangeChannelEnum,
  OwnerDocumentValidationDecisionEnum,
  OwnerPersonTypeEnum,
} from '../enums/owner-process.enums';

export interface ConnectionOwnerContext {
  connectionId: string;
  currentClientId: string;
  cadastralKey: string;
  address: string | null;
  meterNumber: string | null;
}

export interface CreateOwnerChangeRequestPersistenceInput {
  connectionId: string;
  newClientId: string;
  previousClientId: string;
  userId: string;
  personType: OwnerPersonTypeEnum;
  address: string;
  cadastralKey: string | null;
  channelCode: OwnerChangeChannelEnum;
  supportDocument: string | null;
  cutoffReading: number | null;
  observation: string | null;
  additionalData: Record<string, unknown>;
  documentIds: string[];
}

export interface CreateOwnerChangeRequestPersistenceOutput {
  requestId: string;
  requestNumber: string;
  status: string;
  analystId: string | null;
  linkedDocumentsCount: number;
}

export interface AdvanceOwnerChangeStatusPersistenceInput {
  requestId: string;
  targetStatus: string;
  userId: string;
  comment: string;
  rejectionReason?: string | null;
  cutoffReading?: number | null;
  supportDocument?: string | null;
  paymentReference?: string | null;
  extraData?: Record<string, unknown>;
}

export interface ExecuteDirectOwnerChangePersistenceInput {
  connectionId: string;
  newClientId: string;
  userId: string;
  procedureNumber: string | null;
  supportDocument: string | null;
  cutoffReading: number | null;
  observation: string | null;
  documentId: string | null;
  requestId: string | null;
}

export interface ListOwnerChangeRequestsCriteria {
  status?: string;
  connectionId?: string;
  clientId?: string;
  analystId?: string;
  limit: number;
  offset: number;
}

export interface OwnerDocumentValidationDecisionPersistenceItem {
  documentId: string;
  validationStatus: OwnerDocumentValidationDecisionEnum;
  observation: string | null;
}

export interface ValidateOwnerDocumentsPersistenceInput {
  requestId: string;
  validatorId: string;
  decisions: OwnerDocumentValidationDecisionPersistenceItem[];
  targetRequestStatus: string | null;
  transitionComment: string | null;
  rejectionSummary: string | null;
}

export interface ValidatedOwnerDocumentPersistenceOutput {
  documentId: string;
  status: string;
  rejectionReason: string | null;
  validatedBy: string;
  validatedAt: Date;
}

export interface ResubmitOwnerDocumentReplacementItem {
  replacedDocumentId: string | null;
  newDocumentId: string;
}

export interface ResubmitOwnerDocumentsPersistenceInput {
  requestId: string;
  userId: string;
  replacements: ResubmitOwnerDocumentReplacementItem[];
  observation: string | null;
}

export interface ResubmitOwnerDocumentsPersistenceOutput {
  requestId: string;
  previousStatus: string;
  newStatus: string;
  transitionedToSubmitted: boolean;
  replacedCount: number;
  addedCount: number;
  remainingRejectedCount: number;
  activeDocuments: OwnerDocumentModel[];
}

export interface AttachOwnerPaymentReceiptPersistenceInput {
  requestId: string;
  userId: string;
  newDocumentId: string;
  previousReceiptDocumentIds: string[];
  paymentReference: string | null;
  observation: string | null;
}

export interface AttachOwnerPaymentReceiptPersistenceOutput {
  requestId: string;
  status: string;
  paymentReference: string | null;
  replacedPreviousReceipt: boolean;
  receiptDocument: OwnerDocumentModel;
  activeDocuments: OwnerDocumentModel[];
}

export interface ValidateOwnerPaymentReceiptPersistenceInput {
  requestId: string;
  validatorId: string;
  documentId: string;
  decision: OwnerDocumentValidationDecisionEnum;
  paymentReference: string | null;
  observation: string | null;
}

export interface ValidateOwnerPaymentReceiptPersistenceOutput {
  requestId: string;
  previousStatus: string;
  newStatus: string;
  paymentConfirmed: boolean;
  paymentReference: string | null;
  rejectionReason: string | null;
  receiptDocument: OwnerDocumentModel;
  activeDocuments: OwnerDocumentModel[];
}

/**
 * Puerto de repositorio de dominio (DIP) para el proceso de Cambio de Propietario.
 */
export interface IOwnerProcessRepository {
  getRequirements(): Promise<OwnerRequirementModel[]>;

  findConnectionContext(
    connectionId: string,
  ): Promise<ConnectionOwnerContext | null>;

  verifyClientExists(clientId: string): Promise<boolean>;

  hasActiveOwnerChangeRequest(connectionId: string): Promise<string | null>;

  createAndSubmitOwnerChangeRequest(
    input: CreateOwnerChangeRequestPersistenceInput,
  ): Promise<CreateOwnerChangeRequestPersistenceOutput>;

  findOwnerChangeRequestSummary(
    requestId: string,
  ): Promise<OwnerChangeRequestModel | null>;

  findOwnerChangeRequestDetail(
    requestId: string,
  ): Promise<OwnerChangeRequestModel | null>;

  findDocumentsByRequestId(requestId: string): Promise<OwnerDocumentModel[]>;

  findDocumentTypeCodesByIds(documentIds: string[]): Promise<string[]>;

  validateDocumentsAndTransition(
    input: ValidateOwnerDocumentsPersistenceInput,
  ): Promise<ValidatedOwnerDocumentPersistenceOutput[]>;

  resubmitRejectedDocuments(
    input: ResubmitOwnerDocumentsPersistenceInput,
  ): Promise<ResubmitOwnerDocumentsPersistenceOutput>;

  attachPaymentReceipt(
    input: AttachOwnerPaymentReceiptPersistenceInput,
  ): Promise<AttachOwnerPaymentReceiptPersistenceOutput>;

  validatePaymentReceiptAndTransition(
    input: ValidateOwnerPaymentReceiptPersistenceInput,
  ): Promise<ValidateOwnerPaymentReceiptPersistenceOutput>;

  listOwnerChangeRequests(
    criteria: ListOwnerChangeRequestsCriteria,
  ): Promise<{ items: OwnerChangeRequestModel[]; total: number }>;

  advanceOwnerChangeStatus(
    input: AdvanceOwnerChangeStatusPersistenceInput,
  ): Promise<void>;

  executeDirectOwnerChange(
    input: ExecuteDirectOwnerChangePersistenceInput,
  ): Promise<string>;

  findCurrentOwnerByConnectionId(
    connectionId: string,
  ): Promise<CurrentOwnerModel | null>;

  findOwnerHistoryByConnectionId(
    connectionId: string,
  ): Promise<OwnerHistoryEntryModel[]>;

  findOwnerHistoryByClientId(
    clientId: string,
    limit: number,
    offset: number,
  ): Promise<{ items: OwnerHistoryEntryModel[]; total: number }>;

  findOwnerRecordById(
    ownerRecordId: string,
  ): Promise<OwnerHistoryEntryModel | null>;

  findActiveOwnerRecordByRequestId(
    requestId: string,
  ): Promise<OwnerHistoryEntryModel | null>;

  findNotificationRecipientBySolicitudId(
    requestId: string,
  ): Promise<string | null>;
}

export const OWNER_PROCESS_REPOSITORY = 'IOwnerProcessRepository';
