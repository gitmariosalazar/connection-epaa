import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { SUSPENSION_REQUEST_TYPE_ID } from '../../domain/constants/suspension-process.constants';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import { SuspensionDomainPolicy } from '../../domain/services/suspension-domain.policy';
import { UploadSuspensionFieldEvidenceDto } from '../dto/request/suspension-process.requests';
import { UploadSuspensionFieldEvidenceResponseDto } from '../dto/response/suspension-process.responses';
import { SuspensionProcessMapper } from '../mappers/suspension-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * UploadSuspensionFieldEvidenceUseCase — Registra el Acta o Fotografía de Suspensión
 * en campo (`EVIDENCIA_SUSPENSION`, tipo_documento_id = 9), sello/precinto y lectura de corte.
 * Opcionalmente avanza la solicitud a `INSTALACION_COMPLETADA`.
 */
@Injectable()
export class UploadSuspensionFieldEvidenceUseCase {
  private readonly logger = new Logger(
    UploadSuspensionFieldEvidenceUseCase.name,
  );

  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
  ) {}

  async execute(
    dto: UploadSuspensionFieldEvidenceDto,
  ): Promise<UploadSuspensionFieldEvidenceResponseDto> {
    const requestId = dto.requestId?.trim();
    const userId = dto.userId?.trim();
    const documentId = dto.documentId?.trim();

    if (!requestId || !userId || !documentId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'requestId, userId y documentId son obligatorios.',
      });
    }

    const readingCheck = SuspensionDomainPolicy.validateCutoffReading(
      dto.cutoffReading,
    );
    if (!readingCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: readingCheck.reason,
      });
    }

    const request =
      await this.repository.findSuspensionRequestSummary(requestId);
    if (!request || request.requestTypeId !== SUSPENSION_REQUEST_TYPE_ID) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `Solicitud de suspensión ${requestId} no encontrada.`,
      });
    }

    const stateCheck =
      SuspensionDomainPolicy.validateRequestAcceptsFieldEvidenceUpload(
        request.status,
      );
    if (!stateCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: stateCheck.reason,
      });
    }

    const persisted = await this.repository.attachFieldEvidence({
      requestId: request.requestId,
      userId,
      documentId,
      sealNumber: dto.sealNumber?.trim() || null,
      cutoffReading: dto.cutoffReading ?? null,
      observation: dto.observation?.trim() || null,
      markFieldCompleted: dto.markFieldCompleted !== false,
    });

    this.logger.log(
      `📸 Evidencia de campo registrada en ${request.requestNumber}: doc=${documentId} | estado=${persisted.previousStatus} -> ${persisted.newStatus}`,
    );

    return {
      success: true,
      requestId: request.requestId,
      requestNumber: request.requestNumber,
      previousStatus: persisted.previousStatus,
      newStatus: persisted.newStatus,
      transitionedToCompleted: persisted.transitionedToCompleted,
      evidenceDocument: SuspensionProcessMapper.toDocumentResponse(
        persisted.evidenceDocument,
      ),
      documents: persisted.activeDocuments.map((doc) =>
        SuspensionProcessMapper.toDocumentResponse(doc),
      ),
    };
  }
}
