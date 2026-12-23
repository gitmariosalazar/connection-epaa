import { Injectable } from '@nestjs/common';
import { DatabaseAbstract } from '../../../../../../shared/connections/database/abstract/abstract.database';
import { CLIENT_RECIPIENT_BY_SOLICITUD_SQL } from '../../../../../../shared/persistence/client-recipient.query';
import {
  AttachGeneratedContractDocumentsParams,
  InterfaceContractsRepository,
  PersistSignContractParams,
  RejectContractSignatureParams,
} from '../../../../domain/contracts/contracts.interface.repository';
import {
  ContractSignatureStatus,
  isContractSignatureStatus,
} from '../../../../domain/enums/contract.enums';
import { ContractNumberPolicy } from '../../../../domain/policies/contract-number.policy';
import { ContractModel } from '../../../../domain/schemas/models/ContractModel';
import { ContractRowMapper } from '../../../adapters/contract-row.mapper';
import {
  SqlContractRow,
  SqlContractSequenceRow,
} from '../../../interfaces/sql/contract.sql.result';

const CONTRACT_RETURNING_COLUMNS = `
  id_contrato AS contract_id,
  id_solicitud AS solicitud_id,
  numero_contrato AS contract_number,
  id_tarifa AS tariff_id,
  costo_materiales AS material_cost,
  costo_mano_obra AS labor_cost,
  tasa_conexion AS connection_fee,
  valor_total AS total_value,
  estado_firma AS signature_status,
  url_contrato_firmado AS signed_contract_url,
  url_contrato_agua_generado AS water_generated_contract_url,
  url_contrato_canalizacion_generado AS sewer_generated_contract_url,
  url_contrato_agua_firmado AS water_signed_contract_url,
  url_contrato_canalizacion_firmado AS sewer_signed_contract_url,
  fecha_firma_usuario AS client_signed_at,
  fecha_firma_epaa AS epaa_signed_at,
  observacion_firma AS signature_observation,
  id_generador AS generator_id,
  created_at,
  updated_at
`;

@Injectable()
export class ContractsPostgreSQLPersistence implements InterfaceContractsRepository {
  constructor(private readonly databaseService: DatabaseAbstract) {}

  async generateNextContractNumber(): Promise<string> {
    const rows = await this.databaseService.query<SqlContractSequenceRow>(
      `SELECT nextval('acometidas.seq_contrato_servicio_numero') AS seq_val`,
    );
    const seqVal = Number(rows[0]?.seq_val ?? 1);
    return ContractNumberPolicy.format(seqVal);
  }

  async generateContract(
    contract: ContractModel,
  ): Promise<ContractModel | null> {
    const result = await this.databaseService.query<SqlContractRow>(
      `INSERT INTO acometidas.contrato_servicio (
         id_solicitud,
         numero_contrato,
         id_tarifa,
         costo_materiales,
         costo_mano_obra,
         tasa_conexion,
         url_contrato_agua_generado,
         url_contrato_canalizacion_generado,
         id_generador
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING ${CONTRACT_RETURNING_COLUMNS}`,
      [
        contract.solicitudId,
        contract.contractNumber,
        contract.tariffId,
        contract.materialCost,
        contract.laborCost,
        contract.connectionFee,
        contract.waterGeneratedContractUrl,
        contract.sewerGeneratedContractUrl,
        contract.generatorId,
      ],
    );
    if (result.length === 0) return null;
    return ContractRowMapper.toModel(result[0]);
  }

  async attachGeneratedContractDocuments(
    params: AttachGeneratedContractDocumentsParams,
  ): Promise<ContractModel | null> {
    const result = await this.databaseService.query<SqlContractRow>(
      `UPDATE acometidas.contrato_servicio
       SET
         url_contrato_agua_generado = COALESCE($1, url_contrato_agua_generado),
         url_contrato_canalizacion_generado = COALESCE($2, url_contrato_canalizacion_generado),
         updated_at = NOW()
       WHERE id_contrato = $3::uuid
         AND COALESCE(is_deleted, FALSE) = FALSE
       RETURNING ${CONTRACT_RETURNING_COLUMNS}`,
      [
        params.waterGeneratedContractUrl ?? null,
        params.sewerGeneratedContractUrl ?? null,
        params.contractId,
      ],
    );
    if (result.length === 0) return null;
    return ContractRowMapper.toModel(result[0]);
  }

  async getContractById(contractId: string): Promise<ContractModel | null> {
    const result = await this.databaseService.query<SqlContractRow>(
      `SELECT ${CONTRACT_RETURNING_COLUMNS}
       FROM acometidas.contrato_servicio
       WHERE id_contrato = $1::uuid
         AND COALESCE(is_deleted, FALSE) = FALSE
       LIMIT 1`,
      [contractId],
    );
    if (result.length === 0) return null;
    return ContractRowMapper.toModel(result[0]);
  }

