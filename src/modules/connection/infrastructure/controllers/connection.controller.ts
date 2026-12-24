import { ConnectionService } from '../../application/services/connection.service';
import { Controller, Get, Post, Put, Delete, Logger } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { CreateConnectionRequest } from '../../domain/schemas/dto/request/create.connection.request';
import { UpdateConnectionRequest } from '../../domain/schemas/dto/request/update.connection.request';
import {
  MeterChangeDetail,
  MeterChangePhotoInput,
} from '../../domain/schemas/dto/request/change-meter.connection.request';
import { UpdateConnectionBasicRequest } from '../../domain/schemas/dto/request/update.connection_basic.request';
import {
  AdvanceDashboardStatsQuery,
  DashboardUpdatedRecordsQuery,
} from '../../domain/schemas/dto/request/advance-dashboard-stats.query';
import {
  DashboardAdvanceResponse,
  DashboardUpdatedRecordsResponse,
} from '../../domain/schemas/dto/response/dashboard.response';

@Controller('connections')
export class ConnectionController {
  private readonly logger: Logger = new Logger(ConnectionController.name);

  constructor(private readonly connectionService: ConnectionService) {}

  @Get('get-customer-dashboard/:clientId')
  @MessagePattern('connections.get-customer-dashboard')
  async getCustomerDashboard(@Payload() clientId: string) {
    return this.connectionService.getCustomerDashboard(clientId);
  }

  // ── Meter Change ──────────────────────────────────────────────────────────────
  @Post('change-meter/:connectionId')
  @MessagePattern('connections.change-meter')
  async changeMeter(
    @Payload()
    data: {
      connectionId: string;
      changeDetail: MeterChangeDetail;
      images?: MeterChangePhotoInput[];
    },
  ) {
    return this.connectionService.changeMeter(
      data.connectionId,
      data.changeDetail,
      data.images ?? [],
    );
  }

  // ── Meter Change By Reader ──────────────────────────────────────────────────────────────
  @Post('update-meter-by-reader/:connectionId')
  @MessagePattern('connections.update-meter-by-reader')
  async changeMeterByReader(
    @Payload()
    data: {
      connectionId: string;
      changeDetail: MeterChangeDetail;
      images?: MeterChangePhotoInput[];
    },
  ) {
    return this.connectionService.updateMeterNumberByReader(
      data.connectionId,
      data.changeDetail,
      data.images ?? [],
    );
  }

  @Get('dashboard/advancement-stats')
  @MessagePattern('connections.get-advance-dashboard-stats')
  async getAdvanceDashboardStats(
    @Payload() query?: AdvanceDashboardStatsQuery,
  ): Promise<DashboardAdvanceResponse> {
    return this.connectionService.getAdvanceDashboardStats(query);
  }

  @Get('dashboard/updated-records')
  @MessagePattern('connections.get-dashboard-updated-records')
  async getDashboardUpdatedRecords(
    @Payload() query?: DashboardUpdatedRecordsQuery,
  ): Promise<DashboardUpdatedRecordsResponse> {
    return this.connectionService.getDashboardUpdatedRecords(query);
  }

  @Get('live-update-map-connections')
  @MessagePattern('connections.get-live-update-map-connections')
  async getLiveUpdateMapConnections() {
    return this.connectionService.getLiveUpdateMapConnections();
  }

  // Implementation of controller methods
  @Post('create-connection')
  @MessagePattern('connections.create-connection')
  async createConnection(@Payload() connection: CreateConnectionRequest) {
    return this.connectionService.createConnection(connection);
  }

  @Put('update-connection/:connectionId')
  @MessagePattern('connections.update-connection')
  async updateConnection(
    @Payload()
    data: {
      connectionId: string;
      connection: UpdateConnectionRequest;
    },
  ) {
    return this.connectionService.updateConnection(
      data.connectionId,
      data.connection,
    );
  }

  @Get('get-connection/:connectionId')
  @MessagePattern('connections.get-connection-by-id')
  async getConnectionById(@Payload() connectionId: string) {
    return this.connectionService.getConnectionById(connectionId);
  }

  @Get('get-all-connections')
  @MessagePattern('connections.get-all-connections')
  async getAllConnections(
    @Payload() data: { limit?: number; offset?: number },
  ) {
    const limit = data?.limit ?? 100;
    const offset = data?.offset ?? 0;
    return await this.connectionService.findAllConnections(limit, offset);
  }

