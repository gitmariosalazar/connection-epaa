import { Controller, Logger } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { OWNER_PROCESS_KAFKA_PATTERNS } from '../../domain/constants/owner-process.constants';
import { GetOwnerChangeRequirementsUseCase } from '../../application/usecases/GetOwnerChangeRequirementsUseCase';
import { SubmitOwnerChangeRequestUseCase } from '../../application/usecases/SubmitOwnerChangeRequestUseCase';
import { ValidateOwnerChangeDocumentsUseCase } from '../../application/usecases/ValidateOwnerChangeDocumentsUseCase';
import { ResubmitOwnerChangeDocumentsUseCase } from '../../application/usecases/ResubmitOwnerChangeDocumentsUseCase';
import { UploadOwnerPaymentReceiptUseCase } from '../../application/usecases/UploadOwnerPaymentReceiptUseCase';
import { ValidateOwnerPaymentReceiptUseCase } from '../../application/usecases/ValidateOwnerPaymentReceiptUseCase';
import { AdvanceOwnerChangeStatusUseCase } from '../../application/usecases/AdvanceOwnerChangeStatusUseCase';
import { ExecuteDirectOwnerChangeUseCase } from '../../application/usecases/ExecuteDirectOwnerChangeUseCase';
import { GetCurrentOwnerUseCase } from '../../application/usecases/GetCurrentOwnerUseCase';
import { GetOwnerHistoryByConnectionUseCase } from '../../application/usecases/GetOwnerHistoryByConnectionUseCase';
import { GetOwnerHistoryByClientUseCase } from '../../application/usecases/GetOwnerHistoryByClientUseCase';
import { ListOwnerChangeRequestsUseCase } from '../../application/usecases/ListOwnerChangeRequestsUseCase';
import { GetOwnerChangeRequestDetailUseCase } from '../../application/usecases/GetOwnerChangeRequestDetailUseCase';
import { SubmitOwnerChangeRequestDto } from '../../application/dto/request/submit-owner-change.request';
import { ValidateOwnerChangeDocumentsDto } from '../../application/dto/request/validate-owner-change-documents.request';
import { ResubmitOwnerChangeDocumentsDto } from '../../application/dto/request/resubmit-owner-change-documents.request';
import { UploadOwnerPaymentReceiptDto } from '../../application/dto/request/upload-owner-payment-receipt.request';
import { ValidateOwnerPaymentReceiptDto } from '../../application/dto/request/validate-owner-payment-receipt.request';
import { AdvanceOwnerChangeStatusRequestDto } from '../../application/dto/request/advance-owner-change-status.request';
import { ExecuteDirectOwnerChangeRequestDto } from '../../application/dto/request/execute-direct-owner-change.request';
import { ListOwnerChangeRequestsDto } from '../../application/dto/request/list-owner-change-requests.request';

/**
 * OwnerProcessController — Adaptador de entrada Kafka para el proceso de Cambio de Propietario.
 * SRP: Únicamente traduce mensajes Kafka a llamadas de Casos de Uso.
 */
@Controller()
export class OwnerProcessController {
  private readonly logger = new Logger(OwnerProcessController.name);

