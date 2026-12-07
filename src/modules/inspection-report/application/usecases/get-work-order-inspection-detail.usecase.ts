import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { InterfaceInspectionReportRepository } from '../../domain/contracts/inspection-report.interface.repository';
import { InspectionReportResponse } from '../../domain/schemas/dto/response/inspection-response';

@Injectable()
export class GetWorkOrderInspectionDetailByOrderCodeOrRequestNumberUseCase {
  constructor(
    @Inject('InterfaceInspectionReportRepository')
    private readonly repository: InterfaceInspectionReportRepository,
  ) {}

  async execute(
    orderCodeOrRequestNumber: string,
  ): Promise<InspectionReportResponse> {
    const report =
      await this.repository.getWorkOrderInspectionDetailByOrderCodeOrRequestNumber(
        orderCodeOrRequestNumber,
      );
    if (!report) {
      throw new RpcException({
        message:
          'Informe de inspección no encontrado para esta orden o solicitud',
        statusCode: statusCode.NOT_FOUND,
      });
    }
    return report;
  }
}
