import { OwnerChangeStatusEnum } from '../../../domain/enums/owner-process.enums';

export interface AdvanceOwnerChangeStatusRequestDto {
  requestId: string;
  targetStatus: OwnerChangeStatusEnum;
  userId: string;
  comment: string;
  rejectionReason?: string;
  cutoffReading?: number | null;
  supportDocument?: string;
  paymentReference?: string;
  extraData?: Record<string, unknown>;
}
