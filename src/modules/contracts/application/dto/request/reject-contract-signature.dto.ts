/**
 * DTO de Aplicación — Fase 11: Observar / devolver firma del cliente en contrato
 *
 * Permite a EPAA-AA devolver los contratos firmados cargados por el cliente
 * (por ejemplo: firma ilegible, documento incompleto o archivo erróneo) sin
 * retroceder el estado principal de la solicitud (`CONTRATO_GENERADO`).
 */
export class RejectContractSignatureDto {
  contractId: string;
  reason: string;
  reviewerId: string;
}
