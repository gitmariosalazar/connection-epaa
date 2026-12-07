import { OwnerDocumentValidationDecisionEnum } from '../../../domain/enums/owner-process.enums';

export interface OwnerDocumentDecisionDto {
  documentId: string;
  validationStatus: OwnerDocumentValidationDecisionEnum | string;
  observation?: string | null;
}

export interface ValidateOwnerChangeDocumentsDto {
  requestId: string;
  validatorId: string;
  decisions: OwnerDocumentDecisionDto[];
  generalComment?: string | null;
}
