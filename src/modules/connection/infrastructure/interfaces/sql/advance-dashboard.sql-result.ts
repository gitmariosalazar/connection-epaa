export interface RawDashboardSummaryStats {
  total_universo?: number | string | null;
  total_completadas?: number | string | null;
  total_pendientes?: number | string | null;
  pct_progreso_total?: number | string | null;
  actualizaciones_hoy?: number | string | null;
  actualizaciones_en_rango?: number | string | null;
}

export interface RawDashboardHistoryItem {
  fecha?: string | null;
  registros_completados?: number | string | null;
}

export interface RawDashboardDistributionItem {
  categoria?: string | null;
  cantidad?: number | string | null;
}

export interface RawDashboardZoneAdvanceItem {
  zona_id?: number | string | null;
  total?: number | string | null;
  completados?: number | string | null;
  pendientes?: number | string | null;
}

export interface RawDashboardRateDistributionItem {
  tarifa?: string | null;
  cantidad?: number | string | null;
}

export interface RawDashboardSewerageCoverage {
  con_alcantarillado?: number | string | null;
  sin_alcantarillado?: number | string | null;
}

export interface RawDashboardGpsQuality {
  precision_promedio?: number | string | null;
}

export interface RawDashboardRecentInstallationCoord {
  coordenadas?: string | null;
  fecha?: string | null;
}

export interface RawDashboardGrowthCurveItem {
  mes?: string | null;
  nuevas_acometidas?: number | string | null;
}

export interface RawDashboardServedPopulation {
  total_habitantes?: number | string | null;
}

export interface RawDashboardMeterCoverage {
  con_medidor?: number | string | null;
  sin_medidor?: number | string | null;
}

export interface RawDashboardNetworkStatus {
  activas?: number | string | null;
  inactivas?: number | string | null;
}

export interface RawDashboardFunnelStep {
  paso?: string | null;
  total?: number | string | null;
}

export interface RawDashboardSectorAdvanceItem {
  sector?: number | string | null;
  total?: number | string | null;
  totalActualizadas?: number | string | null;
  pendientes?: number | string | null;
  porcentaje?: number | string | null;
  sinGeolocalizacion?: number | string | null;
  sinPredio?: number | string | null;
  sinCliente?: number | string | null;
  conFachada?: number | string | null;
  sinFachada?: number | string | null;
  porcentajeFachada?: number | string | null;
  medidoresActualizados?: number | string | null;
  conUbicacionRuta?: number | string | null;
  actualizadasEnFecha?: number | string | null;
  actualizadasEnRango?: number | string | null;
}

export interface RawDashboardFacadeCoverage {
  con_fachada?: number | string | null;
  sin_fachada?: number | string | null;
  porcentaje_fachada?: number | string | null;
}

export interface RawDashboardMeterUpdateProgress {
  actualizados?: number | string | null;
  pendientes?: number | string | null;
  porcentaje_actualizados?: number | string | null;
  actualizados_en_fecha?: number | string | null;
  actualizados_en_rango?: number | string | null;
}

export interface RawDashboardRouteLocationCoverage {
  con_ubicacion_ruta?: number | string | null;
  sin_ubicacion_ruta?: number | string | null;
  porcentaje_ubicacion_ruta?: number | string | null;
}

export interface RawDashboardConnectionTypeItem {
  tipo?: string | null;
  cantidad?: number | string | null;
}

export interface RawDashboardDateFilterApplied {
  fechaReferencia?: string | null;
  fechaInicio?: string | null;
  fechaFin?: string | null;
  historicoInicio?: string | null;
  historicoFin?: string | null;
  sector?: number | string | null;
  zonaId?: number | string | null;
}

export interface RawDashboardTableOperationBreakdown {
  nuevos?: number | string | null;
  modificados?: number | string | null;
}

