import {
  BenefitChannelEnum,
  BenefitDocumentValidationDecisionEnum,
  BenefitPersonTypeEnum,
  BenefitTypeEnum,
} from '../../../domain/enums/benefit-process.enums';

export interface GetBenefitRequirementsDto {
  benefitType?: BenefitTypeEnum | 'TERCERA_EDAD' | 'DISCAPACIDAD';
}

export interface SubmitBenefitRequestDto {
  connectionId: string;
  userId: string;
  /** Cédula/RUC del ciudadano si el origen es portal de clientes (`user_type === 'customer'`). */
  requesterClientId?: string;
  /** Cédula del beneficiario (si omite, toma el titular de la acometida). */
  beneficiaryClientId?: string;
  benefitType: BenefitTypeEnum | 'TERCERA_EDAD' | 'DISCAPACIDAD';
  personType?: BenefitPersonTypeEnum;
  address?: string;
  cadastralKey?: string;
  channelCode?: BenefitChannelEnum;
  conadisCard?: string;
  disabilityPercentage?: number | null;
  expirationDate?: string | null;
  observation?: string;
  additionalData?: Record<string, unknown>;
  documentIds?: string[];
  uploadedDocumentCodes?: string[];
}

export interface ValidateBenefitDocumentDecisionDto {
  documentId: string;
  validationStatus: BenefitDocumentValidationDecisionEnum | 'APROBADO' | 'RECHAZADO';
  observation?: string;
}

export interface ValidateBenefitDocumentsDto {
  requestId: string;
  validatorId: string;
  decisions: ValidateBenefitDocumentDecisionDto[];
  generalComment?: string;
}

export interface ResubmitBenefitDocumentItemDto {
  replacedDocumentId?: string | null;
  newDocumentId: string;
}

export interface ResubmitBenefitDocumentsDto {
  requestId: string;
  userId: string;
  requesterClientId?: string;
  replacements: ResubmitBenefitDocumentItemDto[];
  observation?: string;
}

export interface AdvanceBenefitStatusDto {
  requestId: string;
  targetStatus: string;
  userId: string;
  comment: string;
  rejectionReason?: string;
  conadisCard?: string;
  disabilityPercentage?: number | null;
  expirationDate?: string | null;
  extraData?: Record<string, unknown>;
}

export interface ExecuteDirectBenefitDto {
  connectionId: string;
  beneficiaryClientId?: string;
  benefitType: BenefitTypeEnum | 'TERCERA_EDAD' | 'DISCAPACIDAD';
  userId: string;
  resolutionNumber?: string;
  conadisCard?: string;
  disabilityPercentage?: number | null;
  startDate?: string;
  expirationDate?: string;
  requestId?: string;
  documentId?: string;
}

export interface RevokeBenefitDto {
  benefitId: string;
  terminationReason: string;
  userId: string;
}

export interface ListBenefitRequestsDto {
  status?: string;
  benefitType?: string;
  connectionId?: string;
  clientId?: string;
  analystId?: string;
  limit?: number;
  offset?: number;
}

export interface ListBenefitRecordsDto {
  connectionId?: string;
  clientId?: string;
  benefitType?: string;
  status?: string;
  limit?: number;
  offset?: number;
}
