import {
  OwnerChangeChannelEnum,
  OwnerPersonTypeEnum,
} from '../../../domain/enums/owner-process.enums';

export interface SubmitOwnerChangeRequestDto {
  connectionId: string;
  newClientId: string;
  userId: string;
  /**
   * Cédula/RUC del cliente autenticado cuando el origen es el portal de clientes (`user_type === 'customer'`).
   * Si está presente, el dominio exige que coincida con el titular actual de la acometida.
   */
  requesterClientId?: string;
  personType: OwnerPersonTypeEnum;
  address?: string;
  cadastralKey?: string;
  channelCode?: OwnerChangeChannelEnum;
  supportDocument?: string;
  cutoffReading?: number | null;
  observation?: string;
  additionalData?: Record<string, unknown>;
  /** UUIDs de documentos previamente cargados en documents.documento */
  documentIds?: string[];
  /** Códigos de tipo de documento cargados (para validación de requisitos) */
  uploadedDocumentCodes?: string[];
}
