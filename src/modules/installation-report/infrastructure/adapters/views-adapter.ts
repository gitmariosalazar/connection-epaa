import {
  BoxCoverMaterial,
  InstallationServiceType,
  IntervenedSurfaceType,
  isBoxCoverMaterial,
  isInstallationServiceType,
  isIntervenedSurfaceType,
  isJunctionType,
  isMeterLocation,
  isPipeMaterial,
  isSewerSystemType,
  JunctionType,
  MeterLocation,
  PipeMaterial,
  SewerSystemType,
} from '../../domain/enums/installation-report.enums';
import {
  GeoPointResponse,
  InstallationReportResponse,
  RequestDetailResponse,
  SewerInstallationDetailViewResponse,
  WaterInstallationDetailViewResponse,
  WorkOrderDetailResponse,
} from '../../domain/schemas/dto/response/installation-response';
import {
  GeoJsonPoint,
  SqlNumericValue,
  SqlViewInstallationReport,
  SqlViewRequestDetail,
  SqlViewSewerDetailJson,
  SqlViewWaterDetailJson,
  SqlViewWorkOrderDetail,
} from '../interfaces/sql/sql-result';

export class WorkOrderInstallationViewAdapter {
  private static toNullableNumber(value: SqlNumericValue): number | null {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private static toNumber(value: SqlNumericValue, fallback = 0): number {
    return WorkOrderInstallationViewAdapter.toNullableNumber(value) ?? fallback;
  }

  private static mapGeoJsonToPoint(
    geom: GeoJsonPoint | null | undefined,
  ): GeoPointResponse | null {
    if (!geom || !geom.coordinates || geom.coordinates.length < 2) return null;
    return {
      longitude: geom.coordinates[0],
      latitude: geom.coordinates[1], // Note: GeoJSON is [longitude, latitude]
    };
  }

  private static mapWaterDetail(
    raw: SqlViewWaterDetailJson | null | undefined,
  ): WaterInstallationDetailViewResponse | null {
    if (!raw) return null;
    const meterLocation: MeterLocation | null =
      raw.meter_location && isMeterLocation(raw.meter_location)
        ? raw.meter_location
        : null;

    return {
      meterNumber: raw.meter_number,
      meterBrand: raw.meter_brand,
      meterModel: raw.meter_model,
      initialReading: WorkOrderInstallationViewAdapter.toNumber(
        raw.initial_reading,
        0,
      ),
      securitySeal: raw.security_seal,
      connectionDiameter: raw.connection_diameter,
      networkPressurePsi: WorkOrderInstallationViewAdapter.toNullableNumber(
        raw.network_pressure_psi,
      ),
      meterLocation,
      location: WorkOrderInstallationViewAdapter.mapGeoJsonToPoint(
        raw.geom_meter,
      ),
    };
  }

  private static mapSewerDetail(
    raw: SqlViewSewerDetailJson | null | undefined,
  ): SewerInstallationDetailViewResponse | null {
    if (!raw) return null;
    const systemType: SewerSystemType = isSewerSystemType(raw.system_type)
      ? raw.system_type
      : SewerSystemType.SANITARIO;
    const pipeMaterial: PipeMaterial = isPipeMaterial(raw.pipe_material)
      ? raw.pipe_material
      : PipeMaterial.PVC;
    const junctionType: JunctionType | null =
      raw.junction_type && isJunctionType(raw.junction_type)
        ? raw.junction_type
        : null;
    const boxCoverMaterial: BoxCoverMaterial | null =
      raw.box_cover_material && isBoxCoverMaterial(raw.box_cover_material)
        ? raw.box_cover_material
        : null;
    const intervenedSurfaceType: IntervenedSurfaceType =
      isIntervenedSurfaceType(raw.intervened_surface_type)
        ? raw.intervened_surface_type
        : IntervenedSurfaceType.TIERRA;

    return {
      systemType,
      pipeDiameter: raw.pipe_diameter,
      pipeMaterial,
      connectionLengthMeters: WorkOrderInstallationViewAdapter.toNumber(
        raw.connection_length_m,
        0,
      ),
      junctionDepthMeters: WorkOrderInstallationViewAdapter.toNullableNumber(
        raw.junction_depth_m,
      ),
      junctionType,
      hasInspectionBox: Boolean(raw.has_inspection_box),
      inspectionBoxDimension: raw.inspection_box_dimension,
      boxCoverMaterial,
      intervenedSurfaceType,
      requiresSurfaceRestoration: Boolean(raw.requires_surface_restoration),
      inspectionBoxLocation: WorkOrderInstallationViewAdapter.mapGeoJsonToPoint(
        raw.geom_inspection_box,
      ),
      junctionPointLocation: WorkOrderInstallationViewAdapter.mapGeoJsonToPoint(
        raw.geom_junction_point,
      ),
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

  public static mapInstallationViewToResponse(
    raw: SqlViewInstallationReport,
  ): InstallationReportResponse {
    const serviceType: InstallationServiceType =
      raw.service_type && isInstallationServiceType(raw.service_type)
        ? raw.service_type
        : InstallationServiceType.AGUA_POTABLE;

    const waterDetail = WorkOrderInstallationViewAdapter.mapWaterDetail(
      raw.water_detail,
    );
    const sewerDetail = WorkOrderInstallationViewAdapter.mapSewerDetail(
      raw.sewer_detail,
    );

    const unifiedLocation =
      WorkOrderInstallationViewAdapter.mapGeoJsonToPoint(
        raw.primary_location,
      ) ?? WorkOrderInstallationViewAdapter.mapGeoJsonToPoint(raw.location);

    return {
      id: raw.report_id,
      serviceType,
      result: raw.result,
      installationDate: raw.installation_date,
      meterNumber: waterDetail?.meterNumber ?? raw.meter_number,
      initialReading:
        waterDetail?.initialReading ??
        WorkOrderInstallationViewAdapter.toNullableNumber(raw.initial_reading),
      securitySeal: waterDetail?.securitySeal ?? raw.security_seal,
      connectionDiameter:
        waterDetail?.connectionDiameter ?? raw.connection_diameter,
      location: unifiedLocation,
      waterDetail,
      sewerDetail,
      finalConditions: raw.final_conditions,
      observations: raw.observations,
      clientSignatureUrl: raw.client_signature_url,
      isApproved: raw.is_approved,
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

      request: WorkOrderInstallationViewAdapter.mapRequestDetail(
        raw.request_detail,
      ),
      workOrder: WorkOrderInstallationViewAdapter.mapWorkOrderDetail(
        raw.work_order_detail,
      ),
    };
  }
}