  constructor(
    private readonly getRequirementsUseCase: GetOwnerChangeRequirementsUseCase,
    private readonly submitRequestUseCase: SubmitOwnerChangeRequestUseCase,
    private readonly validateDocumentsUseCase: ValidateOwnerChangeDocumentsUseCase,
    private readonly resubmitDocumentsUseCase: ResubmitOwnerChangeDocumentsUseCase,
    private readonly uploadPaymentReceiptUseCase: UploadOwnerPaymentReceiptUseCase,
    private readonly validatePaymentReceiptUseCase: ValidateOwnerPaymentReceiptUseCase,
    private readonly advanceStatusUseCase: AdvanceOwnerChangeStatusUseCase,
    private readonly executeDirectChangeUseCase: ExecuteDirectOwnerChangeUseCase,
    private readonly getCurrentOwnerUseCase: GetCurrentOwnerUseCase,
    private readonly getHistoryByConnectionUseCase: GetOwnerHistoryByConnectionUseCase,
    private readonly getHistoryByClientUseCase: GetOwnerHistoryByClientUseCase,
    private readonly listRequestsUseCase: ListOwnerChangeRequestsUseCase,
    private readonly getRequestDetailUseCase: GetOwnerChangeRequestDetailUseCase,
  ) {}

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.GET_REQUIREMENTS)
  async getRequirements(@Payload() payload?: { personType?: string }) {
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.GET_REQUIREMENTS}] personType=${payload?.personType ?? 'ALL'}`,
    );
    return await this.getRequirementsUseCase.execute(payload?.personType);
  }

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.SUBMIT_REQUEST)
  async submitRequest(@Payload() dto: SubmitOwnerChangeRequestDto) {
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.SUBMIT_REQUEST}] connection=${dto.connectionId} -> newClient=${dto.newClientId}`,
    );
    return await this.submitRequestUseCase.execute(dto);
  }

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.VALIDATE_DOCUMENTS)
  async validateDocuments(@Payload() dto: ValidateOwnerChangeDocumentsDto) {
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.VALIDATE_DOCUMENTS}] requestId=${dto.requestId} | decisions=${dto.decisions?.length ?? 0}`,
    );
    return await this.validateDocumentsUseCase.execute(dto);
  }

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.RESUBMIT_DOCUMENTS)
  async resubmitDocuments(@Payload() dto: ResubmitOwnerChangeDocumentsDto) {
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.RESUBMIT_DOCUMENTS}] requestId=${dto.requestId} | replacements=${dto.replacements?.length ?? 0}`,
    );
    return await this.resubmitDocumentsUseCase.execute(dto);
  }

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.UPLOAD_PAYMENT_RECEIPT)
  async uploadPaymentReceipt(@Payload() dto: UploadOwnerPaymentReceiptDto) {
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.UPLOAD_PAYMENT_RECEIPT}] requestId=${dto.requestId} | doc=${dto.documentId}`,
    );
    return await this.uploadPaymentReceiptUseCase.execute(dto);
  }

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.VALIDATE_PAYMENT_RECEIPT)
  async validatePaymentReceipt(@Payload() dto: ValidateOwnerPaymentReceiptDto) {
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.VALIDATE_PAYMENT_RECEIPT}] requestId=${dto.requestId} | decision=${dto.decision}`,
    );
    return await this.validatePaymentReceiptUseCase.execute(dto);
  }

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.ADVANCE_STATUS)
  async advanceStatus(@Payload() dto: AdvanceOwnerChangeStatusRequestDto) {
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.ADVANCE_STATUS}] requestId=${dto.requestId} -> target=${dto.targetStatus}`,
    );
    return await this.advanceStatusUseCase.execute(dto);
  }

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.EXECUTE_DIRECT_CHANGE)
  async executeDirectChange(
    @Payload() dto: ExecuteDirectOwnerChangeRequestDto,
  ) {
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.EXECUTE_DIRECT_CHANGE}] connection=${dto.connectionId} -> newClient=${dto.newClientId}`,
    );
    return await this.executeDirectChangeUseCase.execute(dto);
  }

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.GET_CURRENT_OWNER)
  async getCurrentOwner(
    @Payload() payload: { connectionId: string } | string,
  ) {
    const connectionId =
      typeof payload === 'string' ? payload : payload?.connectionId;
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.GET_CURRENT_OWNER}] connection=${connectionId}`,
    );
    return await this.getCurrentOwnerUseCase.execute(connectionId);
  }

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.GET_HISTORY_BY_CONNECTION)
  async getHistoryByConnection(
    @Payload() payload: { connectionId: string } | string,
  ) {
    const connectionId =
      typeof payload === 'string' ? payload : payload?.connectionId;
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.GET_HISTORY_BY_CONNECTION}] connection=${connectionId}`,
    );
    return await this.getHistoryByConnectionUseCase.execute(connectionId);
  }

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.GET_HISTORY_BY_CLIENT)
  async getHistoryByClient(
    @Payload() payload: { clientId: string; limit?: number; offset?: number },
  ) {
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.GET_HISTORY_BY_CLIENT}] client=${payload?.clientId}`,
    );
    return await this.getHistoryByClientUseCase.execute(
      payload?.clientId,
      payload?.limit,
      payload?.offset,
    );
  }

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.LIST_REQUESTS)
  async listRequests(@Payload() dto?: ListOwnerChangeRequestsDto) {
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.LIST_REQUESTS}] filters=${JSON.stringify(dto ?? {})}`,
    );
    return await this.listRequestsUseCase.execute(dto ?? {});
  }

  @MessagePattern(OWNER_PROCESS_KAFKA_PATTERNS.GET_REQUEST_DETAIL)
  async getRequestDetail(
    @Payload() payload: { requestId: string } | string,
  ) {
    const requestId =
      typeof payload === 'string' ? payload : payload?.requestId;
    this.logger.log(
      `📥 [${OWNER_PROCESS_KAFKA_PATTERNS.GET_REQUEST_DETAIL}] requestId=${requestId}`,
    );
    return await this.getRequestDetailUseCase.execute(requestId);
  }
}
