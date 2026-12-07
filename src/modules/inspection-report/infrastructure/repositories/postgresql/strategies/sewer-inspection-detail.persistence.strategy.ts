import { Injectable } from '@nestjs/common';
import { IDatabaseClient } from '../../../../../../shared/connections/database/abstract/abstract.database';
import { InspectionServiceType } from '../../../../domain/enums/inspection-report.enums';
import { InspectionReportModel } from '../../../../domain/schemas/models/InspectionReportModel';
import { InspectionReportRowMapper } from '../../../adapters/inspection-report-row.mapper';
import { SqlSewerInspectionDetailRow } from '../../../interfaces/sql/sql-result';
import {
  IInspectionDetailPersistenceStrategy,
  PersistedInspectionDetails,
} from './inspection-detail-persistence.strategy.interface';

@Injectable()
export class SewerInspectionDetailPersistenceStrategy implements IInspectionDetailPersistenceStrategy {
  public readonly serviceType = InspectionServiceType.ALCANTARILLADO;

  async upsertDetail(
    client: IDatabaseClient,
    reportId: string,
    report: InspectionReportModel,
  ): Promise<PersistedInspectionDetails> {
    const detail = report.sewerDetail;
    if (!detail) {
      await this.deleteDetail(client, reportId);
      return { waterDetail: null, sewerDetail: null };
    }

    const rows = await client.query<SqlSewerInspectionDetailRow>(
      `INSERT INTO acometidas.informe_inspeccion_alcantarillado (
         id_informe,
         tipo_servicio,
         tipo_sistema,
         diametro_tuberia,
         profundidad_colector_m,
         descarga_por_gravedad,
         requiere_caja_revision,
         material_colector_matriz
       ) VALUES (
         $1::uuid,
         $2::varchar,
         $3::varchar,
         $4::varchar,
         $5::numeric,
         $6::boolean,
         $7::boolean,
         $8::varchar
       )
       ON CONFLICT (id_informe) DO UPDATE SET
         tipo_sistema = EXCLUDED.tipo_sistema,
         diametro_tuberia = EXCLUDED.diametro_tuberia,
         profundidad_colector_m = EXCLUDED.profundidad_colector_m,
         descarga_por_gravedad = EXCLUDED.descarga_por_gravedad,
         requiere_caja_revision = EXCLUDED.requiere_caja_revision,
         material_colector_matriz = EXCLUDED.material_colector_matriz,
         updated_at = NOW()
       RETURNING
         id_informe,
         tipo_servicio,
         tipo_sistema,
         diametro_tuberia,
         profundidad_colector_m,
         descarga_por_gravedad,
         requiere_caja_revision,
         material_colector_matriz,
         created_at,
         updated_at`,
      [
        reportId,
        InspectionServiceType.ALCANTARILLADO,
        detail.systemType,
        detail.pipeDiameter,
        detail.collectorDepthMeters,
        detail.gravityDischarge,
        detail.requiresInspectionBox,
        detail.collectorMainMaterial,
      ],
    );

    return {
      waterDetail: null,
      sewerDetail:
        rows.length > 0
          ? InspectionReportRowMapper.mapSewerDetailRow(rows[0])
          : null,
    };
  }

  async deleteDetail(client: IDatabaseClient, reportId: string): Promise<void> {
    await client.query(
      `DELETE FROM acometidas.informe_inspeccion_alcantarillado WHERE id_informe = $1::uuid`,
      [reportId],
    );
  }
}
