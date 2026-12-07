import { Inject, Injectable } from '@nestjs/common';
import {
  DatabaseAbstract,
  IDatabaseClient,
} from '../../../../../../shared/connections/database/abstract/abstract.database';
import {
  InterfaceInstallationReportRepository,
  WorkOrderRequestContext,
} from '../../../../domain/contracts/installation-report.interface.repository';
import {
  InstallationServiceType,
  isInstallationServiceType,
} from '../../../../domain/enums/installation-report.enums';
import { InstallationReportResponse } from '../../../../domain/schemas/dto/response/installation-response';
import { InstallationReportModel } from '../../../../domain/schemas/models/InstallationReportModel';
import { InstallationReportRowMapper } from '../../../adapters/installation-report-row.mapper';
import { WorkOrderInstallationViewAdapter } from '../../../adapters/views-adapter';
import {
  SqlExistingReportRow,
  SqlJoinedInstallationReportRow,
  SqlParentInstallationReportRow,
  SqlViewInstallationReport,
  SqlWorkOrderContextRow,
} from '../../../interfaces/sql/sql-result';
import {
  IInstallationDetailPersistenceStrategy,
  INSTALLATION_DETAIL_PERSISTENCE_STRATEGIES,
} from '../strategies/installation-detail-persistence.strategy.interface';

@Injectable()
export class InstallationReportPostgreSQLPersistence implements InterfaceInstallationReportRepository {
  private readonly detailStrategies: ReadonlyMap<
    InstallationServiceType,
    IInstallationDetailPersistenceStrategy
  >;

  constructor(
    private readonly databaseService: DatabaseAbstract,
    @Inject(INSTALLATION_DETAIL_PERSISTENCE_STRATEGIES)
    strategies: readonly IInstallationDetailPersistenceStrategy[],
  ) {
    this.detailStrategies = new Map(
      strategies.map((strategy) => [strategy.serviceType, strategy]),
    );
  }

  async resolveWorkOrderContext(
    workOrderId: string,
  ): Promise<WorkOrderRequestContext | null> {
    const rows = await this.databaseService.query<SqlWorkOrderContextRow>(
      `SELECT
         sot.id_solicitud,
         s.tipo_acometida
       FROM tramites.solicitud_orden_trabajo sot
       LEFT JOIN tramites.solicitud s ON s.id_solicitud = sot.id_solicitud
       WHERE sot.id_orden_trabajo = $1::uuid
       LIMIT 1`,
      [workOrderId],
    );

    if (rows.length === 0) return null;

    return {
      solicitudId: rows[0].id_solicitud,
      connectionType: rows[0].tipo_acometida ?? null,
    };
  }