  @Get('find-connections-by-sector/:sector')
  @MessagePattern('connections.find-connections-by-sector')
  async findConnectionsBySector(
    @Payload() data: { sector: string; limit?: number; offset?: number },
  ) {
    const sector = data.sector;
    const limit = data?.limit ?? 100;
    const offset = data?.offset ?? 0;
    return await this.connectionService.findConnectionsBySector(
      sector,
      limit,
      offset,
    );
  }

  @Get('find-connections-by-client-id/:clientId')
  @MessagePattern('connections.find-connections-by-client-id')
  async findConnectionsByClientId(
    @Payload() data: { clientId: string; limit?: number; offset?: number },
  ) {
    const clientId = data.clientId;
    const limit = data?.limit ?? 100;
    const offset = data?.offset ?? 0;
    return await this.connectionService.findAllConnectionsByClientId(
      clientId,
      limit,
      offset,
    );
  }

  @Delete('delete-connection/:connectionId')
  @MessagePattern('connections.delete-connection')
  async deleteConnection(@Payload() connectionId: string) {
    return this.connectionService.deleteConnection(connectionId);
  }

  @Get('verify-connection-exists/:connectionId')
  @MessagePattern('connections.verify-connection-exists')
  async verifyConnectionExists(@Payload() connectionId: string) {
    return this.connectionService.verifyConnectionExists(connectionId);
  }

  @Get('find-connection-by-property-cadastral-key/:cadastralKey')
  @MessagePattern('connections.find-connection-by-property-cadastral-key')
  async getConnectionByPropertyCadastralKey(@Payload() cadastralKey: string) {
    return this.connectionService.findConnectionAndPropertyByCadastralKey(
      cadastralKey,
    );
  }

  @Get('find-connection-by-cadastral-key-or-card-id/:searchValue')
  @MessagePattern('connections.find-connection-by-cadastral-key-or-card-id')
  async getConnectionByCadastralKeyOrCardId(
    @Payload()
    payload: {
      searchValue: string;
      limit?: number;
      offset?: number;
    },
  ) {
    return this.connectionService.findConnectionAndPropertyByCadastralKeyOrCardId(
      payload.searchValue,
      payload.limit ?? 100,
      payload.offset ?? 0,
    );
  }

  @Get('find-connection-with-property-by-cadastral-key/:cadastralKey')
  @MessagePattern('connections.find-connection-with-property-by-cadastral-key')
  async getConnectionWithPropertyByCadastralKey(
    @Payload() cadastralKey: string,
  ) {
    return this.connectionService.findConnectionWithPropertyByCadastralKey(
      cadastralKey,
    );
  }

  @Get('get-all-connections-with-property')
  @MessagePattern('connections.get-all-connections-with-property')
  async getAllConnectionsWithProperty(
    @Payload() params: { limit: number; offset: number; query?: string },
  ) {
    return await this.connectionService.findAllConnectionsWithProperty(params);
  }

  @Get('get-connections-paginated')
  @MessagePattern('connections.get-connections-paginated')
  async getConnectionsPaginated(
    @Payload()
    params: {
      limit: number;
      offset: number;
      query?: string;
      hasIncidents?: 'yes' | 'no';
      status?: string;
      sewerage?: 'yes' | 'no';
      hasCoordinates?: 'yes' | 'no';
      searchField?: string;
    },
  ) {
    return this.connectionService.getConnectionsPaginated(params);
  }

  // ── State Management ────────────────────────────────────────────────────────

  @Post('change-connection-state')
  @MessagePattern('connections.change-connection-state')
  async changeConnectionState(
    @Payload()
    data: {
      connectionId: string;
      newStateId: number;
      userId: string;
      motivo: string;
      detallesTecnicos?: Record<string, unknown>;
    },
  ) {
    this.logger.log(
      `📥 [CONNECTION-SERVICE <- KAFKA] Pattern: 'connections.change-connection-state' | Connection: ${data.connectionId} -> Target State: ${data.newStateId} | User: ${data.userId}`,
    );
    const result = await this.connectionService.changeConnectionState(
      data.connectionId,
      data.newStateId,
      data.userId,
      data.motivo,
      data.detallesTecnicos,
    );
    this.logger.log(
      `📤 [CONNECTION-SERVICE -> KAFKA-RPC] Completed 'connections.change-connection-state' for ${data.connectionId} -> New State: ${result.currentStateName} (ID: ${result.currentStateId})`,
    );
    return result;
  }

