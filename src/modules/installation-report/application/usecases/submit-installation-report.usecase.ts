import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { InterfaceInstallationReportRepository } from '../../domain/contracts/installation-report.interface.repository';
import {
  INSTALLATION_SERVICE_TYPES,
  InstallationServiceType,
  isInstallationServiceType,
} from '../../domain/enums/installation-report.enums';
import { InstallationReportDomainError } from '../../domain/errors/installation-report.domain-error';
import {
  IInstallationDetailPolicyRegistry,
  INSTALLATION_DETAIL_POLICY_REGISTRY,
} from '../../domain/policies/installation-detail-policy.registry';
import { InstallationReportModel } from '../../domain/schemas/models/InstallationReportModel';
import { SubmitInstallationReportDto } from '../dto/request/submit-installation-report.dto';

@Injectable()
export class SubmitInstallationReportUseCase {
  constructor(
    @Inject('InterfaceInstallationReportRepository')
    private readonly repository: InterfaceInstallationReportRepository,
    @Inject(INSTALLATION_DETAIL_POLICY_REGISTRY)
    private readonly policyRegistry: IInstallationDetailPolicyRegistry,
  ) {}

  async execute(
    dto: SubmitInstallationReportDto,
    technicianId: string,
    completedStatus: string,
  ): Promise<InstallationReportModel> {
    this.validateRequiredEnvelope(dto, technicianId);

    const context = await this.repository.resolveWorkOrderContext(
      dto.workOrderId,
    );
    if (!context) {
      throw new RpcException({
        message:
          'No se encontró una solicitud asociada a esta orden de trabajo',
        statusCode: statusCode.NOT_FOUND,
      });
    }

    let report: InstallationReportModel;
    try {
      const serviceType = this.resolveServiceType(dto, context.connectionType);
      const normalizedResult = dto.result.trim();
      const isSuccessful = normalizedResult.toUpperCase() === 'EXITOSO';

      const policy = this.policyRegistry.getPolicy(serviceType);
      const { waterDetail, sewerDetail } = policy.validateAndBuild({
        isSuccessful,
        waterDetail: dto.waterDetail,
        sewerDetail: dto.sewerDetail,
        legacyWater: {
          meterNumber: dto.meterNumber,
          initialReading: dto.initialReading,
          securitySeal: dto.securitySeal,
          connectionDiameter: dto.connectionDiameter,
          geomMeter: dto.geomMeter,
        },
      });

      report = new InstallationReportModel({
        reportId: null,
        workOrderId: dto.workOrderId.trim(),
        solicitudId: context.solicitudId,
        serviceType,
        result: normalizedResult,
        installationDate: null,
        waterDetail,
        sewerDetail,
        finalConditions: dto.finalConditions?.trim() || null,
        observations: dto.observations?.trim() || null,
        clientSignatureUrl: dto.clientSignatureUrl?.trim() || null,
        approved: null,
        approverId: null,
        approvalDate: null,
        createdAt: null,
        updatedAt: null,
      });
    } catch (error) {
      if (error instanceof InstallationReportDomainError) {
        throw new RpcException({
          message: error.message,
          statusCode: this.mapDomainErrorCodeToStatus(error.code),
        });
      }
      throw error;
    }

    // 1. Guardar informe (cabecera + detalle 1:1 en transacción atómica)
    const saved = await this.repository.createInstallationReport(report);
    if (!saved) {
      throw new RpcException({
        message: 'No se pudo guardar el informe de instalación',
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
      });
    }

    // 2. Cerrar OT en work_orders
    await this.repository.closeWorkOrder(
      dto.workOrderId,
      completedStatus,
      technicianId,
    );

    const newStatus =
      saved.result.toUpperCase() === 'EXITOSO'
        ? 'INSTALACION_COMPLETADA'
        : 'INSTALACION_FALLIDA';

    if (!saved.solicitudId) {
      throw new RpcException({
        message:
          'No se pudo determinar la solicitud asociada a esta orden de trabajo',
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
      });
    }

    // 3. Transición de estado (siempre via función BD)
    await this.repository.changeRequestStatus(
      saved.solicitudId,
      newStatus,
      technicianId,
      `Informe de instalación (${saved.serviceType}) enviado.`,
    );

    return saved;
  }

  private validateRequiredEnvelope(
    dto: SubmitInstallationReportDto,
    technicianId: string,
  ): void {
    if (!technicianId || !technicianId.trim()) {
      throw new RpcException({
        message: 'El identificador del técnico (userId) es requerido',
        statusCode: statusCode.BAD_REQUEST,
      });
    }
    if (!dto.workOrderId || !dto.workOrderId.trim()) {
      throw new RpcException({
        message:
          'El identificador de la orden de trabajo (workOrderId) es requerido',
        statusCode: statusCode.BAD_REQUEST,
      });
    }
    if (!dto.result || !dto.result.trim()) {
      throw new RpcException({
        message: 'El resultado de la instalación (result) es requerido',
        statusCode: statusCode.BAD_REQUEST,
      });
    }
  }

  private resolveServiceType(
    dto: SubmitInstallationReportDto,
    requestConnectionType: string | null,
  ): InstallationServiceType {
    if (dto.serviceType !== undefined && dto.serviceType !== null) {
      const normalized = dto.serviceType.trim().toUpperCase();
      if (!isInstallationServiceType(normalized)) {
        throw new InstallationReportDomainError(
          `serviceType (tipo_servicio) inválido '${dto.serviceType}'. Valores permitidos: ${INSTALLATION_SERVICE_TYPES.join(', ')}`,
        );
      }
      return normalized;
    }

    if (dto.sewerDetail && dto.waterDetail) {
      throw new InstallationReportDomainError(
        'Debe especificar serviceType cuando envía detalles; no puede combinar waterDetail y sewerDetail simultáneamente',
      );
    }

    if (dto.sewerDetail) {
      return InstallationServiceType.ALCANTARILLADO;
    }

    const hasWaterPayload = Boolean(
      dto.waterDetail ||
      dto.meterNumber ||
      dto.securitySeal ||
      dto.connectionDiameter ||
      dto.geomMeter ||
      dto.initialReading !== undefined,
    );
    if (hasWaterPayload) {
      return InstallationServiceType.AGUA_POTABLE;
    }

    if (requestConnectionType) {
      const normalizedFromRequest = requestConnectionType.trim().toUpperCase();
      if (isInstallationServiceType(normalizedFromRequest)) {
        return normalizedFromRequest;
      }
    }

    return InstallationServiceType.AGUA_POTABLE;
  }

  private mapDomainErrorCodeToStatus(
    code: InstallationReportDomainError['code'],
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
