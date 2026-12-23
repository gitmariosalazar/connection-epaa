import {
  InspectionServiceType,
  isInspectionServiceType,
  isRoadSurfaceType,
  isSewerCollectorMaterial,
  isSewerSystemType,
  isWaterMainMaterial,
  RoadSurfaceType,
  SewerCollectorMaterial,
  SewerSystemType,
  WaterMainMaterial,
} from '../../domain/enums/inspection-report.enums';
import { InspectionReportModel } from '../../domain/schemas/models/InspectionReportModel';
import { SewerInspectionDetailModel } from '../../domain/schemas/models/sewer-inspection-detail.model';
import { WaterInspectionDetailModel } from '../../domain/schemas/models/water-inspection-detail.model';
import {
  SqlDateValue,
  SqlJoinedInspectionReportRow,
  SqlNumericValue,
  SqlParentInspectionReportRow,
  SqlSewerInspectionDetailRow,
  SqlWaterInspectionDetailRow,
} from '../interfaces/sql/sql-result';

export class InspectionReportRowMapper {
  public static toIsoString(value: SqlDateValue): string | null {
    if (value === null || value === undefined) return null;
    if (value instanceof Date) return value.toISOString();
    return String(value);
  }

  public static toNullableNumber(value: SqlNumericValue): number | null {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  public static toNumber(value: SqlNumericValue, fallback = 0): number {
    return InspectionReportRowMapper.toNullableNumber(value) ?? fallback;
  }

  public static resolveServiceType(
    raw: string | null | undefined,
  ): InspectionServiceType {
    if (raw && isInspectionServiceType(raw)) {
      return raw;
    }
    return InspectionServiceType.AGUA_POTABLE;
  }

  public static resolveRoadSurfaceType(
    raw: string | null | undefined,
  ): RoadSurfaceType {
    if (raw && isRoadSurfaceType(raw)) {
      return raw;
    }
    return RoadSurfaceType.TIERRA;
  }

  public static mapWaterDetailRow(
    row: SqlWaterInspectionDetailRow,
  ): WaterInspectionDetailModel {
    const waterMainMaterial: WaterMainMaterial | null =
      row.material_red_matriz && isWaterMainMaterial(row.material_red_matriz)
        ? row.material_red_matriz
        : null;

    return new WaterInspectionDetailModel({
      connectionDiameter: row.diametro_conexion,
      waterMainMaterial,
      estimatedPressurePsi: InspectionReportRowMapper.toNullableNumber(
        row.presion_estimada_psi,
      ),
      createdAt: InspectionReportRowMapper.toIsoString(row.created_at),
      updatedAt: InspectionReportRowMapper.toIsoString(row.updated_at),
    });
  }

  public static mapSewerDetailRow(
    row: SqlSewerInspectionDetailRow,
  ): SewerInspectionDetailModel {
    const systemType = isSewerSystemType(row.tipo_sistema)
      ? row.tipo_sistema
      : SewerSystemType.SANITARIO;
    const collectorMainMaterial: SewerCollectorMaterial | null =
      row.material_colector_matriz &&
      isSewerCollectorMaterial(row.material_colector_matriz)
        ? row.material_colector_matriz
        : null;

    return new SewerInspectionDetailModel({
      systemType,
      pipeDiameter: row.diametro_tuberia,
      collectorDepthMeters: InspectionReportRowMapper.toNumber(
        row.profundidad_colector_m,
        0,
      ),
      gravityDischarge: Boolean(row.descarga_por_gravedad),
      requiresInspectionBox: Boolean(row.requiere_caja_revision),
      collectorMainMaterial,
      createdAt: InspectionReportRowMapper.toIsoString(row.created_at),
      updatedAt: InspectionReportRowMapper.toIsoString(row.updated_at),
    });
  }

  public static mapParentWithDetails(
    parent: SqlParentInspectionReportRow,
    waterDetail: WaterInspectionDetailModel | null,
    sewerDetail: SewerInspectionDetailModel | null,
  ): InspectionReportModel {
    return new InspectionReportModel({
      reportId: parent.id_informe,
      workOrderId: parent.id_orden_trabajo,
      solicitudId: parent.id_solicitud,
      serviceType: InspectionReportRowMapper.resolveServiceType(
        parent.tipo_servicio,
      ),
      roadSurfaceType: InspectionReportRowMapper.resolveRoadSurfaceType(
        parent.tipo_calzada,
      ),
      requiresStreetCrossing: Boolean(parent.requiere_cruce_calle),
      result: parent.resultado,
      networkDistanceM: InspectionReportRowMapper.toNullableNumber(
        parent.distancia_red_m,
      ),
      terrainConditions: parent.condiciones_terreno,
      observations: parent.observaciones,
      geomAcometida: parent.geom_acometida,
      materialCost: InspectionReportRowMapper.toNullableNumber(
        parent.costo_materiales,
      ),
      laborCost: InspectionReportRowMapper.toNullableNumber(
        parent.costo_mano_obra,
      ),
      totalCost: InspectionReportRowMapper.toNullableNumber(parent.costo_total),
      waterDetail,
      sewerDetail,
      signedReportUrl: parent.url_informe_firmado ?? null,
      approved: parent.aprobado,
      rejectionReason: parent.motivo_rechazo,
      approverId: parent.id_aprobador,
      approvalDate: InspectionReportRowMapper.toIsoString(
        parent.fecha_aprobacion,
      ),
      createdAt: InspectionReportRowMapper.toIsoString(parent.created_at),
      updatedAt: InspectionReportRowMapper.toIsoString(parent.updated_at),
    });
  }

  public static mapJoinedRow(
    row: SqlJoinedInspectionReportRow,
  ): InspectionReportModel {
    const serviceType = InspectionReportRowMapper.resolveServiceType(
      row.tipo_servicio,
    );

    let waterDetail: WaterInspectionDetailModel | null = null;
    if (serviceType === InspectionServiceType.AGUA_POTABLE) {
      if (row.agua_id_informe) {
        waterDetail = InspectionReportRowMapper.mapWaterDetailRow({
          id_informe: row.agua_id_informe,
          tipo_servicio: InspectionServiceType.AGUA_POTABLE,
          diametro_conexion: row.agua_diametro_conexion ?? '',
          material_red_matriz: row.agua_material_red_matriz,
          presion_estimada_psi: row.agua_presion_estimada_psi,
          created_at: row.agua_created_at,
          updated_at: row.agua_updated_at,
        });
      } else if (row.legacy_diametro_conexion !== null) {
        waterDetail = new WaterInspectionDetailModel({
          connectionDiameter: row.legacy_diametro_conexion,
          waterMainMaterial: null,
          estimatedPressurePsi: null,
          createdAt: InspectionReportRowMapper.toIsoString(row.created_at),
          updatedAt: InspectionReportRowMapper.toIsoString(row.updated_at),
        });
      }
    }

    let sewerDetail: SewerInspectionDetailModel | null = null;
    if (
      serviceType === InspectionServiceType.ALCANTARILLADO &&
      row.alcant_id_informe
    ) {
      sewerDetail = InspectionReportRowMapper.mapSewerDetailRow({
        id_informe: row.alcant_id_informe,
        tipo_servicio: InspectionServiceType.ALCANTARILLADO,
        tipo_sistema: row.alcant_tipo_sistema ?? SewerSystemType.SANITARIO,
        diametro_tuberia: row.alcant_diametro_tuberia ?? '',
        profundidad_colector_m: row.alcant_profundidad_colector_m,
        descarga_por_gravedad: row.alcant_descarga_por_gravedad ?? true,
        requiere_caja_revision: row.alcant_requiere_caja_revision ?? true,
        material_colector_matriz: row.alcant_material_colector_matriz,
        created_at: row.alcant_created_at,
        updated_at: row.alcant_updated_at,
      });
    }

    return InspectionReportRowMapper.mapParentWithDetails(
      row,
      waterDetail,
      sewerDetail,
    );
  }
}
