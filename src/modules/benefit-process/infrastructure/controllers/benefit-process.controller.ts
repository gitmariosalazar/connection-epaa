import { Controller, Logger } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { BENEFIT_PROCESS_KAFKA_PATTERNS } from '../../domain/constants/benefit-process.constants';
import { GetBenefitRequirementsUseCase } from '../../application/usecases/GetBenefitRequirementsUseCase';
import { SubmitBenefitRequestUseCase } from '../../application/usecases/SubmitBenefitRequestUseCase';
import { ValidateBenefitDocumentsUseCase } from '../../application/usecases/ValidateBenefitDocumentsUseCase';
import { ResubmitBenefitDocumentsUseCase } from '../../application/usecases/ResubmitBenefitDocumentsUseCase';
import { AdvanceBenefitStatusUseCase } from '../../application/usecases/AdvanceBenefitStatusUseCase';
import { ExecuteDirectBenefitUseCase } from '../../application/usecases/ExecuteDirectBenefitUseCase';
import { RevokeBenefitUseCase } from '../../application/usecases/RevokeBenefitUseCase';
import { GetConnectionBenefitStatusUseCase } from '../../application/usecases/GetConnectionBenefitStatusUseCase';
import { ListBenefitRequestsUseCase } from '../../application/usecases/ListBenefitRequestsUseCase';
import { GetBenefitRequestDetailUseCase } from '../../application/usecases/GetBenefitRequestDetailUseCase';
import { ListBenefitRecordsUseCase } from '../../application/usecases/ListBenefitRecordsUseCase';
import { GetBenefitRecordsByConnectionUseCase } from '../../application/usecases/GetBenefitRecordsByConnectionUseCase';
import {
  AdvanceBenefitStatusDto,
  ExecuteDirectBenefitDto,
  GetBenefitRequirementsDto,
  ListBenefitRecordsDto,
  ListBenefitRequestsDto,
  ResubmitBenefitDocumentsDto,
  RevokeBenefitDto,
  SubmitBenefitRequestDto,
  ValidateBenefitDocumentsDto,
} from '../../application/dto/request/benefit-process.requests';

/**
 * BenefitProcessController — Adaptador de entrada Kafka para Beneficios Sociales (Trámites 5 y 6).
 * SRP: Únicamente traduce mensajes Kafka a llamadas de Casos de Uso.
 */
@Controller()
export class BenefitProcessController {
  private readonly logger = new Logger(BenefitProcessController.name);

  constructor(
    private readonly getRequirementsUseCase: GetBenefitRequirementsUseCase,
    private readonly submitRequestUseCase: SubmitBenefitRequestUseCase,
    private readonly validateDocumentsUseCase: ValidateBenefitDocumentsUseCase,
    private readonly resubmitDocumentsUseCase: ResubmitBenefitDocumentsUseCase,
    private readonly advanceStatusUseCase: AdvanceBenefitStatusUseCase,
    private readonly executeDirectBenefitUseCase: ExecuteDirectBenefitUseCase,
    private readonly revokeBenefitUseCase: RevokeBenefitUseCase,
    private readonly getConnectionStatusUseCase: GetConnectionBenefitStatusUseCase,
    private readonly listRequestsUseCase: ListBenefitRequestsUseCase,
    private readonly getRequestDetailUseCase: GetBenefitRequestDetailUseCase,
    private readonly listRecordsUseCase: ListBenefitRecordsUseCase,
    private readonly getRecordsByConnectionUseCase: GetBenefitRecordsByConnectionUseCase,
  ) {}

  @MessagePattern(BENEFIT_PROCESS_KAFKA_PATTERNS.GET_REQUIREMENTS)
  async getRequirements(@Payload() dto?: GetBenefitRequirementsDto) {
    this.logger.log(`📥 [${BENEFIT_PROCESS_KAFKA_PATTERNS.GET_REQUIREMENTS}]`);
    return await this.getRequirementsUseCase.execute(dto);
  }

  @MessagePattern(BENEFIT_PROCESS_KAFKA_PATTERNS.SUBMIT_REQUEST)
  async submitRequest(@Payload() dto: SubmitBenefitRequestDto) {
    this.logger.log(
      `📥 [${BENEFIT_PROCESS_KAFKA_PATTERNS.SUBMIT_REQUEST}] connection=${dto.connectionId} | type=${dto.benefitType}`,
    );
    return await this.submitRequestUseCase.execute(dto);
  }

