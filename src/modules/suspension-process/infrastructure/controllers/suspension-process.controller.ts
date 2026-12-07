import { Controller, Logger } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { SUSPENSION_PROCESS_KAFKA_PATTERNS } from '../../domain/constants/suspension-process.constants';
import { GetSuspensionRequirementsUseCase } from '../../application/usecases/GetSuspensionRequirementsUseCase';
import { SubmitSuspensionRequestUseCase } from '../../application/usecases/SubmitSuspensionRequestUseCase';
import { ValidateSuspensionDocumentsUseCase } from '../../application/usecases/ValidateSuspensionDocumentsUseCase';
import { ResubmitSuspensionDocumentsUseCase } from '../../application/usecases/ResubmitSuspensionDocumentsUseCase';
import { UploadSuspensionPaymentReceiptUseCase } from '../../application/usecases/UploadSuspensionPaymentReceiptUseCase';
import { ValidateSuspensionPaymentReceiptUseCase } from '../../application/usecases/ValidateSuspensionPaymentReceiptUseCase';
import { IssueSuspensionCutOrderUseCase } from '../../application/usecases/IssueSuspensionCutOrderUseCase';
import { UploadSuspensionFieldEvidenceUseCase } from '../../application/usecases/UploadSuspensionFieldEvidenceUseCase';
import { AdvanceSuspensionStatusUseCase } from '../../application/usecases/AdvanceSuspensionStatusUseCase';
import { ExecuteDirectSuspensionUseCase } from '../../application/usecases/ExecuteDirectSuspensionUseCase';
import { GetConnectionSuspensionStatusUseCase } from '../../application/usecases/GetConnectionSuspensionStatusUseCase';
import { GetSuspensionHistoryUseCase } from '../../application/usecases/GetSuspensionHistoryUseCase';
import { GetSuspensionHistoryByConnectionUseCase } from '../../application/usecases/GetSuspensionHistoryByConnectionUseCase';
import { ListSuspensionRequestsUseCase } from '../../application/usecases/ListSuspensionRequestsUseCase';
import { GetSuspensionRequestDetailUseCase } from '../../application/usecases/GetSuspensionRequestDetailUseCase';
import {
  AdvanceSuspensionStatusDto,
  ExecuteDirectSuspensionDto,
  IssueSuspensionCutOrderDto,
  ListSuspensionHistoryDto,
  ListSuspensionRequestsDto,
  ResubmitSuspensionDocumentsDto,
  SubmitSuspensionRequestDto,
  UploadSuspensionFieldEvidenceDto,
  UploadSuspensionPaymentReceiptDto,
  ValidateSuspensionDocumentsDto,
  ValidateSuspensionPaymentReceiptDto,
} from '../../application/dto/request/suspension-process.requests';

/**
 * SuspensionProcessController — Adaptador de entrada Kafka para el Trámite 7 (SUSPENSION_SERVICIO).
 * SRP: Únicamente traduce mensajes Kafka a llamadas de Casos de Uso.
 */
@Controller()
export class SuspensionProcessController {
  private readonly logger = new Logger(SuspensionProcessController.name);

