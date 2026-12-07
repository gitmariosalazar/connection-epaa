import { Injectable } from '@nestjs/common';
import { IDatabaseClient } from '../../../../../../shared/connections/database/abstract/abstract.database';
import { InstallationServiceType } from '../../../../domain/enums/installation-report.enums';
import { InstallationReportModel } from '../../../../domain/schemas/models/InstallationReportModel';
import { InstallationReportRowMapper } from '../../../adapters/installation-report-row.mapper';
import { SqlSewerInstallationDetailRow } from '../../../interfaces/sql/sql-result';
import {
  IInstallationDetailPersistenceStrategy,
  PersistedInstallationDetails,
} from './installation-detail-persistence.strategy.interface';

@Injectable()
export class SewerInstallationDetailPersistenceStrategy implements IInstallationDetailPersistenceStrategy {
  public readonly serviceType = InstallationServiceType.ALCANTARILLADO;

  async upsertDetail(
    client: IDatabaseClient,
    reportId: string,
    report: InstallationReportModel,
  ): Promise<PersistedInstallationDetails> {
    const detail = report.sewerDetail;
    if (!detail) {
      await this.deleteDetail(client, reportId);
      return { waterDetail: null, sewerDetail: null };
    }

    const rows = await client.query<SqlSewerInstallationDetailRow>(
      `INSERT INTO acometidas.informe_instalacion_alcantarillado (
         id_informe,
         tipo_servicio,
         tipo_sistema,
         diametro_tuberia,
         material_tuberia,
         longitud_acometida_m,
         profundidad_empalme_m,
         tipo_empalme,
         tiene_caja_revision,
         dimension_caja_revision,
         material_tapa_caja,
         tipo_calzada_intervenida,
         requiere_reposicion,
         geom_caja_revision,
         geom_punto_empalme
       ) VALUES (
         $1::uuid,
         $2::varchar,
         $3::varchar,
         $4::varchar,
         $5::varchar,
         $6::numeric,
         $7::numeric,
         $8::varchar,
         $9::boolean,
         $10::varchar,
         $11::varchar,
         $12::varchar,
         $13::boolean,
         CASE WHEN NULLIF($14::text, '') IS NULL THEN NULL ELSE ST_GeomFromText($14::text, 4326) END,
         CASE WHEN NULLIF($15::text, '') IS NULL THEN NULL ELSE ST_GeomFromText($15::text, 4326) END
       )
       ON CONFLICT (id_informe) DO UPDATE SET
         tipo_sistema = EXCLUDED.tipo_sistema,
         diametro_tuberia = EXCLUDED.diametro_tuberia,
         material_tuberia = EXCLUDED.material_tuberia,
         longitud_acometida_m = EXCLUDED.longitud_acometida_m,
         profundidad_empalme_m = EXCLUDED.profundidad_empalme_m,
         tipo_empalme = EXCLUDED.tipo_empalme,
         tiene_caja_revision = EXCLUDED.tiene_caja_revision,
         dimension_caja_revision = EXCLUDED.dimension_caja_revision,
         material_tapa_caja = EXCLUDED.material_tapa_caja,
         tipo_calzada_intervenida = EXCLUDED.tipo_calzada_intervenida,
         requiere_reposicion = EXCLUDED.requiere_reposicion,
         geom_caja_revision = EXCLUDED.geom_caja_revision,
         geom_punto_empalme = EXCLUDED.geom_punto_empalme,
         updated_at = NOW()
       RETURNING
         id_informe,
         tipo_servicio,
         tipo_sistema,
         diametro_tuberia,
         material_tuberia,
         longitud_acometida_m,
         profundidad_empalme_m,
         tipo_empalme,
         tiene_caja_revision,
         dimension_caja_revision,
         material_tapa_caja,
         tipo_calzada_intervenida,
         requiere_reposicion,
         ST_AsText(geom_caja_revision) AS geom_caja_revision,
         ST_AsText(geom_punto_empalme) AS geom_punto_empalme,
         created_at,
         updated_at`,
      [
        reportId,
        InstallationServiceType.ALCANTARILLADO,
        detail.systemType,
        detail.pipeDiameter,
        detail.pipeMaterial,
        detail.connectionLengthMeters,
        detail.junctionDepthMeters,
        detail.junctionType,
        detail.hasInspectionBox,
        detail.inspectionBoxDimension,
        detail.boxCoverMaterial,
        detail.intervenedSurfaceType,
        detail.requiresSurfaceRestoration,
        detail.geomInspectionBox,
        detail.geomJunctionPoint,
      ],
    );

    return {
      waterDetail: null,
      sewerDetail:
        rows.length > 0
          ? InstallationReportRowMapper.mapSewerDetailRow(rows[0])
          : null,
    };
  }

  async deleteDetail(client: IDatabaseClient, reportId: string): Promise<void> {
    await client.query(
      `DELETE FROM acometidas.informe_instalacion_alcantarillado WHERE id_informe = $1::uuid`,
      [reportId],
    );
  }
}
