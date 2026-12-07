import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { InterfaceInstallationReportRepository } from '../../domain/contracts/installation-report.interface.repository';
import { InstallationReportModel } from '../../domain/schemas/models/InstallationReportModel';

@Injectable()
export class GetInstallationReportByWorkOrderUseCase {
  constructor(
    @Inject('InterfaceInstallationReportRepository')
    private readonly repository: InterfaceInstallationReportRepository,
  ) {}

  async execute(workOrderId: string): Promise<InstallationReportModel> {
    const report = await this.repository.getReportByWorkOrderId(workOrderId);
    if (!report) {
      throw new RpcException({
        message: 'Informe de instalación no encontrado para esta orden',
        statusCode: statusCode.NOT_FOUND,
      });
    }
    return report;
  }
}
