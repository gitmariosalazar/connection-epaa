import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { InterfaceInspectionReportRepository } from '../../domain/contracts/inspection-report.interface.repository';
import { InspectionReportModel } from '../../domain/schemas/models/InspectionReportModel';

@Injectable()
export class GetInspectionReportByWorkOrderUseCase {
  constructor(
    @Inject('InterfaceInspectionReportRepository')
    private readonly repository: InterfaceInspectionReportRepository,
  ) {}

  async execute(workOrderId: string): Promise<InspectionReportModel> {
    const report = await this.repository.getReportByWorkOrderId(workOrderId);
    if (!report) {
      throw new RpcException({
        message: 'Informe de inspección no encontrado para esta orden',
        statusCode: statusCode.NOT_FOUND,
      });
    }
    return report;
  }
}
