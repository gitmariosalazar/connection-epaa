import { ContractModel } from '../../domain/schemas/models/ContractModel';
import {
  SqlContractNumeric,
  SqlContractRow,
} from '../interfaces/sql/contract.sql.result';

export class ContractRowMapper {
  private static toNumber(value: SqlContractNumeric, fallback = 0): number {
    if (value === null || value === undefined || value === '') return fallback;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  private static toNullableInt(value: number | string | null): number | null {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  static toModel(row: SqlContractRow): ContractModel {
    return new ContractModel({
      contractId: row.contract_id,
      solicitudId: row.solicitud_id,
      contractNumber: row.contract_number,
      tariffId: ContractRowMapper.toNullableInt(row.tariff_id),
      materialCost: ContractRowMapper.toNumber(row.material_cost, 0),
      laborCost: ContractRowMapper.toNumber(row.labor_cost, 0),
      connectionFee: ContractRowMapper.toNumber(row.connection_fee, 0),
      totalValue: ContractRowMapper.toNumber(row.total_value, 0),
      signatureStatus: row.signature_status,
      signedContractUrl: row.signed_contract_url ?? null,
      waterGeneratedContractUrl: row.water_generated_contract_url ?? null,
      sewerGeneratedContractUrl: row.sewer_generated_contract_url ?? null,
      waterSignedContractUrl: row.water_signed_contract_url ?? null,
      sewerSignedContractUrl: row.sewer_signed_contract_url ?? null,
      clientSignedAt: row.client_signed_at ?? null,
      epaaSignedAt: row.epaa_signed_at ?? null,
      signatureObservation: row.signature_observation ?? null,
      generatorId: row.generator_id ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }
}