  constructor(
    private readonly getRequirementsUseCase: GetSuspensionRequirementsUseCase,
    private readonly submitRequestUseCase: SubmitSuspensionRequestUseCase,
    private readonly validateDocumentsUseCase: ValidateSuspensionDocumentsUseCase,
    private readonly resubmitDocumentsUseCase: ResubmitSuspensionDocumentsUseCase,
    private readonly uploadPaymentReceiptUseCase: UploadSuspensionPaymentReceiptUseCase,
    private readonly validatePaymentReceiptUseCase: ValidateSuspensionPaymentReceiptUseCase,
    private readonly issueCutOrderUseCase: IssueSuspensionCutOrderUseCase,
    private readonly uploadFieldEvidenceUseCase: UploadSuspensionFieldEvidenceUseCase,
    private readonly advanceStatusUseCase: AdvanceSuspensionStatusUseCase,
    private readonly executeDirectSuspensionUseCase: ExecuteDirectSuspensionUseCase,
    private readonly getConnectionStatusUseCase: GetConnectionSuspensionStatusUseCase,
    private readonly getSuspensionHistoryUseCase: GetSuspensionHistoryUseCase,
    private readonly getHistoryByConnectionUseCase: GetSuspensionHistoryByConnectionUseCase,
    private readonly listRequestsUseCase: ListSuspensionRequestsUseCase,
    private readonly getRequestDetailUseCase: GetSuspensionRequestDetailUseCase,
  ) {}

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.GET_REQUIREMENTS)
  async getRequirements() {
    this.logger.log(
      `📥 [${SUSPENSION_PROCESS_KAFKA_PATTERNS.GET_REQUIREMENTS}]`,
    );
    return await this.getRequirementsUseCase.execute();
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.SUBMIT_REQUEST)
  async submitRequest(@Payload() dto: SubmitSuspensionRequestDto) {
    this.logger.log(
      `📥 [${SUSPENSION_PROCESS_KAFKA_PATTERNS.SUBMIT_REQUEST}] connection=${dto.connectionId} | type=${dto.suspensionType}`,
    );
    return await this.submitRequestUseCase.execute(dto);
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.VALIDATE_DOCUMENTS)
  async validateDocuments(@Payload() dto: ValidateSuspensionDocumentsDto) {
    this.logger.log(
      `📥 [${SUSPENSION_PROCESS_KAFKA_PATTERNS.VALIDATE_DOCUMENTS}] requestId=${dto.requestId}`,
    );
    return await this.validateDocumentsUseCase.execute(dto);
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.RESUBMIT_DOCUMENTS)
  async resubmitDocuments(@Payload() dto: ResubmitSuspensionDocumentsDto) {
    this.logger.log(
      `📥 [${SUSPENSION_PROCESS_KAFKA_PATTERNS.RESUBMIT_DOCUMENTS}] requestId=${dto.requestId}`,
    );
    return await this.resubmitDocumentsUseCase.execute(dto);
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.UPLOAD_PAYMENT_RECEIPT)
  async uploadPaymentReceipt(
    @Payload() dto: UploadSuspensionPaymentReceiptDto,
  ) {
    this.logger.log(
      `📥 [${SUSPENSION_PROCESS_KAFKA_PATTERNS.UPLOAD_PAYMENT_RECEIPT}] requestId=${dto.requestId}`,
    );
    return await this.uploadPaymentReceiptUseCase.execute(dto);
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.VALIDATE_PAYMENT_RECEIPT)
  async validatePaymentReceipt(
    @Payload() dto: ValidateSuspensionPaymentReceiptDto,
  ) {
    this.logger.log(
      `📥 [${SUSPENSION_PROCESS_KAFKA_PATTERNS.VALIDATE_PAYMENT_RECEIPT}] requestId=${dto.requestId} | decision=${dto.decision}`,
    );
    return await this.validatePaymentReceiptUseCase.execute(dto);
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.ISSUE_CUT_ORDER)
  async issueCutOrder(@Payload() dto: IssueSuspensionCutOrderDto) {
    this.logger.log(
      `📥 [${SUSPENSION_PROCESS_KAFKA_PATTERNS.ISSUE_CUT_ORDER}] requestId=${dto.requestId} | technician=${dto.technicianId ?? 'unassigned'}`,
    );
    return await this.issueCutOrderUseCase.execute(dto);
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.UPLOAD_FIELD_EVIDENCE)
  async uploadFieldEvidence(@Payload() dto: UploadSuspensionFieldEvidenceDto) {
    this.logger.log(
      `📥 [${SUSPENSION_PROCESS_KAFKA_PATTERNS.UPLOAD_FIELD_EVIDENCE}] requestId=${dto.requestId}`,
    );
    return await this.uploadFieldEvidenceUseCase.execute(dto);
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.ADVANCE_STATUS)
  async advanceStatus(@Payload() dto: AdvanceSuspensionStatusDto) {
    this.logger.log(
      `📥 [${SUSPENSION_PROCESS_KAFKA_PATTERNS.ADVANCE_STATUS}] requestId=${dto.requestId} -> ${dto.targetStatus}`,
    );
    return await this.advanceStatusUseCase.execute(dto);
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.EXECUTE_DIRECT_SUSPENSION)
  async executeDirectSuspension(@Payload() dto: ExecuteDirectSuspensionDto) {
    this.logger.log(
      `📥 [${SUSPENSION_PROCESS_KAFKA_PATTERNS.EXECUTE_DIRECT_SUSPENSION}] connection=${dto.connectionId} | type=${dto.suspensionType}`,
    );
    return await this.executeDirectSuspensionUseCase.execute(dto);
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.GET_CONNECTION_STATUS)
  async getConnectionStatus(
    @Payload() payload: { connectionId: string } | string,
  ) {
    const connectionId =
      typeof payload === 'string' ? payload : payload?.connectionId;
    return await this.getConnectionStatusUseCase.execute(connectionId);
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.GET_SUSPENSION_HISTORY)
  async getSuspensionHistory(@Payload() dto?: ListSuspensionHistoryDto) {
    return await this.getSuspensionHistoryUseCase.execute(dto ?? {});
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.GET_HISTORY_BY_CONNECTION)
  async getHistoryByConnection(
    @Payload() payload: { connectionId: string } | string,
  ) {
    const connectionId =
      typeof payload === 'string' ? payload : payload?.connectionId;
    return await this.getHistoryByConnectionUseCase.execute(connectionId);
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.LIST_REQUESTS)
  async listRequests(@Payload() dto?: ListSuspensionRequestsDto) {
    return await this.listRequestsUseCase.execute(dto ?? {});
  }

  @MessagePattern(SUSPENSION_PROCESS_KAFKA_PATTERNS.GET_REQUEST_DETAIL)
  async getRequestDetail(@Payload() payload: { requestId: string } | string) {
    const requestId =
      typeof payload === 'string' ? payload : payload?.requestId;
    return await this.getRequestDetailUseCase.execute(requestId);
  }
}
