import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { InterfaceInspectionReportRepository } from '../../domain/contracts/inspection-report.interface.repository';
import {
  INSPECTION_SERVICE_TYPES,
  InspectionServiceType,
  isInspectionServiceType,
  isRoadSurfaceType,
  ROAD_SURFACE_TYPES,
  RoadSurfaceType,
} from '../../domain/enums/inspection-report.enums';
import { InspectionReportDomainError } from '../../domain/errors/inspection-report.domain-error';
import {
  IInspectionDetailPolicyRegistry,
  INSPECTION_DETAIL_POLICY_REGISTRY,
} from '../../domain/policies/inspection-detail-policy.registry';
import { InspectionReportModel } from '../../domain/schemas/models/InspectionReportModel';
import { SubmitInspectionReportDto } from '../dto/request/submit-inspection-report.dto';

const DEFAULT_COMPLETED_WORK_ORDER_STATUS = 'COMPLETADA';
const WKT_POINT_REGEX =
  /^POINT\s*\(\s*-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s*\)$/i;

/**
 * Fase 8: Subida de Informe Técnico (INFORME_EN_REVISION)
 * Valida reglas por tipo de servicio (AGUA_POTABLE / ALCANTARILLADO),
 * persiste cabecera + detalle 1:1 en transacción atómica, cierra la OT y transiciona la solicitud.
 */
@Injectable()
export class SubmitInspectionReportUseCase {
  constructor(
    @Inject('InterfaceInspectionReportRepository')
    private readonly repository: InterfaceInspectionReportRepository,
    @Inject('INotificationPort')
    private readonly notification: INotificationPort,
    @Inject(INSPECTION_DETAIL_POLICY_REGISTRY)
    private readonly policyRegistry: IInspectionDetailPolicyRegistry,
  ) {}

  async execute(
    dto: SubmitInspectionReportDto,
  ): Promise<InspectionReportModel> {
    this.validateRequiredEnvelope(dto);

    const context = await this.repository.resolveWorkOrderContext(
      dto.workOrderId,
      dto.solicitudId,
    );
    const resolvedSolicitudId =
      context?.solicitudId ?? dto.solicitudId?.trim() ?? null;

    if (!resolvedSolicitudId) {
      throw new RpcException({
        message:
          'No se encontró una solicitud asociada a esta orden de trabajo',
        statusCode: statusCode.NOT_FOUND,
      });
    }

    let report: InspectionReportModel;
    try {
      const serviceType = this.resolveServiceType(
        dto,
        context?.connectionType ?? null,
      );
      const roadSurfaceType = this.validateRoadSurfaceType(dto.roadSurfaceType);
      const requiresStreetCrossing = this.resolveRequiresStreetCrossing(dto);
      const normalizedResult = dto.result.trim();
      const isFeasible = normalizedResult.toUpperCase() === 'FACTIBLE';

      const geomAcometida = this.resolveGeometryWkt(dto);
      const networkDistanceM = this.validateOptionalNonNegativeNumber(
        dto.networkDistanceM,
        'networkDistanceM (distancia_red_m)',
      );
      const materialCost = this.validateOptionalNonNegativeNumber(
        dto.materialCost,
        'materialCost (costo_materiales)',
      );
      const laborCost = this.validateOptionalNonNegativeNumber(
        dto.laborCost,
        'laborCost (costo_mano_obra)',
      );

      const policy = this.policyRegistry.getPolicy(serviceType);
      const { waterDetail, sewerDetail } = policy.validateAndBuild({
        isFeasible,
        waterDetail: dto.waterDetail,
        sewerDetail: dto.sewerDetail,
        legacyWater: {
          connectionDiameter: dto.connectionDiameter,
        },
      });

      report = new InspectionReportModel({
        reportId: null,
        workOrderId: dto.workOrderId.trim(),
        solicitudId: resolvedSolicitudId,
        serviceType,
        roadSurfaceType,
        requiresStreetCrossing,
        result: normalizedResult,
        networkDistanceM,
        terrainConditions: dto.terrainConditions?.trim() || null,
        observations: dto.observations?.trim() || null,
        geomAcometida,
        materialCost,
        laborCost,
        waterDetail,
        sewerDetail,
        approved: null,
        rejectionReason: null,
        approverId: null,
        approvalDate: null,
      });
    } catch (error) {
      if (error instanceof InspectionReportDomainError) {
        throw new RpcException({
          message: error.message,
          statusCode: this.mapDomainErrorCodeToStatus(error.code),
        });
      }
      throw error;
    }

    // 1. Guardar informe (cabecera + detalle 1:1 en transacción atómica)
    const saved = await this.repository.createInspectionReport(report);
    if (!saved) {
      throw new RpcException({
        message: 'No se pudo guardar el informe de inspección',
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
      });
    }

    // 2. Cerrar OT en work_orders
    const completedStatus = this.resolveCompletedStatus(dto);
    await this.repository.closeWorkOrder(
      saved.workOrderId,
      completedStatus,
      dto.technicianId.trim(),
    );

    // 3. Transición de estado (siempre via función BD)
    await this.repository.changeRequestStatus(
      saved.solicitudId,
      'INFORME_EN_REVISION',
      dto.technicianId.trim(),
      `Informe técnico de inspección (${saved.serviceType}) enviado, pendiente de revisión administrativa`,
    );

    // 4. Notificar al analista responsable que hay un informe pendiente de revisión (Fase 8)
    const analystId = await this.repository.getAnalystIdBySolicitud(
      saved.solicitudId,
    );
    this.notification.notifyInformeSubido(
      analystId ?? dto.technicianId.trim(),
      saved.solicitudId,
    );

    return saved;
  }

