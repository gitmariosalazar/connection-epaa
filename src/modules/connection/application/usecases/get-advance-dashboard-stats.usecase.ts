import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { InterfaceConnectionRepository } from '../../domain/contracts/connection.interface.repository';
import {
  AdvanceDashboardDateFilter,
  AdvanceDashboardStatsQuery,
  InvalidAdvanceDashboardDateFilterError,
} from '../../domain/schemas/dto/request/advance-dashboard-stats.query';
import { DashboardAdvanceResponse } from '../../domain/schemas/dto/response/dashboard.response';

export interface IGetAdvanceDashboardStatsUseCase {
  execute(
    query?: AdvanceDashboardStatsQuery,
  ): Promise<DashboardAdvanceResponse>;
}

@Injectable()
export class GetAdvanceDashboardStatsUseCase implements IGetAdvanceDashboardStatsUseCase {
  constructor(
    @Inject('ConnectionRepository')
    private readonly connectionRepository: InterfaceConnectionRepository,
  ) {}

  async execute(
    query?: AdvanceDashboardStatsQuery,
  ): Promise<DashboardAdvanceResponse> {
    try {
      const filter = AdvanceDashboardDateFilter.fromQuery(query);
      return await this.connectionRepository.getAdvanceDashboardStats(filter);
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
        message: 'Could not fetch dashboard advancement stats',
      });
    }
  }
}
