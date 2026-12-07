import { BenefitRecordModel } from './benefit-record.model';

export interface BenefitConnectionStatusModel {
  connectionId: string;
  cadastralKey: string;
  propertyCadastralKey: string | null;
  sector: number;
  account: number;
  meterNumber: string | null;
  address: string | null;
  clientId: string;
  clientName: string;
  currentStateId: number;
  currentStateName: string;
  isServiceActive: boolean;
  activeBenefit: BenefitRecordModel | null;
  clientActiveBenefitOtherConnection: BenefitRecordModel | null;
  activeRequestNumber: string | null;
  canApplyTerceraEdad: boolean;
  canApplyDiscapacidad: boolean;
}
