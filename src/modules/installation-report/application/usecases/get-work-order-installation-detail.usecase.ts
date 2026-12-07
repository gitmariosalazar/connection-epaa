import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { InterfaceInstallationReportRepository } from '../../domain/contracts/installation-report.interface.repository';
import { InstallationReportResponse } from '../../domain/schemas/dto/response/installation-response';

@Injectable()
export class GetWorkOrderInstallationDetailByOrderCodeOrRequestNumberUseCase {
  constructor(
    @Inject('InterfaceInstallationReportRepository')
    private readonly repository: InterfaceInstallationReportRepository,
  ) {}

  async execute(
    orderCodeOrRequestNumber: string,
  ): Promise<InstallationReportResponse> {
    const report =
      await this.repository.getWorkOrderInstallationDetailByOrderCodeOrRequestNumber(
        orderCodeOrRequestNumber,
      );
    if (!report) {
      throw new RpcException({
        message:
          'Informe de instalación no encontrado para esta orden o solicitud',
        statusCode: statusCode.NOT_FOUND,
      });
    }
    return report;
  }
}
