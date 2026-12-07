import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  BENEFIT_PROCESS_REPOSITORY,
  IBenefitProcessRepository,
} from '../../domain/contracts/benefit-process.interface.repository';
import { BenefitRecordResponseDto } from '../dto/response/benefit-process.responses';
import { BenefitProcessMapper } from '../mappers/benefit-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

@Injectable()
export class GetBenefitRecordsByConnectionUseCase {
  constructor(
    @Inject(BENEFIT_PROCESS_REPOSITORY)
    private readonly repository: IBenefitProcessRepository,
  ) {}

  async execute(connectionId: string): Promise<BenefitRecordResponseDto[]> {
    const cleaned = connectionId?.trim();
    if (!cleaned) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'connectionId es obligatorio.',
      });
    }

    const records =
      await this.repository.findBenefitRecordsByConnectionId(cleaned);
    return records.map((rec) =>
      BenefitProcessMapper.toBenefitRecordResponse(rec),
    );
  }
}
