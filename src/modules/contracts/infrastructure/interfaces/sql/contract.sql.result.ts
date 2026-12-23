export type SqlContractNumeric = number | string | null;

export interface SqlContractSequenceRow {
  seq_val: string | number;
}

export interface SqlContractRow {
  contract_id: string;
  solicitud_id: string;
  contract_number: string;
  tariff_id: number | string | null;
  material_cost: SqlContractNumeric;
  labor_cost: SqlContractNumeric;
  connection_fee: SqlContractNumeric;
  total_value: SqlContractNumeric;
  signature_status: string;
  signed_contract_url: string | null;
  water_generated_contract_url: string | null;
  sewer_generated_contract_url: string | null;
  water_signed_contract_url: string | null;
  sewer_signed_contract_url: string | null;
  client_signed_at: Date | null;
  epaa_signed_at: Date | null;
  signature_observation?: string | null;
  generator_id: string | null;
  created_at?: Date;
  updated_at?: Date;
}
