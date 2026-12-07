import { Injectable } from '@nestjs/common';
import { IDatabaseClient } from '../../../../../../shared/connections/database/abstract/abstract.database';
import { InstallationServiceType } from '../../../../domain/enums/installation-report.enums';
import { InstallationReportModel } from '../../../../domain/schemas/models/InstallationReportModel';
import { InstallationReportRowMapper } from '../../../adapters/installation-report-row.mapper';
import { SqlWaterInstallationDetailRow } from '../../../interfaces/sql/sql-result';
import {
  IInstallationDetailPersistenceStrategy,
  PersistedInstallationDetails,
} from './installation-detail-persistence.strategy.interface';

@Injectable()
export class WaterInstallationDetailPersistenceStrategy implements IInstallationDetailPersistenceStrategy {
  public readonly serviceType = InstallationServiceType.AGUA_POTABLE;

  async upsertDetail(
    client: IDatabaseClient,
    reportId: string,
    report: InstallationReportModel,
  ): Promise<PersistedInstallationDetails> {
    const detail = report.waterDetail;
    if (!detail) {
      await this.deleteDetail(client, reportId);
      return { waterDetail: null, sewerDetail: null };
    }

    const rows = await client.query<SqlWaterInstallationDetailRow>(
      `INSERT INTO acometidas.informe_instalacion_agua (
         id_informe,
         tipo_servicio,
         numero_medidor,
         marca_medidor,
         modelo_medidor,
         lectura_inicial,
         sello_seguridad,
         diametro_conexion,
         presion_red_psi,
         ubicacion_medidor,
         geom_medidor
       ) VALUES (
         $1::uuid,
         $2::varchar,
         $3::varchar,
         $4::varchar,
         $5::varchar,
         $6::numeric,
         $7::varchar,
         $8::varchar,
         $9::numeric,
         $10::varchar,
         CASE WHEN NULLIF($11::text, '') IS NULL THEN NULL ELSE ST_GeomFromText($11::text, 4326) END
       )
       ON CONFLICT (id_informe) DO UPDATE SET
         numero_medidor = EXCLUDED.numero_medidor,
         marca_medidor = EXCLUDED.marca_medidor,
         modelo_medidor = EXCLUDED.modelo_medidor,
         lectura_inicial = EXCLUDED.lectura_inicial,
         sello_seguridad = EXCLUDED.sello_seguridad,
         diametro_conexion = EXCLUDED.diametro_conexion,
         presion_red_psi = EXCLUDED.presion_red_psi,
         ubicacion_medidor = EXCLUDED.ubicacion_medidor,
         geom_medidor = EXCLUDED.geom_medidor,
         updated_at = NOW()
       RETURNING
         id_informe,
         tipo_servicio,
         numero_medidor,
         marca_medidor,
         modelo_medidor,
         lectura_inicial,
         sello_seguridad,
         diametro_conexion,
         presion_red_psi,
         ubicacion_medidor,
         ST_AsText(geom_medidor) AS geom_medidor,
         created_at,
         updated_at`,
      [
        reportId,
        InstallationServiceType.AGUA_POTABLE,
        detail.meterNumber,
        detail.meterBrand,
        detail.meterModel,
        detail.initialReading,
        detail.securitySeal,
        detail.connectionDiameter,
        detail.networkPressurePsi,
        detail.meterLocation,
        detail.geomMeter,
      ],
    );

    return {
      waterDetail:
        rows.length > 0
          ? InstallationReportRowMapper.mapWaterDetailRow(rows[0])
          : null,
      sewerDetail: null,
    };
  }

  async deleteDetail(client: IDatabaseClient, reportId: string): Promise<void> {
    await client.query(
      `DELETE FROM acometidas.informe_instalacion_agua WHERE id_informe = $1::uuid`,
      [reportId],
    );
  }
}
