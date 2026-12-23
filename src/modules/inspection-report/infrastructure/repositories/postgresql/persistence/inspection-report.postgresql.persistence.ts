import { Inject, Injectable } from '@nestjs/common';
import {
  DatabaseAbstract,
  IDatabaseClient,
} from '../../../../../../shared/connections/database/abstract/abstract.database';
import { CLIENT_RECIPIENT_BY_SOLICITUD_SQL } from '../../../../../../shared/persistence/client-recipient.query';
import {
  InspectionWorkOrderContext,
  InterfaceInspectionReportRepository,
} from '../../../../domain/contracts/inspection-report.interface.repository';
import {
  InspectionServiceType,
  isInspectionServiceType,
} from '../../../../domain/enums/inspection-report.enums';
import { InspectionReportResponse } from '../../../../domain/schemas/dto/response/inspection-response';
import { InspectionReportModel } from '../../../../domain/schemas/models/InspectionReportModel';
import { InspectionReportRowMapper } from '../../../adapters/inspection-report-row.mapper';
import { WorkOrderViewInspectionAdapter } from '../../../adapters/views-adapter';
import {
  SqlExistingInspectionReportRow,
  SqlInspectionWorkOrderContextRow,
  SqlJoinedInspectionReportRow,
  SqlParentInspectionReportRow,
  SqlViewInspectionReport,
} from '../../../interfaces/sql/sql-result';
import {
  IInspectionDetailPersistenceStrategy,
  INSPECTION_DETAIL_PERSISTENCE_STRATEGIES,
} from '../strategies/inspection-detail-persistence.strategy.interface';

@Injectable()
export class InspectionReportPostgreSQLPersistence implements InterfaceInspectionReportRepository {
  private readonly detailStrategies: ReadonlyMap<
    InspectionServiceType,
    IInspectionDetailPersistenceStrategy
  >;

  constructor(
    private readonly databaseService: DatabaseAbstract,
    @Inject(INSPECTION_DETAIL_PERSISTENCE_STRATEGIES)
    strategies: readonly IInspectionDetailPersistenceStrategy[],
  ) {
    this.detailStrategies = new Map(
      strategies.map((strategy) => [strategy.serviceType, strategy]),
    );
  }

  async resolveWorkOrderContext(
    workOrderId: string,
    fallbackSolicitudId?: string | null,
  ): Promise<InspectionWorkOrderContext | null> {
    const byWorkOrder =
      await this.databaseService.query<SqlInspectionWorkOrderContextRow>(
        `SELECT
           sot.id_solicitud,
           s.tipo_acometida
         FROM tramites.solicitud_orden_trabajo sot
         LEFT JOIN tramites.solicitud s ON s.id_solicitud = sot.id_solicitud
         WHERE sot.id_orden_trabajo = $1::uuid
         LIMIT 1`,
        [workOrderId],
      );

    if (byWorkOrder.length > 0) {
      return {
        solicitudId: byWorkOrder[0].id_solicitud,
        connectionType: byWorkOrder[0].tipo_acometida ?? null,
      };
    }

    if (fallbackSolicitudId && fallbackSolicitudId.trim()) {
      const bySolicitud =
        await this.databaseService.query<SqlInspectionWorkOrderContextRow>(
          `SELECT id_solicitud, tipo_acometida
           FROM tramites.solicitud
           WHERE id_solicitud = $1::uuid
           LIMIT 1`,
          [fallbackSolicitudId.trim()],
        );

      if (bySolicitud.length > 0) {
        return {
          solicitudId: bySolicitud[0].id_solicitud,
          connectionType: bySolicitud[0].tipo_acometida ?? null,
        };
      }
    }

    return null;
  }

