import { SuspensionDocumentModel } from './suspension-document.model';

export interface SuspensionStatusHistoryItem {
  historyId: string;
  previousStatus: string | null;
  newStatus: string;
  actionUserId: string | null;
  comment: string | null;
  changedAt: Date;
}

export interface SuspensionStepperItem {
  stepOrder: number;
  statusCode: string;
  label: string;
  description: string | null;
  isInitial: boolean;
  isTerminal: boolean;
  color: string | null;
  icon: string | null;
}

export class SuspensionRequestModel {
  constructor(
    public readonly requestId: string,
    public readonly requestNumber: string,
    public readonly requestTypeId: number,
    public readonly connectionId: string | null,
    public readonly clientId: string,
    public readonly clientName: string | null,
    public readonly personType: string,
    public readonly suspensionType: 'TEMPORAL' | 'DEFINITIVA',
    public readonly reason: string | null,
    public readonly status: string,
    public readonly channel: string,
    public readonly address: string,
    public readonly cadastralKey: string | null,
    public readonly analystId: string | null,
    public readonly rejectionReason: string | null,
    public readonly additionalData: Record<string, unknown>,
    public readonly createdAt: Date,
    public readonly updatedAt: Date,
    public readonly documents: SuspensionDocumentModel[] = [],
    public readonly statusHistory: SuspensionStatusHistoryItem[] = [],
    public readonly stepper: SuspensionStepperItem[] = [],
  ) {}
}