  async createInstallationReport(
    report: InstallationReportModel,
  ): Promise<InstallationReportModel | null> {
    const strategy = this.detailStrategies.get(report.serviceType);
    if (!strategy) {
      throw new Error(
        `No existe estrategia de persistencia registrada para el servicio '${report.serviceType}'`,
      );
    }

    return await this.databaseService.transaction(
      async (
        client: IDatabaseClient,
      ): Promise<InstallationReportModel | null> => {
        const solicitudId =
          report.solicitudId ??
          (await this.findSolicitudIdByWorkOrder(client, report.workOrderId));

        if (!solicitudId) return null;

        // Si ya existe un informe para la OT y cambió el tipo_servicio, eliminar el detalle previo
        // antes de actualizar el discriminador en el padre (requerido por la FK polimórfica compuesta).
        const existingRows = await client.query<SqlExistingReportRow>(
          `SELECT id_informe, tipo_servicio
           FROM acometidas.informe_instalacion
           WHERE id_orden_trabajo = $1::uuid
           FOR UPDATE`,
          [report.workOrderId],
        );

        if (existingRows.length > 0) {
          const existing = existingRows[0];
          if (
            isInstallationServiceType(existing.tipo_servicio) &&
            existing.tipo_servicio !== report.serviceType
          ) {
            const previousStrategy = this.detailStrategies.get(
              existing.tipo_servicio,
            );
            if (previousStrategy) {
              await previousStrategy.deleteDetail(client, existing.id_informe);
            }
          }
        }

        // Espejo de columnas legacy en cabecera para compatibilidad con vistas y triggers existentes
        const water = report.waterDetail;
        const parentRows = await client.query<SqlParentInstallationReportRow>(
          `INSERT INTO acometidas.informe_instalacion (
             id_orden_trabajo,
             id_solicitud,
             tipo_servicio,
             resultado,
             numero_medidor,
             lectura_inicial,
             sello_seguridad,
             diametro_conexion,
             geom_medidor,
             condiciones_finales,
             observaciones,
             firma_cliente
           ) VALUES (
             $1::uuid,
             $2::uuid,
             $3::varchar,
             $4::text,
             $5::text,
             $6::numeric,
             $7::text,
             $8::text,
             CASE WHEN NULLIF($9::text, '') IS NULL THEN NULL ELSE ST_GeomFromText($9::text, 4326) END,
             $10::text,
             $11::text,
             $12::text
           )
           ON CONFLICT (id_orden_trabajo) DO UPDATE SET
             tipo_servicio = EXCLUDED.tipo_servicio,
             resultado = EXCLUDED.resultado,
             numero_medidor = EXCLUDED.numero_medidor,
             lectura_inicial = EXCLUDED.lectura_inicial,
             sello_seguridad = EXCLUDED.sello_seguridad,
             diametro_conexion = EXCLUDED.diametro_conexion,
             geom_medidor = EXCLUDED.geom_medidor,
             condiciones_finales = EXCLUDED.condiciones_finales,
             observaciones = EXCLUDED.observaciones,
             firma_cliente = EXCLUDED.firma_cliente,
             updated_at = NOW()
           RETURNING
             id_informe,
             id_orden_trabajo,
             id_solicitud,
             tipo_servicio,
             resultado,
             fecha_instalacion,
             condiciones_finales,
             observaciones,
             firma_cliente,
             aprobado,
             id_aprobador,
             fecha_aprobacion,
             created_at,
             updated_at`,
          [
            report.workOrderId,
            solicitudId,
            report.serviceType,
            report.result,
            water?.meterNumber ?? null,
            water?.initialReading ?? null,
            water?.securitySeal ?? null,
            water?.connectionDiameter ?? null,
            water?.geomMeter ?? null,
            report.finalConditions,
            report.observations,
            report.clientSignatureUrl,
          ],
        );

        if (parentRows.length === 0) return null;
        const parentRow = parentRows[0];

        const persistedDetails = await strategy.upsertDetail(
          client,
          parentRow.id_informe,
          report,
        );

        return InstallationReportRowMapper.mapParentWithDetails(
          parentRow,
          persistedDetails.waterDetail,
          persistedDetails.sewerDetail,
        );
      },
    );
  }

