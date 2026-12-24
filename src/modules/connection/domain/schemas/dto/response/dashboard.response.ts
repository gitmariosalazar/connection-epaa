export interface DashboardSummaryStats {
  total_universo: number;
  total_completadas: number;
  total_pendientes: number;
  pct_progreso_total: number;
  actualizaciones_hoy: number;
  actualizaciones_en_rango: number;
}

export interface DashboardHistoryItem {
  fecha: string;
  registros_completados: number;
}

export interface DashboardDistributionItem {
  categoria: string;
  cantidad: number;
}

export interface DashboardZoneAdvanceItem {
  zona_id: number | null;
  total: number;
  completados: number;
  pendientes: number;
}

export interface DashboardRateDistributionItem {
  tarifa: string;
  cantidad: number;
}

export interface DashboardSewerageCoverage {
  con_alcantarillado: number;
  sin_alcantarillado: number;
}

export interface DashboardGpsQuality {
  precision_promedio: number;
}

export interface DashboardRecentInstallationCoord {
  coordenadas: string;
  fecha: string;
}

export interface DashboardGrowthCurveItem {
  mes: string;
  nuevas_acometidas: number;
}

export interface DashboardServedPopulation {
  total_habitantes: number;
}

export interface DashboardMeterCoverage {
  con_medidor: number;
  sin_medidor: number;
}

export interface DashboardNetworkStatus {
  activas: number;
  inactivas: number;
}

export interface DashboardFunnelStep {
  paso: string;
  total: number;
}

export interface DashboardSectorAdvanceItem {
  sector: number;
  total: number;
  totalActualizadas: number;
  pendientes: number;
  porcentaje: number;
  sinGeolocalizacion: number;
  sinPredio: number;
  sinCliente: number;
  conFachada: number;
  sinFachada: number;
  porcentajeFachada: number;
  medidoresActualizados: number;
  conUbicacionRuta: number;
  actualizadasEnFecha: number;
  actualizadasEnRango: number;
}

export interface DashboardFacadeCoverage {
  con_fachada: number;
  sin_fachada: number;
  porcentaje_fachada: number;
}

export interface DashboardMeterUpdateProgress {
  actualizados: number;
  pendientes: number;
  porcentaje_actualizados: number;
  actualizados_en_fecha: number;
  actualizados_en_rango: number;
}

export interface DashboardRouteLocationCoverage {
  con_ubicacion_ruta: number;
  sin_ubicacion_ruta: number;
  porcentaje_ubicacion_ruta: number;
}

export interface DashboardConnectionTypeItem {
  tipo: string;
  cantidad: number;
}

export interface DashboardDateFilterApplied {
  fechaReferencia: string;
  fechaInicio: string;
  fechaFin: string;
  historicoInicio: string;
  historicoFin: string;
  sector: number | null;
  zonaId: number | null;
}

export interface DashboardTableOperationBreakdown {
  nuevos: number;
  modificados: number;
}

export interface DashboardTableUpdateSnapshot {
  acometidas: number;
  ciudadanos: number;
  empresas: number;
  predios: number;
  medidoresActualizados: number;
  geolocalizaciones: number;
  conFachadaActualizadas: number;
  acometidasCompletas: number;
  totalRegistrosActualizados: number;
  desgloseOperacion: {
    acometida: DashboardTableOperationBreakdown;
    ciudadano: DashboardTableOperationBreakdown;
    empresa: DashboardTableOperationBreakdown;
    predio: DashboardTableOperationBreakdown;
  };
}

export interface DashboardTableTotalSummary {
  total: number;
  actualizadosEnFecha: number;
  actualizadosEnRango: number;
  nuevosEnFecha: number;
  modificadosEnFecha: number;
  nuevosEnRango: number;
  modificadosEnRango: number;
  ultimaActualizacion: string | null;
}

export interface DashboardTablesBreakdown {
  acometida: DashboardTableTotalSummary;
  ciudadano: DashboardTableTotalSummary;
  empresa: DashboardTableTotalSummary;
  predio: DashboardTableTotalSummary;
}

export interface DashboardDailyTableAdvanceItem {
  fecha: string;
  acometidas: number;
  ciudadanos: number;
  empresas: number;
  predios: number;
  medidoresActualizados: number;
  conFachada: number;
  total: number;
}

export interface DashboardDateAdvanceStats {
  filtro: DashboardDateFilterApplied;
  enFecha: DashboardTableUpdateSnapshot;
  enRango: DashboardTableUpdateSnapshot;
  porTabla: DashboardTablesBreakdown;
  serieDiaria: DashboardDailyTableAdvanceItem[];
}

export interface DashboardAdvanceResponse {
  resumen: DashboardSummaryStats;
  historico: DashboardHistoryItem[];
  distribucion: DashboardDistributionItem[];
  porZonas: DashboardZoneAdvanceItem[];
  distribucionTarifas: DashboardRateDistributionItem[];
  coberturaAlcantarillado: DashboardSewerageCoverage;
  calidadGps: DashboardGpsQuality;
  instalacionesRecientesCoords: DashboardRecentInstallationCoord[];
  curvaCrecimiento: DashboardGrowthCurveItem[];
  poblacionServida: DashboardServedPopulation;
  coberturaMedidores: DashboardMeterCoverage;
  estadoRed: DashboardNetworkStatus;
  embudo: DashboardFunnelStep[];
  porSectores: DashboardSectorAdvanceItem[];
  coberturaFachadas: DashboardFacadeCoverage;
  actualizacionMedidores: DashboardMeterUpdateProgress;
  coberturaUbicacionRuta: DashboardRouteLocationCoverage;
  distribucionTipoAcometida: DashboardConnectionTypeItem[];
  avancePorFecha: DashboardDateAdvanceStats;
}

export type DashboardUpdatedRecordEntityType =
  | 'acometida'
  | 'ciudadano'
  | 'empresa'
  | 'predio';

export type DashboardRecordOperationType = 'CREADO' | 'ACTUALIZADO';

export interface DashboardUpdatedRecordItem {
  entity: DashboardUpdatedRecordEntityType;
  recordId: string;
  cadastralKey: string | null;
  clientId: string | null;
  displayName: string;
  address: string | null;
  sector: number | null;
  zoneId: number | null;
  meterNumber: string | null;
  hasFacade: boolean | null;
  meterUpdated: boolean | null;
  hasRouteLocation: boolean | null;
  operationType: DashboardRecordOperationType;
  updatedAt: string;
}

export interface DashboardUpdatedRecordsResponse {
  items: DashboardUpdatedRecordItem[];
  total: number;
  limit: number;
  offset: number;
  filtro: {
    fechaInicio: string;
    fechaFin: string;
    entity: string;
    sector: number | null;
    hasFacade: string;
    search: string | null;
  };
}

export interface LiveMapConnectionResponse {
  connectionId: string;
  cadastralKey: string;
  clientName: string;
  address: string | null;
  sector: number;
  zoneId: number;
  latitude: number;
  longitude: number;
  lastUpdated: string;
  statusCategory:
    | 'Completado (Full)'
    | 'Pendiente Datos Cliente'
    | 'Pendiente Ficha Predial'
    | 'Pendiente Geolocalización';
  markerColor: string;
  hasFacade: boolean;
  meterUpdated: boolean;
  hasRouteLocation: boolean;
}
