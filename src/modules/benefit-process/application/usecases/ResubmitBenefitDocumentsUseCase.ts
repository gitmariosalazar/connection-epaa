import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import {
  BENEFIT_PROCESS_REPOSITORY,
  IBenefitProcessRepository,
} from '../../domain/contracts/benefit-process.interface.repository';
import { BenefitDomainPolicy } from '../../domain/services/benefit-domain.policy';
import { ResubmitBenefitDocumentsDto } from '../dto/request/benefit-process.requests';
import { ResubmitBenefitDocumentsResponseDto } from '../dto/response/benefit-process.responses';
import { BenefitProcessMapper } from '../mappers/benefit-process.mapper';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * ResubmitBenefitDocumentsUseCase (SRP)
 * Permite subsanar documentos rechazados en estado DOCS_REJECTED y retorna automáticamente a DOCS_SUBMITTED.
 */
@Injectable()
export class ResubmitBenefitDocumentsUseCase {
  private readonly logger = new Logger(ResubmitBenefitDocumentsUseCase.name);

  constructor(
    @Inject(BENEFIT_PROCESS_REPOSITORY)
    private readonly repository: IBenefitProcessRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: ResubmitBenefitDocumentsDto,
  ): Promise<ResubmitBenefitDocumentsResponseDto> {
    const requestId = dto.requestId?.trim();
    const userId = dto.userId?.trim();

    if (!requestId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId es obligatorio.',
      });
    }
    if (!userId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'userId autenticado es obligatorio.',
      });
    }
    if (!Array.isArray(dto.replacements) || dto.replacements.length === 0) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'Debe enviar al menos un archivo corregido para subsanar.',
      });
    }

    const request =
      await this.repository.findBenefitRequestSummary(requestId);
    if (
      !request ||
      !BenefitDomainPolicy.isBenefitRequestTypeId(request.requestTypeId)
    ) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `No se encontró la solicitud de beneficio ${requestId}.`,
      });
    }

    const participantCheck =
      BenefitDomainPolicy.validateRequesterParticipatesInRequest(
        request.clientId,
        dto.requesterClientId,
      );
    if (!participantCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.FORBIDDEN,
        message: participantCheck.reason,
      });
    }

    const statusCheck =
      BenefitDomainPolicy.validateRequestAcceptsDocumentResubmission(
        request.status,
      );
    if (!statusCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: statusCheck.reason,
      });
    }

    const normalizedReplacements = dto.replacements.map((item) => ({
      replacedDocumentId: item.replacedDocumentId?.trim() || null,
      newDocumentId: item.newDocumentId.trim(),
    }));

    const output = await this.repository.resubmitRejectedDocuments({
      requestId,
      userId,
      replacements: normalizedReplacements,
      observation: dto.observation?.trim() || null,
    });

    if (output.transitionedToSubmitted && request.analystId) {
      try {
        this.notifications.notifyAnalystNewSolicitud(
          request.analystId,
          request.requestId,
          output.activeDocuments.length,
          {
            numeroSolicitud: request.requestNumber,
            tipoAcometida: `Subsanación Beneficio ${request.benefitType}`,
            tipoPersona: request.personType,
            direccion: request.address,
            claveCatastral: request.cadastralKey ?? request.connectionId ?? '',
          },
        );
      } catch (notifyErr) {
        this.logger.warn(
          `⚠️ Error no bloqueante al notificar subsanación de beneficio: ${(notifyErr as Error).message}`,
        );
      }
    }

    return {
      success: true,
      requestId: request.requestId,
      requestNumber: request.requestNumber,
      previousStatus: output.previousStatus,
      newStatus: output.newStatus,
      transitionedToSubmitted: output.transitionedToSubmitted,
      replacedCount: output.replacedCount,
      addedCount: output.addedCount,
      remainingRejectedCount: output.remainingRejectedCount,
      documents: output.activeDocuments.map((doc) =>
        BenefitProcessMapper.toDocumentResponse(doc),
      ),
    };
  }
}