  async getReportByWorkOrderId(
    workOrderId: string,
  ): Promise<InstallationReportModel | null> {
    const rows =
      await this.databaseService.query<SqlJoinedInstallationReportRow>(
        `SELECT
         i.id_informe,
         i.id_orden_trabajo,
         i.id_solicitud,
         i.tipo_servicio,
         i.resultado,
         i.fecha_instalacion,
         i.condiciones_finales,
         i.observaciones,
         i.firma_cliente,
         i.aprobado,
         i.id_aprobador,
         i.fecha_aprobacion,
         i.created_at,
         i.updated_at,
         -- Columnas legacy (fallback)
         i.numero_medidor AS legacy_numero_medidor,
         i.lectura_inicial AS legacy_lectura_inicial,
         i.sello_seguridad AS legacy_sello_seguridad,
         i.diametro_conexion AS legacy_diametro_conexion,
         ST_AsText(i.geom_medidor) AS legacy_geom_medidor,
         -- Detalle Agua Potable
         ag.id_informe AS agua_id_informe,
         ag.numero_medidor AS agua_numero_medidor,
         ag.marca_medidor AS agua_marca_medidor,
         ag.modelo_medidor AS agua_modelo_medidor,
         ag.lectura_inicial AS agua_lectura_inicial,
         ag.sello_seguridad AS agua_sello_seguridad,
         ag.diametro_conexion AS agua_diametro_conexion,
         ag.presion_red_psi AS agua_presion_red_psi,
         ag.ubicacion_medidor AS agua_ubicacion_medidor,
         ST_AsText(ag.geom_medidor) AS agua_geom_medidor,
         ag.created_at AS agua_created_at,
         ag.updated_at AS agua_updated_at,
         -- Detalle Alcantarillado
         al.id_informe AS alcant_id_informe,
         al.tipo_sistema AS alcant_tipo_sistema,
         al.diametro_tuberia AS alcant_diametro_tuberia,
         al.material_tuberia AS alcant_material_tuberia,
         al.longitud_acometida_m AS alcant_longitud_acometida_m,
         al.profundidad_empalme_m AS alcant_profundidad_empalme_m,
         al.tipo_empalme AS alcant_tipo_empalme,
         al.tiene_caja_revision AS alcant_tiene_caja_revision,
         al.dimension_caja_revision AS alcant_dimension_caja_revision,
         al.material_tapa_caja AS alcant_material_tapa_caja,
         al.tipo_calzada_intervenida AS alcant_tipo_calzada_intervenida,
         al.requiere_reposicion AS alcant_requiere_reposicion,
         ST_AsText(al.geom_caja_revision) AS alcant_geom_caja_revision,
         ST_AsText(al.geom_punto_empalme) AS alcant_geom_punto_empalme,
         al.created_at AS alcant_created_at,
         al.updated_at AS alcant_updated_at
       FROM acometidas.informe_instalacion i
       LEFT JOIN acometidas.informe_instalacion_agua ag ON ag.id_informe = i.id_informe
       LEFT JOIN acometidas.informe_instalacion_alcantarillado al ON al.id_informe = i.id_informe
       WHERE i.id_orden_trabajo = $1::uuid
       LIMIT 1`,
        [workOrderId],
      );

    if (rows.length === 0) return null;
    return InstallationReportRowMapper.mapJoinedRow(rows[0]);
  }

  async approveInstallationReport(
    reportId: string,
    approved: boolean,
    approverId: string,
  ): Promise<{ solicitudId: string } | null> {
    const result = await this.databaseService.query<{ id_solicitud: string }>(
      `UPDATE acometidas.informe_instalacion
       SET aprobado = $1, id_aprobador = $2,
           fecha_aprobacion = NOW(), updated_at = NOW()
       WHERE id_informe = $3
       RETURNING id_solicitud`,
      [approved, approverId, reportId],
    );
    return result.length > 0 ? { solicitudId: result[0].id_solicitud } : null;
  }

  async changeRequestStatus(
    solicitudId: string,
    newStatus: string,
    userId: string,
    comment: string,
  ): Promise<void> {
    await this.databaseService.query(
      `SELECT tramites.fn_cambiar_estado_solicitud($1::uuid, $2::text, $3::uuid, $4::text, '{}'::jsonb)`,
      [solicitudId, newStatus, userId, comment],
    );
  }

  async closeWorkOrder(
    workOrderId: string,
    completedStatus: string,
    userId: string,
  ): Promise<void> {
    await this.databaseService.transaction(async (client: IDatabaseClient) => {
      const res = await client.query<{ estado: string }>(
        `SELECT estado FROM work_orders.orden_trabajo WHERE id_orden_trabajo = $1`,
        [workOrderId],
      );
      const currentState = res[0]?.estado;

      await client.query(
        `UPDATE work_orders.orden_trabajo
         SET estado = $2, fecha_completada = NOW(), updated_at = NOW()
         WHERE id_orden_trabajo = $1`,
        [workOrderId, completedStatus],
      );

      await client.query(
        `INSERT INTO work_orders.historial_estado_orden_trabajo (
           id_orden_trabajo, estado_anterior, estado_nuevo, id_usuario, descripcion_cambio
         ) VALUES ($1, $2, $3, $4, $5)`,
        [
          workOrderId,
          currentState,
          completedStatus,
          userId,
          'Trabajo técnico finalizado en campo',
        ],
      );
    });
  }

