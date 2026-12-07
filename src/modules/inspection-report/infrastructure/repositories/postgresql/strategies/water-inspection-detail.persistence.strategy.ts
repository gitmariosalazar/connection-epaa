import { Injectable } from '@nestjs/common';
import { IDatabaseClient } from '../../../../../../shared/connections/database/abstract/abstract.database';
import { InspectionServiceType } from '../../../../domain/enums/inspection-report.enums';
import { InspectionReportModel } from '../../../../domain/schemas/models/InspectionReportModel';
import { InspectionReportRowMapper } from '../../../adapters/inspection-report-row.mapper';
import { SqlWaterInspectionDetailRow } from '../../../interfaces/sql/sql-result';
import {
  IInspectionDetailPersistenceStrategy,
  PersistedInspectionDetails,
} from './inspection-detail-persistence.strategy.interface';

@Injectable()
export class WaterInspectionDetailPersistenceStrategy implements IInspectionDetailPersistenceStrategy {
  public readonly serviceType = InspectionServiceType.AGUA_POTABLE;

  async upsertDetail(
    client: IDatabaseClient,
    reportId: string,
    report: InspectionReportModel,
  ): Promise<PersistedInspectionDetails> {
    const detail = report.waterDetail;
    if (!detail) {
      await this.deleteDetail(client, reportId);
      return { waterDetail: null, sewerDetail: null };
    }

    const rows = await client.query<SqlWaterInspectionDetailRow>(
      `INSERT INTO acometidas.informe_inspeccion_agua (
         id_informe,
         tipo_servicio,
         diametro_conexion,
         material_red_matriz,
         presion_estimada_psi
       ) VALUES (
         $1::uuid,
         $2::varchar,
         $3::varchar,
         $4::varchar,
         $5::numeric
       )
       ON CONFLICT (id_informe) DO UPDATE SET
         diametro_conexion = EXCLUDED.diametro_conexion,
         material_red_matriz = EXCLUDED.material_red_matriz,
         presion_estimada_psi = EXCLUDED.presion_estimada_psi,
         updated_at = NOW()
       RETURNING
         id_informe,
         tipo_servicio,
         diametro_conexion,
         material_red_matriz,
         presion_estimada_psi,
         created_at,
         updated_at`,
      [
        reportId,
        InspectionServiceType.AGUA_POTABLE,
        detail.connectionDiameter,
        detail.waterMainMaterial,
        detail.estimatedPressurePsi,
      ],
    );

    return {
      waterDetail:
        rows.length > 0
          ? InspectionReportRowMapper.mapWaterDetailRow(rows[0])
          : null,
      sewerDetail: null,
    };
  }

  async deleteDetail(client: IDatabaseClient, reportId: string): Promise<void> {
    await client.query(
      `DELETE FROM acometidas.informe_inspeccion_agua WHERE id_informe = $1::uuid`,
      [reportId],
    );
  }
}
