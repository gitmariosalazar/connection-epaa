export class SignContractDto {
  contractId!: string;
  signatureStatus!:
    | 'FIRMADO_USUARIO'
    | 'FIRMADO_CLIENTE'
    | 'FIRMADO_EPAA'
    | 'COMPLETO';
  /** Legacy single-document signed URL (optional when water/sewer signed URLs are provided) */
  signedContractUrl?: string | null;
  /** Signed Contrato de Agua Potable (EPAA-AA-FCO-07) URL */
  waterSignedContractUrl?: string | null;
  /** Signed Contrato de Canalización (EPAA-AA-FCO-08) URL */
  sewerSignedContractUrl?: string | null;
  userId!: string;
}