  async getClientIdBySolicitud(solicitudId: string): Promise<string | null> {
    const result = await this.databaseService.query<{ user_id: string }>(
      `SELECT COALESCE(cu.cliente_usuario_id::text, s.id_usuario::text, s.id_cliente) AS user_id
       FROM tramites.solicitud s
       LEFT JOIN public.cliente_usuario cu ON cu.cliente_id = s.id_cliente AND cu.deleted_at IS NULL
       WHERE s.id_solicitud = $1`,
      [solicitudId],
    );
    return result.length > 0 ? result[0].user_id : null;
  }

  async getWorkOrderInstallationDetailByOrderCodeOrRequestNumber(
    orderCodeOrRequestNumber: string,
  ): Promise<InstallationReportResponse | null> {
    const result = await this.databaseService.query<SqlViewInstallationReport>(
      `SELECT
         v.*,
         i.tipo_servicio AS service_type,
         CASE
           WHEN ag.id_informe IS NOT NULL THEN jsonb_build_object(
             'meter_number', ag.numero_medidor,
             'meter_brand', ag.marca_medidor,
             'meter_model', ag.modelo_medidor,
             'initial_reading', ag.lectura_inicial,
             'security_seal', ag.sello_seguridad,
             'connection_diameter', ag.diametro_conexion,
             'network_pressure_psi', ag.presion_red_psi,
             'meter_location', ag.ubicacion_medidor,
             'geom_meter', ST_AsGeoJSON(ag.geom_medidor)::jsonb
           )
           ELSE NULL
         END AS water_detail,
         CASE
           WHEN al.id_informe IS NOT NULL THEN jsonb_build_object(
             'system_type', al.tipo_sistema,
             'pipe_diameter', al.diametro_tuberia,
             'pipe_material', al.material_tuberia,
             'connection_length_m', al.longitud_acometida_m,
             'junction_depth_m', al.profundidad_empalme_m,
             'junction_type', al.tipo_empalme,
             'has_inspection_box', al.tiene_caja_revision,
             'inspection_box_dimension', al.dimension_caja_revision,
             'box_cover_material', al.material_tapa_caja,
             'intervened_surface_type', al.tipo_calzada_intervenida,
             'requires_surface_restoration', al.requiere_reposicion,
             'geom_inspection_box', ST_AsGeoJSON(al.geom_caja_revision)::jsonb,
             'geom_junction_point', ST_AsGeoJSON(al.geom_punto_empalme)::jsonb
           )
           ELSE NULL
         END AS sewer_detail,
         ST_AsGeoJSON(COALESCE(ag.geom_medidor, al.geom_caja_revision, i.geom_medidor))::jsonb AS primary_location
       FROM work_orders.view_informe_instalacion v
       INNER JOIN acometidas.informe_instalacion i ON i.id_informe = v.report_id
       LEFT JOIN acometidas.informe_instalacion_agua ag ON ag.id_informe = i.id_informe
       LEFT JOIN acometidas.informe_instalacion_alcantarillado al ON al.id_informe = i.id_informe
       WHERE v.order_code = $1 OR v.request_number = $1
       LIMIT 1`,
      [orderCodeOrRequestNumber],
    );

    if (result.length === 0) return null;
    return WorkOrderInstallationViewAdapter.mapInstallationViewToResponse(
      result[0],
    );
  }

  private async findSolicitudIdByWorkOrder(
    client: IDatabaseClient,
    workOrderId: string,
  ): Promise<string | null> {
    const solResult = await client.query<{ id_solicitud: string }>(
      `SELECT id_solicitud FROM tramites.solicitud_orden_trabajo WHERE id_orden_trabajo = $1::uuid LIMIT 1`,
      [workOrderId],
    );
    return solResult.length > 0 ? solResult[0].id_solicitud : null;
  }
}
