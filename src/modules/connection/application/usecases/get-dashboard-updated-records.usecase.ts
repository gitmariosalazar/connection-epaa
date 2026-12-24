import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { InterfaceConnectionRepository } from '../../domain/contracts/connection.interface.repository';
import {
  DashboardUpdatedRecordsFilter,
  DashboardUpdatedRecordsQuery,
  InvalidAdvanceDashboardDateFilterError,
} from '../../domain/schemas/dto/request/advance-dashboard-stats.query';
import { DashboardUpdatedRecordsResponse } from '../../domain/schemas/dto/response/dashboard.response';

export interface IGetDashboardUpdatedRecordsUseCase {
  execute(
    query?: DashboardUpdatedRecordsQuery,
  ): Promise<DashboardUpdatedRecordsResponse>;
}

@Injectable()
export class GetDashboardUpdatedRecordsUseCase
  implements IGetDashboardUpdatedRecordsUseCase
{
  constructor(
    @Inject('ConnectionRepository')
    private readonly connectionRepository: InterfaceConnectionRepository,
  ) {}

  async execute(
    query?: DashboardUpdatedRecordsQuery,
  ): Promise<DashboardUpdatedRecordsResponse> {
    try {
      const filter = DashboardUpdatedRecordsFilter.fromQuery(query);
      return await this.connectionRepository.getDashboardUpdatedRecords(filter);
    } catch (error: unknown) {
      if (error instanceof InvalidAdvanceDashboardDateFilterError) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: error.message,
        });
      }

      if (error instanceof RpcException) {
        throw error;
      }

      throw new RpcException({
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
        message: 'Could not fetch dashboard updated records',
      });
    }
  }
}