export interface RawDashboardTableUpdateSnapshot {
  acometidas?: number | string | null;
  ciudadanos?: number | string | null;
  empresas?: number | string | null;
  predios?: number | string | null;
  medidoresActualizados?: number | string | null;
  geolocalizaciones?: number | string | null;
  conFachadaActualizadas?: number | string | null;
  acometidasCompletas?: number | string | null;
  totalRegistrosActualizados?: number | string | null;
  desgloseOperacion?: {
    acometida?: RawDashboardTableOperationBreakdown | null;
    ciudadano?: RawDashboardTableOperationBreakdown | null;
    empresa?: RawDashboardTableOperationBreakdown | null;
    predio?: RawDashboardTableOperationBreakdown | null;
  } | null;
}

export interface RawDashboardTableTotalSummary {
  total?: number | string | null;
  actualizadosEnFecha?: number | string | null;
  actualizadosEnRango?: number | string | null;
  nuevosEnFecha?: number | string | null;
  modificadosEnFecha?: number | string | null;
  nuevosEnRango?: number | string | null;
  modificadosEnRango?: number | string | null;
  ultimaActualizacion?: string | null;
}

export interface RawDashboardTablesBreakdown {
  acometida?: RawDashboardTableTotalSummary | null;
  ciudadano?: RawDashboardTableTotalSummary | null;
  empresa?: RawDashboardTableTotalSummary | null;
  predio?: RawDashboardTableTotalSummary | null;
}

export interface RawDashboardDailyTableAdvanceItem {
  fecha?: string | null;
  acometidas?: number | string | null;
  ciudadanos?: number | string | null;
  empresas?: number | string | null;
  predios?: number | string | null;
  medidoresActualizados?: number | string | null;
  conFachada?: number | string | null;
  total?: number | string | null;
}

export interface RawDashboardDateAdvanceStats {
  filtro?: RawDashboardDateFilterApplied | null;
  enFecha?: RawDashboardTableUpdateSnapshot | null;
  enRango?: RawDashboardTableUpdateSnapshot | null;
  porTabla?: RawDashboardTablesBreakdown | null;
  serieDiaria?: RawDashboardDailyTableAdvanceItem[] | null;
}

export interface AdvanceDashboardStatsRawJson {
  resumen?: RawDashboardSummaryStats | null;
  historico?: RawDashboardHistoryItem[] | null;
  distribucion?: RawDashboardDistributionItem[] | null;
  porZonas?: RawDashboardZoneAdvanceItem[] | null;
  distribucionTarifas?: RawDashboardRateDistributionItem[] | null;
  coberturaAlcantarillado?: RawDashboardSewerageCoverage | null;
  calidadGps?: RawDashboardGpsQuality | null;
  instalacionesRecientesCoords?: RawDashboardRecentInstallationCoord[] | null;
  curvaCrecimiento?: RawDashboardGrowthCurveItem[] | null;
  poblacionServida?: RawDashboardServedPopulation | null;
  coberturaMedidores?: RawDashboardMeterCoverage | null;
  estadoRed?: RawDashboardNetworkStatus | null;
  embudo?: RawDashboardFunnelStep[] | null;
  porSectores?: RawDashboardSectorAdvanceItem[] | null;
  coberturaFachadas?: RawDashboardFacadeCoverage | null;
  actualizacionMedidores?: RawDashboardMeterUpdateProgress | null;
  coberturaUbicacionRuta?: RawDashboardRouteLocationCoverage | null;
  distribucionTipoAcometida?: RawDashboardConnectionTypeItem[] | null;
  avancePorFecha?: RawDashboardDateAdvanceStats | null;
}

export interface AdvanceDashboardStatsSqlRow {
  stats: AdvanceDashboardStatsRawJson | string | null;
}

export interface DashboardUpdatedRecordSqlRow {
  entity: 'acometida' | 'ciudadano' | 'empresa' | 'predio';
  record_id: string;
  cadastral_key: string | null;
  client_id: string | null;
  display_name: string | null;
  address: string | null;
  sector: number | string | null;
  zone_id: number | string | null;
  meter_number: string | null;
  has_facade: boolean | null;
  meter_updated: boolean | null;
  has_route_location: boolean | null;
  operation_type: 'CREADO' | 'ACTUALIZADO';
  updated_at: Date | string;
  total_count: number | string;
}
