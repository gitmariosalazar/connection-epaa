import { BenefitDocumentModel } from './benefit-document.model';
import { BenefitRecordModel } from './benefit-record.model';

export interface BenefitStatusHistoryItem {
  historyId: string;
  previousStatus: string | null;
  newStatus: string;
  actionUserId: string | null;
  comment: string | null;
  changedAt: Date;
}

export interface BenefitStepperItem {
  stepOrder: number;
  statusCode: string;
  label: string;
  description: string | null;
  isInitial: boolean;
  isTerminal: boolean;
  color: string | null;
  icon: string | null;
}

export interface BenefitRequestModel {
  requestId: string;
  requestNumber: string;
  requestTypeId: number;
  benefitType: 'TERCERA_EDAD' | 'DISCAPACIDAD';
  connectionId: string | null;
  clientId: string;
  clientName: string | null;
  personType: string;
  status: string;
  channel: string;
  address: string;
  cadastralKey: string | null;
  analystId: string | null;
  rejectionReason: string | null;
  conadisCard: string | null;
  disabilityPercentage: number | null;
  expirationDate: string | null;
  observation: string | null;
  additionalData: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
  documents: BenefitDocumentModel[];
  statusHistory: BenefitStatusHistoryItem[];
  stepper: BenefitStepperItem[];
  appliedBenefit: BenefitRecordModel | null;
}
