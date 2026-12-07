import { OwnerDocumentModel } from './owner-document.model';

export interface OwnerRequestStatusHistoryItem {
  historyId: string;
  previousStatus: string | null;
  newStatus: string;
  actionUserId: string | null;
  comment: string | null;
  changedAt: Date;
}

export interface OwnerRequestStepperItem {
  stepOrder: number;
  statusCode: string;
  label: string;
  description: string | null;
  isInitial: boolean;
  isTerminal: boolean;
  color: string | null;
  icon: string | null;
}

/**
 * Modelo de dominio puro para una solicitud de Cambio de Propietario (`tramites.solicitud` tipo 3).
 */
export class OwnerChangeRequestModel {
  constructor(
    public readonly requestId: string,
    public readonly requestNumber: string,
    public readonly requestTypeId: number,
    public readonly connectionId: string | null,
    public readonly newClientId: string,
    public readonly newClientName: string | null,
    public readonly previousClientId: string | null,
    public readonly previousClientName: string | null,
    public readonly personType: string,
    public readonly address: string,
    public readonly cadastralKey: string | null,
    public readonly status: string,
    public readonly analystId: string | null,
    public readonly channelCode: string | null,
    public readonly rejectionReason: string | null,
    public readonly additionalData: Record<string, unknown>,
    public readonly createdAt: Date,
    public readonly updatedAt: Date,
    public readonly documents: OwnerDocumentModel[] = [],
    public readonly statusHistory: OwnerRequestStatusHistoryItem[] = [],
    public readonly stepper: OwnerRequestStepperItem[] = [],
  ) {}
}
