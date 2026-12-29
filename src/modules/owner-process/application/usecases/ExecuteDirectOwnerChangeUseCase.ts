import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  ILegacyConnectionSyncPort,
  LEGACY_CONNECTION_SYNC_PORT,
} from '../../../../shared/legacy-sync/domain/ports/legacy-connection-sync.port';
import { RpcException } from '@nestjs/microservices';
import {
  IOwnerProcessRepository,
  OWNER_PROCESS_REPOSITORY,
} from '../../domain/contracts/owner-process.interface.repository';
import { OwnerChangeDomainPolicy } from '../../domain/services/owner-change-domain.policy';
import { ExecuteDirectOwnerChangeRequestDto } from '../dto/request/execute-direct-owner-change.request';
import { OwnerHistoryEntryResponseDto } from '../dto/response/owner-history.response';
import { OwnerProcessMapper } from '../mappers/owner-process.mapper';
import { statusCode } from '../../../../settings/environments/status-code';

/**
 * Ejecuta el cambio directo de propietario desde ventanilla/administración invocando la
 * función transaccional oficial `public.fn_cambiar_propietario_acometida(...)`
 * (Sección 9.1 y 10.4 de propietario_acometida.md).
 */
@Injectable()
export class ExecuteDirectOwnerChangeUseCase {
  private readonly logger = new Logger(ExecuteDirectOwnerChangeUseCase.name);

  constructor(
    @Inject(OWNER_PROCESS_REPOSITORY)
    private readonly repository: IOwnerProcessRepository,
    @Optional()
    @Inject(LEGACY_CONNECTION_SYNC_PORT)
    private readonly legacyConnectionSyncPort?: ILegacyConnectionSyncPort,
  ) {}

  async execute(
    dto: ExecuteDirectOwnerChangeRequestDto,
  ): Promise<OwnerHistoryEntryResponseDto> {
    const connectionId = dto.connectionId?.trim();
    const newClientId = dto.newClientId?.trim();
    const userId = dto.userId?.trim();

    if (!connectionId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'connectionId (acometida_id) es obligatorio.',
      });
    }
    if (!newClientId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'newClientId es obligatorio.',
      });
    }
    if (!userId) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'userId autenticado es obligatorio.',
      });
    }

    const cutoffCheck = OwnerChangeDomainPolicy.validateCutoffReading(
      dto.cutoffReading,
    );
    if (!cutoffCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: cutoffCheck.reason,
      });
    }

    const connection = await this.repository.findConnectionContext(connectionId);
    if (!connection) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `La acometida ${connectionId} no existe.`,
      });
    }

    const clientExists = await this.repository.verifyClientExists(newClientId);
    if (!clientExists) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `El cliente receptor ${newClientId} no se encuentra registrado en el sistema.`,
      });
    }

    const distinctCheck = OwnerChangeDomainPolicy.validateDistinctOwners(
      connection.currentClientId,
      newClientId,
    );
    if (!distinctCheck.isValid) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: distinctCheck.reason,
      });
    }

    const newOwnerRecordId = await this.repository.executeDirectOwnerChange({
      connectionId: connection.connectionId,
      newClientId,
      userId,
      procedureNumber: dto.procedureNumber?.trim() || null,
      supportDocument: dto.supportDocument?.trim() || null,
      cutoffReading: dto.cutoffReading ?? null,
      observation: dto.observation?.trim() || null,
      documentId: dto.documentId?.trim() || null,
      requestId: dto.requestId?.trim() || null,
    });

    const createdRecord =
      await this.repository.findOwnerRecordById(newOwnerRecordId);
    if (!createdRecord) {
      throw new RpcException({
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
        message: `El traspaso se ejecutó (${newOwnerRecordId}) pero no se pudo recuperar el registro del historial.`,
      });
    }

    this.logger.log(
      `✅ Cambio directo de propietario ejecutado en acometida ${connection.connectionId}: ${connection.currentClientId} -> ${newClientId} (recordId=${newOwnerRecordId})`,
    );

    this.legacyConnectionSyncPort?.syncConnectionById(
      connection.connectionId,
      userId,
    );

    return OwnerProcessMapper.toHistoryEntryResponse(createdRecord);
  }
}