  @Get('get-connection-state-history')
  @MessagePattern('connections.get-connection-state-history')
  async getConnectionStateHistory(
    @Payload()
    data: {
      connectionId: string;
      limit?: number;
      offset?: number;
    },
  ) {
    this.logger.log(
      `📥 [CONNECTION-SERVICE <- KAFKA] Pattern: 'connections.get-connection-state-history' | Connection: ${data.connectionId} | Limit: ${data.limit ?? 50}`,
    );
    return this.connectionService.getConnectionStateHistory(
      data.connectionId,
      data.limit ?? 50,
      data.offset ?? 0,
    );
  }

  @Get('get-connections-by-state')
  @MessagePattern('connections.get-connections-by-state')
  async getConnectionsByState(
    @Payload()
    data: {
      stateId: number;
      sector?: number;
      limit?: number;
      offset?: number;
    },
  ) {
    this.logger.log(
      `📥 [CONNECTION-SERVICE <- KAFKA] Pattern: 'connections.get-connections-by-state' | State ID: ${data.stateId} | Sector: ${data.sector ?? 'ALL'} | Limit: ${data.limit ?? 100}`,
    );
    return this.connectionService.getConnectionsByState(
      data.stateId,
      data.sector,
      data.limit ?? 100,
      data.offset ?? 0,
    );
  }

  @Get('get-state-summary-dashboard')
  @MessagePattern('connections.get-state-summary-dashboard')
  async getStateSummaryDashboard() {
    this.logger.log(`📥 [CONNECTION-SERVICE <- KAFKA] Pattern: 'connections.get-state-summary-dashboard'`);
    return this.connectionService.getStateSummaryDashboard();
  }

  @Post('bulk-change-connection-state')
  @MessagePattern('connections.bulk-change-connection-state')
  async bulkChangeConnectionState(
    @Payload()
    data: {
      connectionIds: string[];
      newStateId: number;
      userId: string;
      motivo: string;
    },
  ) {
    this.logger.log(
      `📥 [CONNECTION-SERVICE <- KAFKA] Pattern: 'connections.bulk-change-connection-state' | Connections: ${data.connectionIds?.length} | Target State: ${data.newStateId} | User: ${data.userId}`,
    );
    const result = await this.connectionService.bulkChangeConnectionState(
      data.connectionIds,
      data.newStateId,
      data.userId,
      data.motivo,
    );
    this.logger.log(
      `📤 [CONNECTION-SERVICE -> KAFKA-RPC] Completed 'connections.bulk-change-connection-state' | Updated: ${result.updatedCount} connections to ${result.stateName}`,
    );
    return result;
  }

  @Get('find-property-with-client-by-cadastral-key-or-card-id-or-like-name')
  @MessagePattern(
    'connections.find-property-with-client-by-cadastral-key-or-card-id-or-like-name',
  )
  async findPropertyWithClientByCadastralKeyOrCardIdOrLikeName(
    @Payload()
    data: {
      searchValue: string;
      limit?: number;
      offset?: number;
    },
  ) {
    return this.connectionService.findPropertyWithClientByCadastralKeyOrCardIdOrLikeName(
      data.searchValue,
      data.limit ?? 50,
      data.offset ?? 0,
    );
  }

  @Get('get-dashboard-connections-by-client-id/:clientId')
  @MessagePattern('connections.get-dashboard-connections-by-client-id')
  async getDashboardConnectionsByClientId(@Payload() clientId: string) {
    return this.connectionService.getDashboardConnectionsByClientId(clientId);
  }

  @Get('get-dashboard-global-client-id/:clientId')
  @MessagePattern('connections.get-dashboard-global-client-id')
  async getDashboardGlobalClientId(@Payload() clientId: string) {
    return this.connectionService.getDashboardGlobalClientId(clientId);
  }

  // ── Basic Update (meterNumber + facade/meter photos) ────────────────────────
  @Put('update-connection-basic/:connectionId')
  @MessagePattern('connections.update-connection-basic')
  async updateConnectionBasic(
    @Payload() request: UpdateConnectionBasicRequest,
  ) {
    return this.connectionService.updateConnectionBasic(request);
  }
}
