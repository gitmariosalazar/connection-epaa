/* eslint-disable no-useless-catch */
import { Inject, Injectable, Optional } from '@nestjs/common';
import { InterfaceConnectionRepository } from '../../domain/contracts/connection.interface.repository';
import {
  ILegacyConnectionSyncPort,
  LEGACY_CONNECTION_SYNC_PORT,
} from '../../../../shared/legacy-sync/domain/ports/legacy-connection-sync.port';
import { InterfaceConnectionUseCase } from '../usecases/connection.use-case.interface';
import { IMeterEventPublisher } from '../../domain/contracts/meter-event.publisher.interface';
import {
  ConnectionAndPropertyResponse,
  ConnectionResponse,
  ConnectionWithoutPropertyResponse,
  ConnectionWithPropertyResponse,
  PropertyWithClientResponse,
} from '../../domain/schemas/dto/response/connection.response';
import {
  DashboardAdvanceResponse,
  DashboardUpdatedRecordsResponse,
  LiveMapConnectionResponse,
} from '../../domain/schemas/dto/response/dashboard.response';
import {
  AdvanceDashboardStatsQuery,
  DashboardUpdatedRecordsQuery,
} from '../../domain/schemas/dto/request/advance-dashboard-stats.query';
import { GetAdvanceDashboardStatsUseCase } from '../usecases/get-advance-dashboard-stats.usecase';
import { GetDashboardUpdatedRecordsUseCase } from '../usecases/get-dashboard-updated-records.usecase';
import { CustomerDashboardResponseDto } from '../../domain/schemas/dto/response/customer-dashboard.dto';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { CreateConnectionRequest } from '../../domain/schemas/dto/request/create.connection.request';
import { validateFields } from '../../../../shared/validators/fields.validators';
import { ConnectionModel } from '../../domain/schemas/models/connection.model';
import { ConnectionMapper } from '../mappers/connection.mapper';
import { UpdateConnectionRequest } from '../../domain/schemas/dto/request/update.connection.request';
import {
  BulkStateChangeResponse,
  ConnectionsByStateResponse,
  ConnectionStateHistoryResponse,
  ConnectionStateResponse,
  StateSummaryResponse,
} from '../../domain/schemas/dto/response/connection-state.response';
import {
  ClientDashboardResponse,
  ConnectionDashboardResponse,
} from '../../domain/schemas/dto/response/view-dashboard.response';
import {
  MeterChangeDetail,
  MeterChangePhotoInput,
  UploadedMeterChangePhoto,
} from '../../domain/schemas/dto/request/change-meter.connection.request';
import { MeterChangeResponse } from '../../domain/schemas/dto/response/meter-change.response';
import { UploadFileService } from '../../../documents/application/services/upload-file.service';
import { UpdateConnectionBasicRequest } from '../../domain/schemas/dto/request/update.connection_basic.request';
import { UpdateConnectionBasicResponse } from '../../domain/schemas/dto/response/update.connection_basic.response';
import { ILegacySuspensionEventPublisher } from '../../domain/contracts/legacy-suspension-event.publisher.interface';

@Injectable()
export class ConnectionService implements InterfaceConnectionUseCase {
  constructor(
    @Inject('ConnectionRepository')
    private readonly connectionRepository: InterfaceConnectionRepository,
    private readonly uploadFileService: UploadFileService,
    @Inject('MeterEventPublisher')
    private readonly meterEventPublisher: IMeterEventPublisher,
    @Inject('LegacySuspensionEventPublisher')
    private readonly legacySuspensionPublisher: ILegacySuspensionEventPublisher,
    private readonly getAdvanceDashboardStatsUseCase: GetAdvanceDashboardStatsUseCase,
    private readonly getDashboardUpdatedRecordsUseCase: GetDashboardUpdatedRecordsUseCase,
    @Optional()
    @Inject(LEGACY_CONNECTION_SYNC_PORT)
    private readonly legacyConnectionSyncPort?: ILegacyConnectionSyncPort,
  ) {}

  async getCustomerDashboard(
    clientId: string,
  ): Promise<CustomerDashboardResponseDto | null> {
    try {
      if (!clientId || clientId.trim() === '') {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Invalid clientId provided',
        });
      }

      const dashboard =
        await this.connectionRepository.getCustomerDashboard(clientId);

