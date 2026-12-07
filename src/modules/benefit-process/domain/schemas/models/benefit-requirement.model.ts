export interface BenefitRequirementModel {
  requirementId: string;
  requestTypeId: number;
  benefitType: 'TERCERA_EDAD' | 'DISCAPACIDAD';
  documentTypeId: number;
  documentTypeCode: string;
  documentTypeName: string;
  description: string;
  requirementType: string;
  isMandatory: boolean;
  cost: number;
  note: string | null;
  order: number;
  allowedExtensions: string[];
  maxSizeMb: number;
}