  async createInspectionReport(
    report: InspectionReportModel,
  ): Promise<InspectionReportModel | null> {
    const strategy = this.detailStrategies.get(report.serviceType);
    if (!strategy) {
      throw new Error(
        `No existe estrategia de persistencia registrada para el servicio '${report.serviceType}'`,
      );
    }

    return await this.databaseService.transaction(
      async (
        client: IDatabaseClient,
      ): Promise<InspectionReportModel | null> => {
        // Si ya existe un informe para la OT y cambió el tipo_servicio, eliminar el detalle previo
        // antes de actualizar el discriminador en el padre (requerido por la FK polimórfica compuesta).
        const existingRows = await client.query<SqlExistingInspectionReportRow>(
          `SELECT id_informe, tipo_servicio
             FROM acometidas.informe_inspeccion
             WHERE id_orden_trabajo = $1::uuid
             FOR UPDATE`,
          [report.workOrderId],
        );

        if (existingRows.length > 0) {
          const existing = existingRows[0];
          if (
            isInspectionServiceType(existing.tipo_servicio) &&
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

        // Espejo de columna legacy diametro_conexion para compatibilidad con vistas existentes
        const parentRows = await client.query<SqlParentInspectionReportRow>(
          `INSERT INTO acometidas.informe_inspeccion (
             id_orden_trabajo,
             id_solicitud,
             tipo_servicio,
             tipo_calzada,
             requiere_cruce_calle,
             resultado,
             distancia_red_m,
             diametro_conexion,
             condiciones_terreno,
             observaciones,
             geom_acometida,
             costo_materiales,
             costo_mano_obra
           ) VALUES (
             $1::uuid,
             $2::uuid,
             $3::varchar,
             $4::varchar,
             $5::boolean,
             $6::text,
             $7::numeric,
             $8::text,
             $9::text,
             $10::text,
             CASE WHEN NULLIF($11::text, '') IS NULL THEN NULL ELSE ST_GeomFromText($11::text, 4326) END,
             $12::numeric,
             $13::numeric
           )
           ON CONFLICT (id_orden_trabajo) DO UPDATE SET
             tipo_servicio = EXCLUDED.tipo_servicio,
             tipo_calzada = EXCLUDED.tipo_calzada,
             requiere_cruce_calle = EXCLUDED.requiere_cruce_calle,
             resultado = EXCLUDED.resultado,
             distancia_red_m = EXCLUDED.distancia_red_m,
             diametro_conexion = EXCLUDED.diametro_conexion,
             condiciones_terreno = EXCLUDED.condiciones_terreno,
             observaciones = EXCLUDED.observaciones,
             geom_acometida = EXCLUDED.geom_acometida,
             costo_materiales = EXCLUDED.costo_materiales,
             costo_mano_obra = EXCLUDED.costo_mano_obra,
             is_deleted = FALSE,
             deleted_at = NULL,
             updated_at = NOW()
           RETURNING
             id_informe,
             id_orden_trabajo,
             id_solicitud,
             tipo_servicio,
             tipo_calzada,
             requiere_cruce_calle,
             resultado,
             distancia_red_m,
             condiciones_terreno,
             observaciones,
             ST_AsText(geom_acometida) AS geom_acometida,
             costo_materiales,
             costo_mano_obra,
             costo_total,
             url_informe_firmado,
             aprobado,
             motivo_rechazo,
             id_aprobador,
             fecha_aprobacion,
             created_at,
             updated_at`,
          [
            report.workOrderId,
            report.solicitudId,
            report.serviceType,
            report.roadSurfaceType,
            report.requiresStreetCrossing,
            report.result,
            report.networkDistanceM,
            report.waterDetail?.connectionDiameter ?? null,
            report.terrainConditions,
            report.observations,
            report.geomAcometida,
            report.materialCost,
            report.laborCost,
          ],
        );

        if (parentRows.length === 0) return null;
        const parentRow = parentRows[0];

        const persistedDetails = await strategy.upsertDetail(
          client,
          parentRow.id_informe,
          report,
        );

        return InspectionReportRowMapper.mapParentWithDetails(
          parentRow,
          persistedDetails.waterDetail,
          persistedDetails.sewerDetail,
        );
      },
    );
  }

  async approveInspectionReport(
    reportId: string,
    approved: boolean,
    rejectionReason: string | null,
    approverId: string,
  ): Promise<{ solicitudId: string } | null> {
    const result = await this.databaseService.query<{ id_solicitud: string }>(
      `UPDATE acometidas.informe_inspeccion
       SET aprobado = $1, motivo_rechazo = $2, id_aprobador = $3,
           fecha_aprobacion = NOW(), updated_at = NOW()
       WHERE id_informe = $4
       RETURNING id_solicitud`,
      [approved, rejectionReason, approverId, reportId],
    );
    return result.length > 0 ? { solicitudId: result[0].id_solicitud } : null;
  }

  async attachSignedReportDocument(
    reportId: string,
    signedReportUrl: string,
  ): Promise<{ solicitudId: string; signedReportUrl: string } | null> {
    const result = await this.databaseService.query<{
      id_solicitud: string;
      url_informe_firmado: string;
    }>(
      `UPDATE acometidas.informe_inspeccion
       SET url_informe_firmado = $1, updated_at = NOW()
       WHERE id_informe = $2::uuid
         AND COALESCE(is_deleted, FALSE) = FALSE
       RETURNING id_solicitud, url_informe_firmado`,
      [signedReportUrl, reportId],
    );
    return result.length > 0
      ? {
          solicitudId: result[0].id_solicitud,
          signedReportUrl: result[0].url_informe_firmado,
        }
      : null;
  }

  async getSignedReportUrlByReportId(
    reportId: string,
  ): Promise<{ solicitudId: string; signedReportUrl: string | null } | null> {
    const result = await this.databaseService.query<{
      id_solicitud: string;
      url_informe_firmado: string | null;
    }>(
      `SELECT id_solicitud, url_informe_firmado
       FROM acometidas.informe_inspeccion
       WHERE id_informe = $1::uuid
         AND COALESCE(is_deleted, FALSE) = FALSE
       LIMIT 1`,
      [reportId],
    );
    return result.length > 0
      ? {
          solicitudId: result[0].id_solicitud,
          signedReportUrl: result[0].url_informe_firmado ?? null,
        }
      : null;
  }

  async getReportByWorkOrderId(
    workOrderId: string,
  ): Promise<InspectionReportModel | null> {
    const rows = await this.databaseService.query<SqlJoinedInspectionReportRow>(
      `SELECT
           i.id_informe,
           i.id_orden_trabajo,
           i.id_solicitud,
           i.tipo_servicio,
           i.tipo_calzada,
           i.requiere_cruce_calle,
           i.resultado,
           i.distancia_red_m,
           i.condiciones_terreno,
           i.observaciones,
           ST_AsText(i.geom_acometida) AS geom_acometida,
           i.costo_materiales,
           i.costo_mano_obra,
           i.costo_total,
           i.url_informe_firmado,
           i.aprobado,
           i.motivo_rechazo,
           i.id_aprobador,
           i.fecha_aprobacion,
           i.created_at,
           i.updated_at,
           -- Legacy fallback
           i.diametro_conexion AS legacy_diametro_conexion,
           -- Detalle Agua Potable
           ag.id_informe AS agua_id_informe,
           ag.diametro_conexion AS agua_diametro_conexion,
           ag.material_red_matriz AS agua_material_red_matriz,
           ag.presion_estimada_psi AS agua_presion_estimada_psi,
           ag.created_at AS agua_created_at,
           ag.updated_at AS agua_updated_at,
           -- Detalle Alcantarillado
           al.id_informe AS alcant_id_informe,
           al.tipo_sistema AS alcant_tipo_sistema,
           al.diametro_tuberia AS alcant_diametro_tuberia,
           al.profundidad_colector_m AS alcant_profundidad_colector_m,
           al.descarga_por_gravedad AS alcant_descarga_por_gravedad,
           al.requiere_caja_revision AS alcant_requiere_caja_revision,
           al.material_colector_matriz AS alcant_material_colector_matriz,
           al.created_at AS alcant_created_at,
           al.updated_at AS alcant_updated_at
         FROM acometidas.informe_inspeccion i
         LEFT JOIN acometidas.informe_inspeccion_agua ag ON ag.id_informe = i.id_informe
         LEFT JOIN acometidas.informe_inspeccion_alcantarillado al ON al.id_informe = i.id_informe
         WHERE i.id_orden_trabajo = $1::uuid
           AND COALESCE(i.is_deleted, FALSE) = FALSE
         LIMIT 1`,
      [workOrderId],
    );

    if (rows.length === 0) return null;
    return InspectionReportRowMapper.mapJoinedRow(rows[0]);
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
      CLIENT_RECIPIENT_BY_SOLICITUD_SQL,
      [solicitudId],
    );
    return result.length > 0 ? result[0].user_id : null;
  }

  async getAnalystIdBySolicitud(solicitudId: string): Promise<string | null> {
    const result = await this.databaseService.query<{
      id_analista: string | null;
    }>(`SELECT id_analista FROM tramites.solicitud WHERE id_solicitud = $1`, [
      solicitudId,
    ]);
    return result.length > 0 ? result[0].id_analista : null;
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

  async getWorkOrderInspectionDetailByOrderCodeOrRequestNumber(
    orderCodeOrRequestNumber: string,
  ): Promise<InspectionReportResponse | null> {
    const result = await this.databaseService.query<SqlViewInspectionReport>(
      `SELECT
         v.*,
         i.tipo_servicio AS service_type,
         i.tipo_calzada AS road_surface_type,
         i.requiere_cruce_calle AS requires_street_crossing,
         i.url_informe_firmado AS signed_report_url,
         CASE
           WHEN ag.id_informe IS NOT NULL THEN jsonb_build_object(
             'connection_diameter', ag.diametro_conexion,
             'water_main_material', ag.material_red_matriz,
             'estimated_pressure_psi', ag.presion_estimada_psi
           )
           ELSE NULL
         END AS water_detail,
         CASE
           WHEN al.id_informe IS NOT NULL THEN jsonb_build_object(
             'system_type', al.tipo_sistema,
             'pipe_diameter', al.diametro_tuberia,
             'collector_depth_m', al.profundidad_colector_m,
             'gravity_discharge', al.descarga_por_gravedad,
             'requires_inspection_box', al.requiere_caja_revision,
             'collector_main_material', al.material_colector_matriz
           )
           ELSE NULL
         END AS sewer_detail
       FROM work_orders.view_informe_inspeccion v
       INNER JOIN acometidas.informe_inspeccion i ON i.id_informe = v.report_id
       LEFT JOIN acometidas.informe_inspeccion_agua ag ON ag.id_informe = i.id_informe
       LEFT JOIN acometidas.informe_inspeccion_alcantarillado al ON al.id_informe = i.id_informe
       WHERE v.order_code = $1 OR v.request_number = $1
       LIMIT 1`,
      [orderCodeOrRequestNumber],
    );

    if (result.length === 0) return null;
    return WorkOrderViewInspectionAdapter.mapInspectionViewToResponse(
      result[0],
    );
  }
}