      if (!dashboard) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `Dashboard data not found for client id ${clientId}`,
        });
      }

      return dashboard;
    } catch (error) {
      throw error;
    }
  }

  async getAdvanceDashboardStats(
    query?: AdvanceDashboardStatsQuery,
  ): Promise<DashboardAdvanceResponse> {
    return this.getAdvanceDashboardStatsUseCase.execute(query);
  }

  async getDashboardUpdatedRecords(
    query?: DashboardUpdatedRecordsQuery,
  ): Promise<DashboardUpdatedRecordsResponse> {
    return this.getDashboardUpdatedRecordsUseCase.execute(query);
  }

  async getLiveUpdateMapConnections(): Promise<LiveMapConnectionResponse[]> {
    try {
      return await this.connectionRepository.getLiveUpdateMapConnections();
    } catch (error) {
      throw new RpcException({
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
        message: 'Could not fetch live update map connections',
      });
    }
  }

  async verifyConnectionExists(connectionId: string): Promise<boolean> {
    return this.connectionRepository.verifyConnectionExists(connectionId);
  }

  async getConnectionById(
    connectionId: string,
  ): Promise<ConnectionResponse | null> {
    try {
      if (!connectionId || connectionId.trim() === '') {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Invalid connectionId provided',
        });
      }

      const verified =
        await this.connectionRepository.verifyConnectionExists(connectionId);
      if (!verified) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `Connection with id ${connectionId} not found`,
        });
      }

      const connection =
        await this.connectionRepository.getConnectionById(connectionId);
      return connection;
    } catch (error) {
      throw error;
    }
  }

  async deleteConnection(connectionId: string): Promise<boolean> {
    try {
      const verified =
        await this.connectionRepository.verifyConnectionExists(connectionId);
      if (!verified) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `Connection with id ${connectionId} not found`,
        });
      }

      return this.connectionRepository.deleteConnection(connectionId);
    } catch (error) {
      throw error;
    }
  }

  async findAllConnections(
    limit: number,
    offset: number,
  ): Promise<ConnectionResponse[]> {
    try {
      const connections = await this.connectionRepository.findAllConnections(
        limit,
        offset,
      );

      if (!connections || connections.length === 0) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: 'No connections found',
        });
      }

      return connections;
    } catch (error) {
      throw error;
    }
  }

  async createConnection(
    connection: CreateConnectionRequest,
  ): Promise<ConnectionResponse | null> {
    try {
      const requiredFields: string[] = [
        'clientId',
        'connectionRateId',
        'connectionRateName',
        'connectionMeterNumber',
        //'connectionSector',
        //'connectionAccount',
        //'connectionCadastralKey',
        'connectionContractNumber',
        'connectionSewerage',
        'connectionStatus',
        'connectionAddress',
        'connectionInstallationDate',
        'connectionPeopleNumber',
        'connectionZone',
        'longitude',
        'latitude',
        'connectionReference',
        'ConnectionMetaData',
        'connectionAltitude',
        'connectionPrecision',
        'connectionGeolocationDate',
        //'connectionGeometricZone',
        //'propertyCadastralKey',
        'zoneId',
      ];

      const missingFieldMessages: string[] = validateFields(
        connection,
        requiredFields,
      );

      if (missingFieldMessages.length > 0) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: missingFieldMessages,
        });
      }

      const verified = await this.connectionRepository.verifyConnectionExists(
        connection.connectionId,
      );
      if (verified === true) {
        throw new RpcException({
          statusCode: statusCode.CONFLICT,
          message: `Connection with id ${connection.connectionId} already exists!`,
        });
      }

      const connectionModel: ConnectionModel =
        ConnectionMapper.fromCreateConnectionRequestToConnectionModel(
          connection,
        );

      const newConnection =
        await this.connectionRepository.createConnection(connectionModel);

      if (!newConnection) {
        throw new RpcException({
          statusCode: statusCode.INTERNAL_SERVER_ERROR,
          message: 'Error creating new connection',
        });
      }

      this.legacyConnectionSyncPort?.syncConnectionById(
        newConnection.connectionCadastralKey || newConnection.connectionId,
      );

      return newConnection;
    } catch (error) {
      throw error;
    }
  }

  async updateConnection(
    connectionId: string,
    connection: Partial<UpdateConnectionRequest>,
  ): Promise<ConnectionResponse | null> {
    try {
      if (!connectionId || connectionId.trim() === '') {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Invalid connectionId provided',
        });
      }

      const verified =
        await this.connectionRepository.verifyConnectionExists(connectionId);
      if (!verified) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `Connection with id ${connectionId} not found`,
        });
      }

      const existingConnection =
        await this.connectionRepository.getConnectionById(connectionId);
      if (!existingConnection) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `Connection with id ${connectionId} not found`,
        });
      }

      const existingConnectionModel =
        ConnectionMapper.fromResponseToModel(existingConnection);

      const connectionModel: ConnectionModel =
        ConnectionMapper.fromUpdateConnectionRequestToConnectionModel(
          connection,
          existingConnectionModel,
        );

      const updatedConnection =
        await this.connectionRepository.updateConnection(
          connectionId,
          connectionModel,
        );

      if (!updatedConnection) {
        throw new RpcException({
          statusCode: statusCode.INTERNAL_SERVER_ERROR,
          message: 'Error updating connection',
        });
      }

      this.legacyConnectionSyncPort?.syncConnectionById(
        updatedConnection.connectionCadastralKey ||
          updatedConnection.connectionId,
      );

      return updatedConnection;
    } catch (error) {
      throw error;
    }
  }

  async findConnectionAndPropertyByCadastralKey(
    propertyCadastralKey: string,
  ): Promise<ConnectionAndPropertyResponse | null> {
    try {
      if (!propertyCadastralKey || propertyCadastralKey.trim() === '') {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Invalid propertyCadastralKey provided',
        });
      }

      const connectionAndProperty =
        await this.connectionRepository.findConnectionAndPropertyByCadastralKey(
          propertyCadastralKey,
        );

      if (!connectionAndProperty) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `No connection and property found with cadastral key ${propertyCadastralKey}`,
        });
      }

      return connectionAndProperty;
    } catch (error) {
      throw error;
    }
  }

  async findConnectionAndPropertyByCadastralKeyOrCardId(
    searchValue: string,
    limit: number,
    offset: number,
  ): Promise<ConnectionAndPropertyResponse[]> {
    try {
      if (!searchValue || searchValue.trim() === '') {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Invalid searchValue provided',
        });
      }

      const connectionsAndProperties =
        await this.connectionRepository.findConnectionAndPropertyByCadastralKeyOrCardId(
          searchValue,
          limit,
          offset,
        );

      if (!connectionsAndProperties || connectionsAndProperties.length === 0) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `No connections and properties found with search value ${searchValue}`,
        });
      }

      return connectionsAndProperties;
    } catch (error) {
      throw error;
    }
  }

  async findConnectionWithPropertyByCadastralKey(
    cadastralKey: string,
  ): Promise<ConnectionWithPropertyResponse | null> {
    try {
      if (!cadastralKey || cadastralKey.trim() === '') {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Invalid cadastralKey provided',
        });
      }

      const connectionWithProperty =
        await this.connectionRepository.findConnectionWithPropertyByCadastralKey(
          cadastralKey,
        );

      if (!connectionWithProperty) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `No connection with property found with cadastral key ${cadastralKey}`,
        });
      }

      return connectionWithProperty;
    } catch (error) {
      throw error;
    }
  }

  async findAllConnectionsWithProperty(params: {
    limit: number;
    offset: number;
    query?: string;
  }): Promise<ConnectionWithoutPropertyResponse[]> {
    try {
      const connectionsWithProperty =
        await this.connectionRepository.findAllConnectionsWithProperty(params);

      if (!connectionsWithProperty || connectionsWithProperty.length === 0) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: 'No connections with property found',
        });
      }

      return connectionsWithProperty;
    } catch (error) {
      throw error;
    }
  }

  async getConnectionsPaginated(params: {
    limit: number;
    offset: number;
    query?: string;
    hasIncidents?: 'yes' | 'no';
    status?: string;
    sewerage?: 'yes' | 'no';
    hasCoordinates?: 'yes' | 'no';
    searchField?: string;
  }): Promise<ConnectionResponse[]> {
    try {
      const connections =
        await this.connectionRepository.getConnectionsPaginated(params);

      if (!connections || connections.length === 0) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: 'No connections found',
        });
      }

      return connections;
    } catch (error) {
      throw error;
    }
  }

  async findConnectionsBySector(
    sector: string,
    limit: number,
    offset: number,
  ): Promise<ConnectionResponse[]> {
    try {
      if (!sector || sector.trim() === '') {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Invalid sector provided',
        });
      }

      const connections =
        await this.connectionRepository.findConnectionsBySector(
          sector,
          limit,
          offset,
        );

      if (!connections || connections.length === 0) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `No connections found in sector ${sector}`,
        });
      }

      return connections;
    } catch (error) {
      throw error;
    }
  }

  async findAllConnectionsByClientId(
    clientId: string,
    limit: number,
    offset: number,
  ): Promise<ConnectionResponse[]> {
    try {
      if (!clientId || clientId.trim() === '') {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Invalid clientId provided',
        });
      }

      const connections =
        await this.connectionRepository.findAllConnectionsByClientId(
          clientId,
          limit,
          offset,
        );

      if (!connections || connections.length === 0) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `No connections found for client with id ${clientId}`,
        });
      }

      return connections;
    } catch (error) {
      throw error;
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // STATE MANAGEMENT
  // ───────────────────────────────────────────────────────────────────────────
  async changeConnectionState(
    connectionId: string,
    newStateId: number,
    userId: string,
    motivo: string,
    detallesTecnicos?: Record<string, any>,
  ): Promise<ConnectionStateResponse> {
    try {
      if (!connectionId?.trim()) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'connectionId is required',
        });
      }
      if (!newStateId || newStateId < 1) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Valid newStateId is required',
        });
      }
      if (!userId?.trim()) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'userId is required',
        });
      }
      if (!motivo?.trim()) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'motivo is required for audit trail',
        });
      }

      const exists =
        await this.connectionRepository.verifyConnectionExists(connectionId);
      if (!exists) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `Connection ${connectionId} not found`,
        });
      }

      const result = await this.connectionRepository.changeConnectionState(
        connectionId,
        newStateId,
        userId,
        motivo,
        detallesTecnicos,
      );

      // ── DISPARAR EVENTO A EPAA-LEGACY SI ES SUSPENSIÓN ─────────────
      // Estados: 13 (SUSPENDIDO GENERAL), 3 (VOLUNTARIA), 4 (CORTADA POR MORA), etc.
      const SUSPENSION_STATES = [3, 4, 13, 14, 15, 5];
      if (SUSPENSION_STATES.includes(newStateId)) {
        let sector: number | null = null;
        let account: number | null = null;

        if (connectionId.includes('-')) {
          const [sectorStr, accountStr] = connectionId.split('-');
          const s = Number(sectorStr);
          const a = Number(accountStr);
          if (!isNaN(s) && !isNaN(a)) {
            sector = s;
            account = a;
          }
        }

        if (sector === null || account === null) {
          try {
            const conn =
              await this.connectionRepository.getConnectionById(connectionId);
            if (conn) {
              const connAny = conn as any;
              sector = Number(connAny.connection_sector ?? connAny.sector);
              account = Number(
                connAny.connection_account ?? connAny.cuenta ?? connAny.account,
              );
            }
          } catch {
            // Silencioso si falla la consulta complementaria
          }
        }

        if (
          sector !== null &&
          account !== null &&
          !isNaN(sector) &&
          !isNaN(account)
        ) {
          this.legacySuspensionPublisher.publishSuspensionToLegacy({
            sector,
            account,
            state: 'SUSPENDIDO',
            description: motivo || 'SUSPENDIDO DESDE SIGEPAA',
          });
        }
      }

      this.legacyConnectionSyncPort?.syncConnectionById(connectionId, userId);

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getConnectionStateHistory(
    connectionId: string,
    limit: number,
    offset: number,
  ): Promise<ConnectionStateHistoryResponse[]> {
    try {
      if (!connectionId?.trim()) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'connectionId is required',
        });
      }

      const exists =
        await this.connectionRepository.verifyConnectionExists(connectionId);
      if (!exists) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `Connection ${connectionId} not found`,
        });
      }

      const history = await this.connectionRepository.getConnectionStateHistory(
        connectionId,
        limit ?? 50,
        offset ?? 0,
      );

      return history;
    } catch (error) {
      throw error;
    }
  }

  async getConnectionsByState(
    stateId: number,
    sector?: number,
    limit?: number,
    offset?: number,
  ): Promise<ConnectionsByStateResponse[]> {
    try {
      if (!stateId || stateId < 1) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Valid stateId is required',
        });
      }

      return this.connectionRepository.getConnectionsByState(
        stateId,
        sector,
        limit ?? 100,
        offset ?? 0,
      );
    } catch (error) {
      throw error;
    }
  }

  async getStateSummaryDashboard(): Promise<StateSummaryResponse[]> {
    try {
      return this.connectionRepository.getStateSummaryDashboard();
    } catch (error) {
      throw new RpcException({
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
        message: 'Could not fetch connection state summary',
      });
    }
  }

  async bulkChangeConnectionState(
    connectionIds: string[],
    newStateId: number,
    userId: string,
    motivo: string,
  ): Promise<BulkStateChangeResponse> {
    try {
      if (!connectionIds?.length) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'At least one connectionId is required',
        });
      }
      if (!newStateId || newStateId < 1) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Valid newStateId is required',
        });
      }
      if (!userId?.trim()) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'userId is required',
        });
      }
      if (!motivo?.trim()) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'motivo is required for audit trail',
        });
      }

      const bulkResult =
        await this.connectionRepository.bulkChangeConnectionState(
          connectionIds,
          newStateId,
          userId,
          motivo,
        );
      this.legacyConnectionSyncPort?.syncConnectionsBatch(
        connectionIds,
        userId,
      );
      return bulkResult;
    } catch (error) {
      throw error;
    }
  }

  async findPropertyWithClientByCadastralKeyOrCardIdOrLikeName(
    searchValue: string,
    limit: number,
    offset: number,
  ): Promise<PropertyWithClientResponse[]> {
    try {
      if (!searchValue || searchValue.trim() === '') {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Invalid searchValue provided',
        });
      }

      const propertiesWithClient =
        await this.connectionRepository.findPropertyWithClientByCadastralKeyOrCardIdOrLikeName(
          searchValue,
          limit,
          offset,
        );

      if (!propertiesWithClient || propertiesWithClient.length === 0) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `No properties with client found matching search value ${searchValue}`,
        });
      }

      return propertiesWithClient;
    } catch (error) {
      throw error;
    }
  }

  async getDashboardGlobalClientId(
    clientId: string,
  ): Promise<ClientDashboardResponse | null> {
    try {
      if (!clientId || clientId.trim() === '') {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Invalid clientId provided',
        });
      }

      const dashboard =
        await this.connectionRepository.getDashboardGlobalClientId(clientId);

      if (!dashboard) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `Dashboard data not found for client id ${clientId}`,
        });
      }

      return dashboard;
    } catch (error) {
      throw error;
    }
  }

  async getDashboardConnectionsByClientId(
    clientId: string,
  ): Promise<ConnectionDashboardResponse[]> {
    try {
      if (!clientId || clientId.trim() === '') {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Invalid clientId provided',
        });
      }

      const connections =
        await this.connectionRepository.getDashboardConnectionsByClientId(
          clientId,
        );

      if (!connections || connections.length === 0) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `No connections found for client id ${clientId}`,
        });
      }

      return connections;
    } catch (error) {
      throw error;
    }
  }

  // ── Meter Change ─────────────────────────────────────────────────────────────────
  async changeMeter(
    connectionId: string,
    changeDetail: MeterChangeDetail,
    images: MeterChangePhotoInput[],
  ): Promise<MeterChangeResponse> {
    try {
      if (!connectionId?.trim()) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'connectionId is required',
        });
      }
      if (!changeDetail?.medidor_nuevo?.numero_medidor?.trim()) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'changeDetail.medidor_nuevo.numero_medidor is required',
        });
      }

      const connection =
        await this.connectionRepository.getConnectionById(connectionId);
      if (!connection) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `Connection ${connectionId} not found`,
        });
      }

      const uploadedPhotos: UploadedMeterChangePhoto[] = [];
      for (const image of images) {
        const stored = await this.uploadFileService.uploadDocument({
          fileBase64: image.fileBase64,
          fileUrl: image.fileUrl,
          originalName: image.originalName,
          mimeType: image.mimeType,
          sizeInBytes: image.sizeInBytes,
          hashSha256: image.hashSha256,
        });
        uploadedPhotos.push({
          fileUrl: stored.fileUrl,
          description: image.description ?? null,
        });
      }

      const response = await this.connectionRepository.registerMeterChange(
        connectionId,
        changeDetail,
        uploadedPhotos,
      );

      // Emit event to Kafka (or any other message broker via the Interface) so readings microservice can generate initial reading
      this.meterEventPublisher.publishMeterChangedEvent({
        acometidaId: connectionId,
        nuevoNumeroMedidor: changeDetail.medidor_nuevo.numero_medidor,
        sector: connection.connectionSector,
        cuenta: connection.connectionAccount,
        claveCatastral: connection.connectionCadastralKey,
        fechaInicioLecturas: connection.connectionInstallationDate,
      });

      this.legacyConnectionSyncPort?.syncConnectionById(
        connection.connectionCadastralKey || connectionId,
      );

      return response;
    } catch (error) {
      throw error;
    }
  }

  // ── Meter Change By Reader ─────────────────────────────────────────────────────────────────
  async updateMeterNumberByReader(
    connectionId: string,
    changeDetail: MeterChangeDetail,
    images: MeterChangePhotoInput[],
  ): Promise<MeterChangeResponse> {
    try {
      if (!connectionId?.trim()) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'connectionId is required',
        });
      }
      if (!changeDetail?.medidor_nuevo?.numero_medidor?.trim()) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'changeDetail.medidor_nuevo.numero_medidor is required',
        });
      }

      const connection =
        await this.connectionRepository.getConnectionById(connectionId);
      if (!connection) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `Connection ${connectionId} not found`,
        });
      }

      const uploadedPhotos: UploadedMeterChangePhoto[] = [];
      for (const image of images) {
        const stored = await this.uploadFileService.uploadDocument({
          fileBase64: image.fileBase64,
          fileUrl: image.fileUrl,
          originalName: image.originalName,
          mimeType: image.mimeType,
          sizeInBytes: image.sizeInBytes,
          hashSha256: image.hashSha256,
        });
        uploadedPhotos.push({
          fileUrl: stored.fileUrl,
          description: image.description ?? null,
        });
      }

      const response =
        await this.connectionRepository.updateMeterNumberByReader(
          connectionId,
          changeDetail,
          uploadedPhotos,
        );

      // Emit event to Kafka (or any other message broker via the Interface) so readings microservice can generate initial reading
      this.meterEventPublisher.publishMeterChangedEvent({
        acometidaId: connectionId,
        nuevoNumeroMedidor: changeDetail.medidor_nuevo.numero_medidor,
        sector: connection.connectionSector,
        cuenta: connection.connectionAccount,
        claveCatastral: connection.connectionCadastralKey,
        fechaInicioLecturas: connection.connectionInstallationDate,
      });

      this.legacyConnectionSyncPort?.syncConnectionById(
        connection.connectionCadastralKey || connectionId,
      );

      return response;
    } catch (error) {
      throw error;
    }
  }

  // ── Basic Update (meterNumber + facade/meter photos) ─────────────────────────
  // Independent, additive feature: does NOT touch changeMeter/updateMeterNumberByReader
  // nor the historial_medidores flow. Photos are stored in foto_acometida (tipo_foto).
  async updateConnectionBasic(
    request: UpdateConnectionBasicRequest,
  ): Promise<UpdateConnectionBasicResponse> {
    try {
      const connectionId = request.connectionId?.trim();
      if (!connectionId) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'connectionId is required',
        });
      }

      const verified =
        await this.connectionRepository.verifyConnectionExists(connectionId);
      if (!verified) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `Connection with id ${connectionId} not found`,
        });
      }

      const uploadPhotos = async (
        photos?: MeterChangePhotoInput[],
      ): Promise<UploadedMeterChangePhoto[]> => {
        const uploaded: UploadedMeterChangePhoto[] = [];
        for (const photo of photos ?? []) {
          const stored = await this.uploadFileService.uploadDocument({
            fileBase64: photo.fileBase64,
            fileUrl: photo.fileUrl,
            originalName: photo.originalName,
            mimeType: photo.mimeType,
            sizeInBytes: photo.sizeInBytes,
            hashSha256: photo.hashSha256,
          });
          uploaded.push({
            fileUrl: stored.fileUrl,
            description: photo.description ?? null,
          });
        }
        return uploaded;
      };

      const uploadedPhotosFacade = await uploadPhotos(request.photosFacade);
      const uploadedPhotosMeter = await uploadPhotos(request.photosMeter);

      const response = await this.connectionRepository.updateConnectionBasic(
        connectionId,
        request.meterNumber?.trim() || undefined,
        uploadedPhotosFacade,
        uploadedPhotosMeter,
        request.userId,
        request.description,
      );

      this.legacyConnectionSyncPort?.syncConnectionById(
        connectionId,
        request.userId,
      );

      return response;
    } catch (error) {
      throw error;
    }
  }
}
