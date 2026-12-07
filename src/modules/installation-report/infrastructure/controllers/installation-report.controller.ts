import { Controller, Get, Post } from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { SubmitInstallationReportDto } from '../../application/dto/request/submit-installation-report.dto';
import { InstallationReportResponseDto } from '../../application/dto/response/installation-report.response.dto';
import {
  GetInstallationReportByWorkOrderUseCase,
  GetWorkOrderInstallationDetailByOrderCodeOrRequestNumberUseCase,
  SubmitInstallationReportUseCase,
} from '../../application/usecases/InstallationReportUseCases';
import { InstallationReportResponse } from '../../domain/schemas/dto/response/installation-response';

const WORK_ORDER_COMPLETED_STATUS = 'INSTALACION_EJECUTADA';

@Controller('installation-reports')
export class InstallationReportController {
  constructor(
    private readonly submitInstallationReportUseCase: SubmitInstallationReportUseCase,
    private readonly getInstallationReportByWorkOrderUseCase: GetInstallationReportByWorkOrderUseCase,
    private readonly getInstallationReportByOrderCodeOrRequestNumberUseCase: GetWorkOrderInstallationDetailByOrderCodeOrRequestNumberUseCase,
  ) {}

  @Post()
  @MessagePattern('installation_report.submit')
  async submitReport(
    @Payload() dto: SubmitInstallationReportDto,
  ): Promise<InstallationReportResponseDto> {
    const technicianId = dto.userId;
    if (!technicianId || !technicianId.trim()) {
      throw new RpcException({
        message: 'El identificador del técnico (userId) es requerido',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    const report = await this.submitInstallationReportUseCase.execute(
      dto,
      technicianId,
      WORK_ORDER_COMPLETED_STATUS,
    );

    return new InstallationReportResponseDto(report);
  }

  @Get(':workOrderId')
  @MessagePattern('installation_report.get')
  async getReportByWorkOrder(
    @Payload() payload: { workOrderId: string },
  ): Promise<InstallationReportResponseDto> {
    const report = await this.getInstallationReportByWorkOrderUseCase.execute(
      payload.workOrderId,
    );
    return new InstallationReportResponseDto(report);
  }

  @Get('by-order-code-or-request-number/:orderCodeOrRequestNumber')
  @MessagePattern('installation_report.get-by-order-code-or-request-number')
  async getReportByOrderCodeOrRequestNumber(
    @Payload() payload: { orderCodeOrRequestNumber: string },
  ): Promise<InstallationReportResponse> {
    return await this.getInstallationReportByOrderCodeOrRequestNumberUseCase.execute(
      payload.orderCodeOrRequestNumber,
    );
  }
}