  private validateRequiredEnvelope(dto: SubmitInspectionReportDto): void {
    if (!dto.workOrderId || !dto.workOrderId.trim()) {
      throw new RpcException({
        message:
          'El identificador de la orden de trabajo (workOrderId) es requerido',
        statusCode: statusCode.BAD_REQUEST,
      });
    }
    if (!dto.technicianId || !dto.technicianId.trim()) {
      throw new RpcException({
        message: 'El identificador del técnico (technicianId) es requerido',
        statusCode: statusCode.BAD_REQUEST,
      });
    }
    if (!dto.result || !dto.result.trim()) {
      throw new RpcException({
        message: 'El resultado de la inspección (result) es requerido',
        statusCode: statusCode.BAD_REQUEST,
      });
    }
  }

  private resolveServiceType(
    dto: SubmitInspectionReportDto,
    requestConnectionType: string | null,
  ): InspectionServiceType {
    if (dto.serviceType !== undefined && dto.serviceType !== null) {
      const normalized = dto.serviceType.trim().toUpperCase();
      if (!isInspectionServiceType(normalized)) {
        throw new InspectionReportDomainError(
          `serviceType (tipo_servicio) inválido '${dto.serviceType}'. Valores permitidos: ${INSPECTION_SERVICE_TYPES.join(', ')}`,
        );
      }
      return normalized;
    }

    if (dto.sewerDetail && dto.waterDetail) {
      throw new InspectionReportDomainError(
        'Debe especificar serviceType; no puede enviar waterDetail y sewerDetail simultáneamente',
      );
    }

    if (dto.sewerDetail) {
      return InspectionServiceType.ALCANTARILLADO;
    }

    if (dto.waterDetail || dto.connectionDiameter) {
      return InspectionServiceType.AGUA_POTABLE;
    }

    if (requestConnectionType) {
      const normalizedFromRequest = requestConnectionType.trim().toUpperCase();
      if (isInspectionServiceType(normalizedFromRequest)) {
        return normalizedFromRequest;
      }
    }

    return InspectionServiceType.AGUA_POTABLE;
  }

  private validateRoadSurfaceType(
    value: string | null | undefined,
  ): RoadSurfaceType {
    if (!value || !value.trim()) {
      return RoadSurfaceType.TIERRA;
    }
    const normalized = value.trim().toUpperCase();
    if (!isRoadSurfaceType(normalized)) {
      throw new InspectionReportDomainError(
        `roadSurfaceType (tipo_calzada) inválido '${value}'. Valores permitidos: ${ROAD_SURFACE_TYPES.join(', ')}`,
      );
    }
    return normalized;
  }

  private resolveRequiresStreetCrossing(
    dto: SubmitInspectionReportDto,
  ): boolean {
    const raw =
      dto.requiresStreetCrossing ??
      dto.waterDetail?.requiresStreetCrossing ??
      dto.sewerDetail?.requiresStreetCrossing;
    return Boolean(raw ?? false);
  }

  private resolveGeometryWkt(dto: SubmitInspectionReportDto): string | null {
    if (dto.geomAcometida && dto.geomAcometida.trim()) {
      const trimmed = dto.geomAcometida.trim();
      if (!WKT_POINT_REGEX.test(trimmed)) {
        throw new InspectionReportDomainError(
          'El campo geomAcometida debe tener formato WKT válido, por ejemplo: POINT(-78.1173 0.3517)',
        );
      }
      return trimmed;
    }

    const hasLongitude = dto.longitude !== null && dto.longitude !== undefined;
    const hasLatitude = dto.latitude !== null && dto.latitude !== undefined;

    if (!hasLongitude && !hasLatitude) {
      return null;
    }

    const lon = Number(dto.longitude);
    const lat = Number(dto.latitude);
    if (
      !hasLongitude ||
      !hasLatitude ||
      !Number.isFinite(lon) ||
      !Number.isFinite(lat)
    ) {
      throw new InspectionReportDomainError(
        'Para registrar coordenadas debe enviar longitude y latitude como valores numéricos válidos',
      );
    }

    return `POINT(${lon} ${lat})`;
  }

  private validateOptionalNonNegativeNumber(
    value: number | null | undefined,
    fieldName: string,
  ): number | null {
    if (value === null || value === undefined) return null;
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) {
      throw new InspectionReportDomainError(
        `El campo ${fieldName} debe ser un número mayor o igual a 0`,
      );
    }
    return numeric;
  }

  private resolveCompletedStatus(dto: SubmitInspectionReportDto): string {
    if (dto.completedStatus && dto.completedStatus.trim()) {
      return dto.completedStatus.trim();
    }
    if (
      typeof dto.completedStatusId === 'string' &&
      dto.completedStatusId.trim()
    ) {
      return dto.completedStatusId.trim();
    }
    return DEFAULT_COMPLETED_WORK_ORDER_STATUS;
  }

  private mapDomainErrorCodeToStatus(
    code: InspectionReportDomainError['code'],
  ): number {
    switch (code) {
      case 'NOT_FOUND':
        return statusCode.NOT_FOUND;
      case 'CONFLICT':
        return statusCode.CONFLICT;
      case 'INTERNAL_ERROR':
        return statusCode.INTERNAL_SERVER_ERROR;
      case 'VALIDATION_ERROR':
      default:
        return statusCode.BAD_REQUEST;
    }
  }
}
