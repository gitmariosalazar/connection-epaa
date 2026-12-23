import { Controller, Get, Patch, Post } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { ApproveInspectionReportDto } from '../../application/dto/request/approve-inspection-report.dto';
import { SubmitInspectionReportDto } from '../../application/dto/request/submit-inspection-report.dto';
import { UploadSignedInspectionReportDto } from '../../application/dto/request/upload-signed-inspection-report.dto';
import { InspectionReportResponseDto } from '../../application/dto/response/inspection-report.response.dto';
import {
  ApproveInspectionReportUseCase,
  GetInspectionReportByWorkOrderUseCase,
  GetWorkOrderInspectionDetailByOrderCodeOrRequestNumberUseCase,
  SubmitInspectionReportUseCase,
  UploadSignedInspectionReportUseCase,
  type UploadSignedInspectionReportResult,
} from '../../application/usecases/InspectionReportUseCases';
import { InspectionReportResponse } from '../../domain/schemas/dto/response/inspection-response';

@Controller('inspection-report')
export class InspectionReportController {
  constructor(
    private readonly submitUseCase: SubmitInspectionReportUseCase,
    private readonly approveUseCase: ApproveInspectionReportUseCase,
    private readonly uploadSignedUseCase: UploadSignedInspectionReportUseCase,
    private readonly getByWorkOrderUseCase: GetInspectionReportByWorkOrderUseCase,
    private readonly getReportUseCase: GetWorkOrderInspectionDetailByOrderCodeOrRequestNumberUseCase,
  ) {}

  /** FASE 8: POST /inspection-report/ordenes/:workOrderId/informe */
  @Post('ordenes/:workOrderId/informe')
  @MessagePattern('inspection_report.submit')
  async submitReport(
    @Payload() dto: SubmitInspectionReportDto,
  ): Promise<InspectionReportResponseDto> {
    const saved = await this.submitUseCase.execute(dto);
    return new InspectionReportResponseDto(saved);
  }

  /** FASE 9 (previo al dictamen): PATCH /inspection-report/informes/:reportId/documento-firmado */
  @Patch('informes/:reportId/documento-firmado')
  @MessagePattern('inspection_report.upload_signed_document')
  async uploadSignedDocument(
    @Payload() dto: UploadSignedInspectionReportDto,
  ): Promise<UploadSignedInspectionReportResult> {
    return await this.uploadSignedUseCase.execute(dto);
  }

  /** FASE 9: PATCH /inspection-report/informes/:reportId/aprobar */
  @Patch('informes/:reportId/aprobar')
  @MessagePattern('inspection_report.approve')
  async approveReport(
    @Payload() dto: ApproveInspectionReportDto,
  ): Promise<{ solicitudId: string; newStatus: string }> {
    return await this.approveUseCase.execute(dto);
  }

  @Get('ordenes-trabajo/:workOrderId/informe')
  @MessagePattern('inspection_report.get')
  async getReportByWorkOrder(
    @Payload() payload: { workOrderId: string },
  ): Promise<InspectionReportResponseDto> {
    const report = await this.getByWorkOrderUseCase.execute(
      payload.workOrderId,
    );
    return new InspectionReportResponseDto(report);
  }

  @Get('ordenes/:orderCodeOrRequestNumber/informe')
  @MessagePattern('inspection_report.get-by-order-code-or-request-number')
  async getReportByOrderCodeOrRequestNumber(
    @Payload() payload: { orderCodeOrRequestNumber: string },
  ): Promise<InspectionReportResponse> {
    return await this.getReportUseCase.execute(
      payload.orderCodeOrRequestNumber,
    );
  }
}
