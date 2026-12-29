import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  ILegacyConnectionSyncPort,
  LEGACY_CONNECTION_SYNC_PORT,
} from '../../../../shared/legacy-sync/domain/ports/legacy-connection-sync.port';
import { RpcException } from '@nestjs/microservices';
import { randomUUID } from 'crypto';
import {
  ISuspensionProcessRepository,
  SUSPENSION_PROCESS_REPOSITORY,
} from '../../domain/contracts/suspension-process.interface.repository';
import { SuspensionTypeEnum } from '../../domain/enums/suspension-process.enums';
import { SuspensionDomainPolicy } from '../../domain/services/suspension-domain.policy';
import { ExecuteDirectSuspensionDto } from '../dto/request/suspension-process.requests';
import { SuspensionHistoryEntryResponseDto } from '../dto/response/suspension-process.responses';
import { SuspensionProcessMapper } from '../mappers/suspension-process.mapper';
import { IConnectionSuspendedEventPublisher } from '../../../state-history/domain/contracts/connection-suspended-event.publisher.interface';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * ExecuteDirectSuspensionUseCase — Ejecuta la suspensión directa (Temporal o Definitiva)
 * desde ventanilla / administración invocando atómicamente `public.fn_suspender_servicio_acometida(...)`
 * y sincronizando con el sistema legacy vía Kafka.
 */
@Injectable()
export class ExecuteDirectSuspensionUseCase {
  private readonly logger = new Logger(ExecuteDirectSuspensionUseCase.name);

  constructor(
    @Inject(SUSPENSION_PROCESS_REPOSITORY)
    private readonly repository: ISuspensionProcessRepository,
    @Inject('IConnectionSuspendedEventPublisher')
    private readonly suspendedEventPublisher: IConnectionSuspendedEventPublisher,
    @Optional()
    @Inject(LEGACY_CONNECTION_SYNC_PORT)
    private readonly legacyConnectionSyncPort?: ILegacyConnectionSyncPort,
  ) {}

  async execute(
    dto: ExecuteDirectSuspensionDto,
  ): Promise<SuspensionHistoryEntryResponseDto> {
    const connectionId = dto.connectionId?.trim();
    const userId = dto.userId?.trim();
    const reason = dto.reason?.trim();

    if (!connectionId || !userId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'connectionId y userId son obligatorios.',
      });
    }
    if (!reason || reason.length < 5) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message:
          'Debe indicar un motivo detallado (mínimo 5 caracteres) para la suspensión directa.',
      });
    }

    const suspensionTypeRaw = (dto.suspensionType ?? SuspensionTypeEnum.TEMPORAL)
      .toString()
      .trim()
      .toUpperCase();
    if (!SuspensionDomainPolicy.isValidSuspensionType(suspensionTypeRaw)) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: `suspensionType inválido: ${dto.suspensionType}. Permitidos: TEMPORAL, DEFINITIVA.`,
      });
    }

    const connection = await this.repository.findConnectionContext(connectionId);
    if (!connection) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `La acometida ${connectionId} no existe en catastro.`,
      });
    }

    const stateCheck = SuspensionDomainPolicy.validateConnectionCanBeSuspended(
      connection.currentStateId,
      suspensionTypeRaw,
    );
    if (!stateCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.CONFLICT,
        message: stateCheck.reason,
      });
    }

    let effectiveDate: Date | null = null;
    if (dto.effectiveDate?.trim()) {
      const parsed = new Date(dto.effectiveDate);
      if (Number.isNaN(parsed.getTime())) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: `effectiveDate inválida: "${dto.effectiveDate}"`,
        });
      }
      effectiveDate = parsed;
    }

    const historyId = await this.repository.executeDirectSuspension({
      connectionId: connection.connectionId,
      suspensionType: suspensionTypeRaw,
      userId,
      procedureNumber: dto.procedureNumber?.trim() || null,
      reason,
      observations: dto.observations?.trim() || null,
      requestId: dto.requestId?.trim() || null,
      documentId: dto.documentId?.trim() || null,
      effectiveDate,
    });

    const record = await this.repository.findSuspensionHistoryById(historyId);
    if (!record) {
      throw new RpcException({
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
        message: `La suspensión fue aplicada (historial ${historyId}) pero no pudo recuperarse el registro.`,
      });
    }

    // Emitir evento de suspensión al sistema legacy (best-effort)
    try {
      await this.suspendedEventPublisher.publishSuspendedEvent({
        eventId: randomUUID(),
        eventType: 'CONNECTION_SUSPENDED',
        timestamp: new Date().toISOString(),
        data: {
          connectionId: connection.connectionId,
          sector: connection.sector,
          account: connection.account,
          cadastralKey: connection.cadastralKey,
          stateId: record.newStateId,
          stateName: record.newStateName,
          reason,
          userId,
          effectiveDate: record.effectiveDate.toISOString(),
          state: 'SUSPENDIDO',
        },
      });
    } catch (legacyErr) {
      this.logger.warn(
        `⚠️ Error no bloqueante al emitir evento Kafka legacy tras suspensión directa: ${(legacyErr as Error).message}`,
      );
    }

    this.legacyConnectionSyncPort?.syncConnectionById(
      connection.connectionId,
      userId,
    );

    this.logger.log(
      `⚡ Suspensión directa (${suspensionTypeRaw}) ejecutada en acometida ${connection.connectionId} | historialId=${historyId}`,
    );

    return SuspensionProcessMapper.toHistoryEntryResponse(record);
  }
}
