export interface BenefitRecordModel {
  benefitId: string;
  connectionId: string;
  clientId: string;
  clientName: string;
  benefitTypeId: number;
  benefitTypeCode: 'TERCERA_EDAD' | 'DISCAPACIDAD';
  benefitTypeName: string;
  chargeConceptId: number;
  benefitGroup: string;
  isAccumulable: boolean;
  resolutionNumber: string | null;
  conadisCard: string | null;
  disabilityPercentage: number | null;
  startDate: Date;
  expirationDate: Date | null;
  endDate: Date | null;
  terminationReason: string | null;
  status: string;
  requestId: string | null;
  requestNumber: string | null;
  supportDocumentId: string | null;
  supportDocumentName: string | null;
  supportDocumentStoragePath: string | null;
  createdAt: Date;
  updatedAt: Date;
}