  @MessagePattern(BENEFIT_PROCESS_KAFKA_PATTERNS.VALIDATE_DOCUMENTS)
  async validateDocuments(@Payload() dto: ValidateBenefitDocumentsDto) {
    this.logger.log(
      `📥 [${BENEFIT_PROCESS_KAFKA_PATTERNS.VALIDATE_DOCUMENTS}] requestId=${dto.requestId}`,
    );
    return await this.validateDocumentsUseCase.execute(dto);
  }

  @MessagePattern(BENEFIT_PROCESS_KAFKA_PATTERNS.RESUBMIT_DOCUMENTS)
  async resubmitDocuments(@Payload() dto: ResubmitBenefitDocumentsDto) {
    this.logger.log(
      `📥 [${BENEFIT_PROCESS_KAFKA_PATTERNS.RESUBMIT_DOCUMENTS}] requestId=${dto.requestId}`,
    );
    return await this.resubmitDocumentsUseCase.execute(dto);
  }

  @MessagePattern(BENEFIT_PROCESS_KAFKA_PATTERNS.ADVANCE_STATUS)
  async advanceStatus(@Payload() dto: AdvanceBenefitStatusDto) {
    this.logger.log(
      `📥 [${BENEFIT_PROCESS_KAFKA_PATTERNS.ADVANCE_STATUS}] requestId=${dto.requestId} -> ${dto.targetStatus}`,
    );
    return await this.advanceStatusUseCase.execute(dto);
  }

  @MessagePattern(BENEFIT_PROCESS_KAFKA_PATTERNS.EXECUTE_DIRECT_BENEFIT)
  async executeDirectBenefit(@Payload() dto: ExecuteDirectBenefitDto) {
    this.logger.log(
      `📥 [${BENEFIT_PROCESS_KAFKA_PATTERNS.EXECUTE_DIRECT_BENEFIT}] connection=${dto.connectionId} | type=${dto.benefitType}`,
    );
    return await this.executeDirectBenefitUseCase.execute(dto);
  }

  @MessagePattern(BENEFIT_PROCESS_KAFKA_PATTERNS.REVOKE_BENEFIT)
  async revokeBenefit(@Payload() dto: RevokeBenefitDto) {
    this.logger.log(
      `📥 [${BENEFIT_PROCESS_KAFKA_PATTERNS.REVOKE_BENEFIT}] benefitId=${dto.benefitId}`,
    );
    return await this.revokeBenefitUseCase.execute(dto);
  }

  @MessagePattern(BENEFIT_PROCESS_KAFKA_PATTERNS.GET_CONNECTION_STATUS)
  async getConnectionStatus(
    @Payload() payload: { connectionId: string } | string,
  ) {
    const connectionId =
      typeof payload === 'string' ? payload : payload?.connectionId;
    return await this.getConnectionStatusUseCase.execute(connectionId);
  }

  @MessagePattern(BENEFIT_PROCESS_KAFKA_PATTERNS.LIST_REQUESTS)
  async listRequests(@Payload() dto?: ListBenefitRequestsDto) {
    return await this.listRequestsUseCase.execute(dto ?? {});
  }

  @MessagePattern(BENEFIT_PROCESS_KAFKA_PATTERNS.GET_REQUEST_DETAIL)
  async getRequestDetail(@Payload() payload: { requestId: string } | string) {
    const requestId =
      typeof payload === 'string' ? payload : payload?.requestId;
    return await this.getRequestDetailUseCase.execute(requestId);
  }

  @MessagePattern(BENEFIT_PROCESS_KAFKA_PATTERNS.LIST_RECORDS)
  async listRecords(@Payload() dto?: ListBenefitRecordsDto) {
    return await this.listRecordsUseCase.execute(dto ?? {});
  }

  @MessagePattern(BENEFIT_PROCESS_KAFKA_PATTERNS.GET_RECORDS_BY_CONNECTION)
  async getRecordsByConnection(
    @Payload() payload: { connectionId: string } | string,
  ) {
    const connectionId =
      typeof payload === 'string' ? payload : payload?.connectionId;
    return await this.getRecordsByConnectionUseCase.execute(connectionId);
  }
}
