import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { InterfaceInspectionReportRepository } from '../../domain/contracts/inspection-report.interface.repository';
import { ApproveInspectionReportDto } from '../dto/request/approve-inspection-report.dto';

/**
 * Fase 9: Aprobación Técnica (INFORME_APROBADO / RECHAZADA_TECNICA)
 */
@Injectable()
export class ApproveInspectionReportUseCase {
  constructor(
    @Inject('InterfaceInspectionReportRepository')
    private readonly repository: InterfaceInspectionReportRepository,
    @Inject('INotificationPort')
    private readonly notification: INotificationPort,
  ) {}

  async execute(
    dto: ApproveInspectionReportDto,
  ): Promise<{ solicitudId: string; newStatus: string }> {
    const existingSignedState =
      await this.repository.getSignedReportUrlByReportId(dto.reportId);

    if (!existingSignedState) {
      throw new RpcException({
        message: `Informe ${dto.reportId} no encontrado`,
        statusCode: statusCode.NOT_FOUND,
      });
    }

    if (!existingSignedState.signedReportUrl?.trim()) {
      throw new RpcException({
        message:
          'Debe cargar la solicitud/informe técnico PDF firmado antes de emitir el dictamen.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    const result = await this.repository.approveInspectionReport(
      dto.reportId,
      dto.approved,
      dto.rejectionReason ?? null,
      dto.approverId,
    );
    if (!result) {
      throw new RpcException({
        message: `Informe ${dto.reportId} no encontrado`,
        statusCode: statusCode.NOT_FOUND,
      });
    }

    const newStatus = dto.approved ? 'INFORME_APROBADO' : 'RECHAZADA_TECNICA';
    const comment = dto.approved
      ? 'Informe técnico aprobado — factibilidad confirmada'
      : `Informe técnico rechazado: ${dto.rejectionReason ?? 'Sin motivo especificado'}`;

    await this.repository.changeRequestStatus(
      result.solicitudId,
      newStatus,
      dto.approverId,
      comment,
    );

    const clientId = await this.repository.getClientIdBySolicitud(
      result.solicitudId,
    );

    if (clientId) {
      if (newStatus === 'INFORME_APROBADO') {
        this.notification.notifyInformeAprobado(clientId, result.solicitudId);
      } else {
        this.notification.notifyInformeRechazado(
          clientId,
          result.solicitudId,
          dto.rejectionReason ??
            'El informe técnico no cumple con los requisitos de factibilidad.',
        );
      }
    }

    return { solicitudId: result.solicitudId, newStatus };
  }
}
