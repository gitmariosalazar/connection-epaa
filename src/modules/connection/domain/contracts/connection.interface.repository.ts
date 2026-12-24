import {
  ConnectionAndPropertyResponse,
  ConnectionResponse,
  ConnectionWithoutPropertyResponse,
  ConnectionWithPropertyResponse,
  PropertyWithClientResponse,
} from '../schemas/dto/response/connection.response';
import {
  DashboardAdvanceResponse,
  DashboardUpdatedRecordsResponse,
  LiveMapConnectionResponse,
} from '../schemas/dto/response/dashboard.response';
import {
  AdvanceDashboardDateFilter,
  DashboardUpdatedRecordsFilter,
} from '../schemas/dto/request/advance-dashboard-stats.query';
import { ConnectionModel } from '../schemas/models/connection.model';
import {
  BulkStateChangeResponse,
  ConnectionsByStateResponse,
  ConnectionStateHistoryResponse,
  ConnectionStateResponse,
  StateSummaryResponse,
} from '../schemas/dto/response/connection-state.response';
import {
  ClientDashboardResponse,
  ConnectionDashboardResponse,
} from '../schemas/dto/response/view-dashboard.response';
import { CustomerDashboardResponseDto } from '../schemas/dto/response/customer-dashboard.dto';
import {
  MeterChangeDetail,
  UploadedMeterChangePhoto,
} from '../schemas/dto/request/change-meter.connection.request';
import { MeterChangeResponse } from '../schemas/dto/response/meter-change.response';
import { UpdateConnectionBasicResponse } from '../schemas/dto/response/update.connection_basic.response';

export interface InterfaceConnectionRepository {
  getCustomerDashboard(
    clientId: string,
  ): Promise<CustomerDashboardResponseDto | null>;
  getAdvanceDashboardStats(
    filter?: AdvanceDashboardDateFilter,
  ): Promise<DashboardAdvanceResponse>;
  getDashboardUpdatedRecords(
    filter: DashboardUpdatedRecordsFilter,
  ): Promise<DashboardUpdatedRecordsResponse>;
  getLiveUpdateMapConnections(): Promise<LiveMapConnectionResponse[]>;
  updateConnection(
    connectionId: string,
    connection: ConnectionModel,
  ): Promise<ConnectionResponse | null>;
  createConnection(
    connection: ConnectionModel,
  ): Promise<ConnectionResponse | null>;
  getConnectionById(connectionId: string): Promise<ConnectionResponse | null>;
  deleteConnection(connectionId: string): Promise<boolean>;
  verifyConnectionExists(connectionId: string): Promise<boolean>;
  findAllConnections(
    limit: number,
    offset: number,
  ): Promise<ConnectionResponse[]>;
  findConnectionAndPropertyByCadastralKey(
    cadastralKey: string,
  ): Promise<ConnectionAndPropertyResponse | null>;
  findConnectionAndPropertyByCadastralKeyOrCardId(
    searchValue: string,
    limit: number,
    offset: number,
  ): Promise<ConnectionAndPropertyResponse[]>;
  findConnectionWithPropertyByCadastralKey(
    cadastralKey: string,
  ): Promise<ConnectionWithPropertyResponse | null>;

  findPropertyWithClientByCadastralKeyOrCardIdOrLikeName(
    searchValue: string,
    limit: number,
    offset: number,
  ): Promise<PropertyWithClientResponse[]>;

  findConnectionsBySector(
    sector: string,
    limit: number,
    offset: number,
  ): Promise<ConnectionResponse[]>;
  findAllConnectionsByClientId(
    clientId: string,
    limit: number,
    offset: number,
  ): Promise<ConnectionResponse[]>;

  findAllConnectionsWithProperty(params: {
    limit: number;
    offset: number;
    query?: string;
  }): Promise<ConnectionWithoutPropertyResponse[]>;

  getConnectionsPaginated(params: {
    limit: number;
    offset: number;
    query?: string;
    hasIncidents?: 'yes' | 'no';
    status?: string;
    sewerage?: 'yes' | 'no';
    hasCoordinates?: 'yes' | 'no';
    searchField?: string;
  }): Promise<ConnectionResponse[]>;

  // ── State Management ──────────────────────────────────────────────────────
  changeConnectionState(
    connectionId: string,
    newStateId: number,
    userId: string,
    motivo: string,
    detallesTecnicos?: Record<string, any>,
  ): Promise<ConnectionStateResponse>;

  getConnectionStateHistory(
    connectionId: string,
    limit: number,
    offset: number,
  ): Promise<ConnectionStateHistoryResponse[]>;

  getConnectionsByState(
    stateId: number,
    sector?: number,
    limit?: number,
    offset?: number,
  ): Promise<ConnectionsByStateResponse[]>;

  getStateSummaryDashboard(): Promise<StateSummaryResponse[]>;

  bulkChangeConnectionState(
    connectionIds: string[],
    newStateId: number,
    userId: string,
    motivo: string,
  ): Promise<BulkStateChangeResponse>;
  getDashboardGlobalClientId(
    clientId: string,
  ): Promise<ClientDashboardResponse | null>;

  getDashboardConnectionsByClientId(
    clientId: string,
  ): Promise<ConnectionDashboardResponse[]>;

  // ── Meter Change ──────────────────────────────────────────────────────
  registerMeterChange(
    connectionId: string,
    changeDetail: MeterChangeDetail,
    photos: UploadedMeterChangePhoto[],
  ): Promise<MeterChangeResponse>;

  updateMeterNumberByReader(
    connectionId: string,
    changeDetail: MeterChangeDetail,
    photos: UploadedMeterChangePhoto[],
  ): Promise<MeterChangeResponse>;

  // ── Basic Update (meterNumber + facade/meter photos) ──────────────────
  updateConnectionBasic(
    connectionId: string,
    meterNumber: string | undefined,
    photosFacade: UploadedMeterChangePhoto[],
    photosMeter: UploadedMeterChangePhoto[],
    userId?: string,
    description?: string,
  ): Promise<UpdateConnectionBasicResponse>;
}