  async getContractBySolicitudId(
    solicitudId: string,
  ): Promise<ContractModel | null> {
    const result = await this.databaseService.query<SqlContractRow>(
      `SELECT ${CONTRACT_RETURNING_COLUMNS}
       FROM acometidas.contrato_servicio
       WHERE id_solicitud = $1::uuid
         AND COALESCE(is_deleted, FALSE) = FALSE
       ORDER BY created_at DESC
       LIMIT 1`,
      [solicitudId],
    );
    if (result.length === 0) return null;
    return ContractRowMapper.toModel(result[0]);
  }

  async signContract(params: PersistSignContractParams): Promise<{
    solicitudId: string;
    signatureStatus: ContractSignatureStatus;
  } | null> {
    const result = await this.databaseService.query<{
      id_solicitud: string;
      estado_firma: string;
    }>(
      `UPDATE acometidas.contrato_servicio
       SET
         estado_firma = $1,
         url_contrato_firmado = COALESCE($2, url_contrato_firmado),
         url_contrato_agua_firmado = COALESCE($3, url_contrato_agua_firmado),
         url_contrato_canalizacion_firmado = COALESCE($4, url_contrato_canalizacion_firmado),
         fecha_firma_usuario = CASE
           WHEN $5::boolean THEN COALESCE(fecha_firma_usuario, NOW())
           ELSE fecha_firma_usuario
         END,
         fecha_firma_epaa = CASE
           WHEN $6::boolean THEN COALESCE(fecha_firma_epaa, NOW())
           ELSE fecha_firma_epaa
         END,
         observacion_firma = NULL,
         updated_at = NOW()
       WHERE id_contrato = $7::uuid
         AND COALESCE(is_deleted, FALSE) = FALSE
       RETURNING id_solicitud, estado_firma`,
      [
        params.signatureStatus,
        params.signedContractUrl,
        params.waterSignedContractUrl ?? null,
        params.sewerSignedContractUrl ?? null,
        params.stampClientSignedAt,
        params.stampEpaaSignedAt,
        params.contractId,
      ],
    );

    if (result.length === 0) return null;
    const status = isContractSignatureStatus(result[0].estado_firma)
      ? result[0].estado_firma
      : params.signatureStatus;

    return {
      solicitudId: result[0].id_solicitud,
      signatureStatus: status,
    };
  }

  async rejectContractSignature(
    params: RejectContractSignatureParams,
  ): Promise<{
    solicitudId: string;
    contractNumber: string;
    signatureStatus: ContractSignatureStatus;
  } | null> {
    const result = await this.databaseService.query<{
      id_solicitud: string;
      numero_contrato: string;
      estado_firma: string;
    }>(
      `UPDATE acometidas.contrato_servicio
       SET
         estado_firma = 'PENDIENTE',
         observacion_firma = $1,
         fecha_firma_usuario = NULL,
         updated_at = NOW()
       WHERE id_contrato = $2::uuid
         AND COALESCE(is_deleted, FALSE) = FALSE
       RETURNING id_solicitud, numero_contrato, estado_firma`,
      [params.reason, params.contractId],
    );

    if (result.length === 0) return null;
    const status = isContractSignatureStatus(result[0].estado_firma)
      ? result[0].estado_firma
      : ContractSignatureStatus.PENDIENTE;

    return {
      solicitudId: result[0].id_solicitud,
      contractNumber: result[0].numero_contrato,
      signatureStatus: status,
    };
  }

  async recordContractObservationHistory(
    solicitudId: string,
    reviewerId: string,
    comment: string,
  ): Promise<void> {
    await this.databaseService.query(
      `INSERT INTO tramites.solicitud_historial (
         id_solicitud,
         estado_anterior,
         estado_nuevo,
         id_usuario_accion,
         comentario,
         datos_extra,
         fecha_cambio
       ) VALUES (
         $1::uuid,
         'CONTRATO_GENERADO',
         'CONTRATO_GENERADO',
         $2::uuid,
         $3::text,
         jsonb_build_object('accion', 'OBSERVACION_FIRMA_CONTRATO'),
         NOW()
       )`,
      [solicitudId, reviewerId, comment],
    );
  }

  async changeRequestStatus(
    solicitudId: string,
    newStatus: string,
    userId: string,
    comment: string,
  ): Promise<void> {
    await this.databaseService.query(
      `SELECT tramites.fn_cambiar_estado_solicitud($1, $2, $3, $4)`,
      [solicitudId, newStatus, userId, comment],
    );
  }

  async getClientIdBySolicitud(solicitudId: string): Promise<string | null> {
    const result = await this.databaseService.query<{ user_id: string }>(
      CLIENT_RECIPIENT_BY_SOLICITUD_SQL,
      [solicitudId],
    );
    return result.length > 0 ? result[0].user_id : null;
  }
}
