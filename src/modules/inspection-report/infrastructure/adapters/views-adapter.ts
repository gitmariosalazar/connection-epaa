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
import {
  GeoPointResponse,
  InspectionReportResponse,
  RequestDetailResponse,
  SewerInspectionDetailViewResponse,
  WaterInspectionDetailViewResponse,
  WorkOrderDetailResponse,
} from '../../domain/schemas/dto/response/inspection-response';
import {
  GeoJsonPoint,
  SqlNumericValue,
  SqlViewInspectionReport,
  SqlViewRequestDetail,
  SqlViewSewerInspectionDetailJson,
  SqlViewWaterInspectionDetailJson,
  SqlViewWorkOrderDetail,
} from '../interfaces/sql/sql-result';

export class WorkOrderViewInspectionAdapter {
  private static toNullableNumber(value: SqlNumericValue): number | null {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private static toNumber(value: SqlNumericValue, fallback = 0): number {
    return WorkOrderViewInspectionAdapter.toNullableNumber(value) ?? fallback;
  }

  private static mapGeoJsonToPoint(
    geom: GeoJsonPoint | null,
  ): GeoPointResponse | null {
    if (!geom || !geom.coordinates || geom.coordinates.length < 2) return null;
    return {
      longitude: geom.coordinates[0],
      latitude: geom.coordinates[1], // Note: GeoJSON is [longitude, latitude]
    };
  }

  private static mapWaterDetail(
    raw: SqlViewWaterInspectionDetailJson | null | undefined,
  ): WaterInspectionDetailViewResponse | null {
    if (!raw) return null;
    const waterMainMaterial: WaterMainMaterial | null =
      raw.water_main_material && isWaterMainMaterial(raw.water_main_material)
        ? raw.water_main_material
        : null;

    return {
      connectionDiameter: raw.connection_diameter,
      waterMainMaterial,
      estimatedPressurePsi: WorkOrderViewInspectionAdapter.toNullableNumber(
        raw.estimated_pressure_psi,
      ),
    };
  }

  private static mapSewerDetail(
    raw: SqlViewSewerInspectionDetailJson | null | undefined,
  ): SewerInspectionDetailViewResponse | null {
    if (!raw) return null;
    const systemType: SewerSystemType = isSewerSystemType(raw.system_type)
      ? raw.system_type
      : SewerSystemType.SANITARIO;
    const collectorMainMaterial: SewerCollectorMaterial | null =
      raw.collector_main_material &&
      isSewerCollectorMaterial(raw.collector_main_material)
        ? raw.collector_main_material
        : null;

    return {
      systemType,
      pipeDiameter: raw.pipe_diameter,
      collectorDepthMeters: WorkOrderViewInspectionAdapter.toNumber(
        raw.collector_depth_m,
        0,
      ),
      gravityDischarge: Boolean(raw.gravity_discharge),
      requiresInspectionBox: Boolean(raw.requires_inspection_box),
      collectorMainMaterial,
    };
  }

  private static mapRequestDetail(
    raw: SqlViewRequestDetail,
  ): RequestDetailResponse {
    return {
      id: raw.request_id,
      requestNumber: raw.request_number,
      connectionType: raw.connection_type,
      propertyUse: raw.property_use,
      address: raw.address,
      status: raw.status,
      cadastralCode: raw.cadastral_code,
      client: raw.client
        ? {
            type: raw.client.type,
            identification: raw.client.identification,
            fullName: raw.client.full_name,
          }
        : null,
      analyst: raw.analyst
        ? {
            id: raw.analyst.analyst_id,
            fullName:
              `${raw.analyst.first_name} ${raw.analyst.last_name}`.trim(),
          }
        : null,
      documents: raw.documents.map((doc) => ({
        id: doc.document_id,
        fileUrl: doc.file_url,
        originalName: doc.original_name,
        validationStatus: doc.validation_status,
      })),
    };
  }

  private static mapWorkOrderDetail(
    raw: SqlViewWorkOrderDetail,
  ): WorkOrderDetailResponse {
    return {
      id: raw.work_order_id,
      orderCode: raw.order_code,
      status: raw.status,
      origin: raw.origin,
      priorityId: raw.priority_id,
      assignmentDate: raw.assignment_date,
      completedDate: raw.completed_date,
      workers: raw.workers.map((w) => ({
        assignmentId: w.assignment_id,
        workerId: w.worker_id,
        isResponsible: w.is_responsible,
        assignmentDate: w.assignment_date,
        fullName: `${w.first_name} ${w.last_name}`.trim(),
        email: w.email,
        phone: w.phone,
        roleId: w.role_id,
      })),
      materials: raw.materials.map((m) => ({
        id: m.material_id,
        code: m.code,
        name: m.name,
        quantity: m.quantity,
        unitCost: m.unit_cost,
        subtotal: m.subtotal,
        type: m.type,
      })),
      evidenceAttachments: raw.attachments.map((a) => ({
        id: a.attachment_id,
        type: a.type,
        fileUrl: a.file_url,
        createdAt: a.created_at,
      })),
      observations: raw.observations.map((o) => ({
        id: o.observation_id,
        text: o.text,
        createdAt: o.created_at,
      })),
    };
  }

  public static mapInspectionViewToResponse(
    raw: SqlViewInspectionReport,
  ): InspectionReportResponse {
    const serviceType: InspectionServiceType =
      raw.service_type && isInspectionServiceType(raw.service_type)
        ? raw.service_type
        : InspectionServiceType.AGUA_POTABLE;
    const roadSurfaceType: RoadSurfaceType =
      raw.road_surface_type && isRoadSurfaceType(raw.road_surface_type)
        ? raw.road_surface_type
        : RoadSurfaceType.TIERRA;

    const waterDetail = WorkOrderViewInspectionAdapter.mapWaterDetail(
      raw.water_detail,
    );
    const sewerDetail = WorkOrderViewInspectionAdapter.mapSewerDetail(
      raw.sewer_detail,
    );

    return {
      id: raw.report_id,
      serviceType,
      roadSurfaceType,
      requiresStreetCrossing: Boolean(raw.requires_street_crossing ?? false),
      result: raw.result,
      networkDistanceMeters: WorkOrderViewInspectionAdapter.toNullableNumber(
        raw.network_distance_meters,
      ),
      connectionDiameter:
        waterDetail?.connectionDiameter ?? raw.connection_diameter,
      terrainConditions: raw.terrain_conditions,
      observations: raw.observations,
      location: WorkOrderViewInspectionAdapter.mapGeoJsonToPoint(raw.location),
      materialsCost: WorkOrderViewInspectionAdapter.toNullableNumber(
        raw.materials_cost,
      ),
      laborCost: WorkOrderViewInspectionAdapter.toNullableNumber(
        raw.labor_cost,
      ),
      totalCost: WorkOrderViewInspectionAdapter.toNullableNumber(
        raw.total_cost,
      ),
      waterDetail,
      sewerDetail,
      signedReportUrl: raw.signed_report_url ?? null,
      isApproved: raw.is_approved,
      rejectionReason: raw.rejection_reason,
      approvalDate: raw.approval_date,
      createdAt: raw.created_at,

      approver: raw.approver_detail
        ? {
            id: raw.approver_detail.approver_id,
            fullName:
              `${raw.approver_detail.first_name} ${raw.approver_detail.last_name}`.trim(),
            email: raw.approver_detail.email,
            roleId: raw.approver_detail.role_id,
          }
        : null,

      request: WorkOrderViewInspectionAdapter.mapRequestDetail(
        raw.request_detail,
      ),
      workOrder: WorkOrderViewInspectionAdapter.mapWorkOrderDetail(
        raw.work_order_detail,
      ),
    };
  }
}
