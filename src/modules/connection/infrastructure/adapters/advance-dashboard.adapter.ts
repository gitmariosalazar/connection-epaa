import {
  AdvanceDashboardDateFilter,
  DashboardUpdatedRecordsFilter,
} from '../../domain/schemas/dto/request/advance-dashboard-stats.query';
import {
  DashboardAdvanceResponse,
  DashboardDailyTableAdvanceItem,
  DashboardTableOperationBreakdown,
  DashboardTableTotalSummary,
  DashboardTableUpdateSnapshot,
  DashboardUpdatedRecordsResponse,
} from '../../domain/schemas/dto/response/dashboard.response';
import {
  AdvanceDashboardStatsRawJson,
  DashboardUpdatedRecordSqlRow,
  RawDashboardDailyTableAdvanceItem,
  RawDashboardTableOperationBreakdown,
  RawDashboardTableTotalSummary,
  RawDashboardTableUpdateSnapshot,
} from '../interfaces/sql/advance-dashboard.sql-result';

export class AdvanceDashboardAdapter {
  public static toResponse(
    rawInput: AdvanceDashboardStatsRawJson | string | null | undefined,
    filter: AdvanceDashboardDateFilter,
  ): DashboardAdvanceResponse {
    const raw = AdvanceDashboardAdapter.parseRawJson(rawInput);

    return {
      resumen: (() => {
        const totalUniverso = AdvanceDashboardAdapter.toNumber(
          raw.resumen?.total_universo,
        );
        const pctProgresoTotal = AdvanceDashboardAdapter.toNumber(
          raw.resumen?.pct_progreso_total,
        );
        const totalCompletadas =
          raw.resumen?.total_completadas !== undefined &&
          raw.resumen?.total_completadas !== null
            ? AdvanceDashboardAdapter.toNumber(raw.resumen.total_completadas)
            : Math.round((totalUniverso * pctProgresoTotal) / 100);
        const totalPendientes =
          raw.resumen?.total_pendientes !== undefined &&
          raw.resumen?.total_pendientes !== null
            ? AdvanceDashboardAdapter.toNumber(raw.resumen.total_pendientes)
            : Math.max(totalUniverso - totalCompletadas, 0);

        return {
          total_universo: totalUniverso,
          total_completadas: totalCompletadas,
          total_pendientes: totalPendientes,
          pct_progreso_total: pctProgresoTotal,
          actualizaciones_hoy: AdvanceDashboardAdapter.toNumber(
            raw.resumen?.actualizaciones_hoy,
          ),
          actualizaciones_en_rango:
            raw.resumen?.actualizaciones_en_rango !== undefined &&
            raw.resumen?.actualizaciones_en_rango !== null
              ? AdvanceDashboardAdapter.toNumber(
                  raw.resumen.actualizaciones_en_rango,
                )
              : AdvanceDashboardAdapter.toNumber(
                  raw.resumen?.actualizaciones_hoy,
                ),
        };
      })(),
      historico: (raw.historico ?? []).map((item) => ({
        fecha: AdvanceDashboardAdapter.toString(item.fecha),
        registros_completados: AdvanceDashboardAdapter.toNumber(
          item.registros_completados,
        ),
      })),
      distribucion: (raw.distribucion ?? []).map((item) => ({
        categoria: AdvanceDashboardAdapter.toString(item.categoria),
        cantidad: AdvanceDashboardAdapter.toNumber(item.cantidad),
      })),
      porZonas: (raw.porZonas ?? []).map((item) => ({
        zona_id:
          item.zona_id === null || item.zona_id === undefined
            ? null
            : AdvanceDashboardAdapter.toNumber(item.zona_id),
        total: AdvanceDashboardAdapter.toNumber(item.total),
        completados: AdvanceDashboardAdapter.toNumber(item.completados),
        pendientes: AdvanceDashboardAdapter.toNumber(item.pendientes),
      })),
      distribucionTarifas: (raw.distribucionTarifas ?? []).map((item) => ({
        tarifa: AdvanceDashboardAdapter.toString(item.tarifa),
        cantidad: AdvanceDashboardAdapter.toNumber(item.cantidad),
      })),
      coberturaAlcantarillado: {
        con_alcantarillado: AdvanceDashboardAdapter.toNumber(
          raw.coberturaAlcantarillado?.con_alcantarillado,
        ),
        sin_alcantarillado: AdvanceDashboardAdapter.toNumber(
          raw.coberturaAlcantarillado?.sin_alcantarillado,
        ),
      },
      calidadGps: {
        precision_promedio: AdvanceDashboardAdapter.toNumber(
          raw.calidadGps?.precision_promedio,
        ),
      },
      instalacionesRecientesCoords: (
        raw.instalacionesRecientesCoords ?? []
      ).map((item) => ({
        coordenadas: AdvanceDashboardAdapter.toString(item.coordenadas),
        fecha: AdvanceDashboardAdapter.toString(item.fecha),
      })),
      curvaCrecimiento: (raw.curvaCrecimiento ?? []).map((item) => ({
        mes: AdvanceDashboardAdapter.toString(item.mes),
        nuevas_acometidas: AdvanceDashboardAdapter.toNumber(
          item.nuevas_acometidas,
        ),
      })),
      poblacionServida: {
        total_habitantes: AdvanceDashboardAdapter.toNumber(
          raw.poblacionServida?.total_habitantes,
        ),
      },
      coberturaMedidores: {
        con_medidor: AdvanceDashboardAdapter.toNumber(
          raw.coberturaMedidores?.con_medidor,
        ),
        sin_medidor: AdvanceDashboardAdapter.toNumber(
          raw.coberturaMedidores?.sin_medidor,
        ),
      },
      estadoRed: {
        activas: AdvanceDashboardAdapter.toNumber(raw.estadoRed?.activas),
        inactivas: AdvanceDashboardAdapter.toNumber(raw.estadoRed?.inactivas),
      },
      embudo: (raw.embudo ?? []).map((item) => ({
        paso: AdvanceDashboardAdapter.toString(item.paso),
        total: AdvanceDashboardAdapter.toNumber(item.total),
      })),
      porSectores: (raw.porSectores ?? []).map((item) => ({
        sector: AdvanceDashboardAdapter.toNumber(item.sector),
        total: AdvanceDashboardAdapter.toNumber(item.total),
        totalActualizadas: AdvanceDashboardAdapter.toNumber(
          item.totalActualizadas,
        ),
        pendientes: AdvanceDashboardAdapter.toNumber(item.pendientes),
        porcentaje: AdvanceDashboardAdapter.toNumber(item.porcentaje),
        sinGeolocalizacion: AdvanceDashboardAdapter.toNumber(
          item.sinGeolocalizacion,
        ),
        sinPredio: AdvanceDashboardAdapter.toNumber(item.sinPredio),
        sinCliente: AdvanceDashboardAdapter.toNumber(item.sinCliente),
        conFachada: AdvanceDashboardAdapter.toNumber(item.conFachada),
        sinFachada: AdvanceDashboardAdapter.toNumber(item.sinFachada),
        porcentajeFachada: AdvanceDashboardAdapter.toNumber(
          item.porcentajeFachada,
        ),
        medidoresActualizados: AdvanceDashboardAdapter.toNumber(
          item.medidoresActualizados,
        ),
        conUbicacionRuta: AdvanceDashboardAdapter.toNumber(
          item.conUbicacionRuta,
        ),
        actualizadasEnFecha: AdvanceDashboardAdapter.toNumber(
          item.actualizadasEnFecha,
        ),
        actualizadasEnRango:
          item.actualizadasEnRango !== undefined &&
          item.actualizadasEnRango !== null
            ? AdvanceDashboardAdapter.toNumber(item.actualizadasEnRango)
            : AdvanceDashboardAdapter.toNumber(item.actualizadasEnFecha),
      })),
      coberturaFachadas: {
        con_fachada: AdvanceDashboardAdapter.toNumber(
          raw.coberturaFachadas?.con_fachada,
        ),
        sin_fachada: AdvanceDashboardAdapter.toNumber(
          raw.coberturaFachadas?.sin_fachada,
        ),
        porcentaje_fachada: AdvanceDashboardAdapter.toNumber(
          raw.coberturaFachadas?.porcentaje_fachada,
        ),
      },
      actualizacionMedidores: {
        actualizados: AdvanceDashboardAdapter.toNumber(
          raw.actualizacionMedidores?.actualizados,
        ),
        pendientes: AdvanceDashboardAdapter.toNumber(
          raw.actualizacionMedidores?.pendientes,
        ),
        porcentaje_actualizados: AdvanceDashboardAdapter.toNumber(
          raw.actualizacionMedidores?.porcentaje_actualizados,
        ),
        actualizados_en_fecha: AdvanceDashboardAdapter.toNumber(
          raw.actualizacionMedidores?.actualizados_en_fecha,
        ),
        actualizados_en_rango:
          raw.actualizacionMedidores?.actualizados_en_rango !== undefined &&
          raw.actualizacionMedidores?.actualizados_en_rango !== null
            ? AdvanceDashboardAdapter.toNumber(
                raw.actualizacionMedidores.actualizados_en_rango,
              )
            : raw.avancePorFecha?.enRango?.medidoresActualizados !==
                  undefined &&
                raw.avancePorFecha?.enRango?.medidoresActualizados !== null
              ? AdvanceDashboardAdapter.toNumber(
                  raw.avancePorFecha.enRango.medidoresActualizados,
                )
              : AdvanceDashboardAdapter.toNumber(
                  raw.actualizacionMedidores?.actualizados_en_fecha,
                ),
      },
      coberturaUbicacionRuta: {
        con_ubicacion_ruta: AdvanceDashboardAdapter.toNumber(
          raw.coberturaUbicacionRuta?.con_ubicacion_ruta,
        ),
        sin_ubicacion_ruta: AdvanceDashboardAdapter.toNumber(
          raw.coberturaUbicacionRuta?.sin_ubicacion_ruta,
        ),
        porcentaje_ubicacion_ruta: AdvanceDashboardAdapter.toNumber(
          raw.coberturaUbicacionRuta?.porcentaje_ubicacion_ruta,
        ),
      },
      distribucionTipoAcometida: (raw.distribucionTipoAcometida ?? []).map(
        (item) => ({
          tipo: AdvanceDashboardAdapter.toString(item.tipo),
          cantidad: AdvanceDashboardAdapter.toNumber(item.cantidad),
        }),
      ),
      avancePorFecha: {
        filtro: {
          fechaReferencia:
            raw.avancePorFecha?.filtro?.fechaReferencia ?? filter.referenceDate,
          fechaInicio:
            raw.avancePorFecha?.filtro?.fechaInicio ?? filter.startDate,
          fechaFin: raw.avancePorFecha?.filtro?.fechaFin ?? filter.endDate,
          historicoInicio:
            raw.avancePorFecha?.filtro?.historicoInicio ??
            filter.historyStartDate,
          historicoFin:
            raw.avancePorFecha?.filtro?.historicoFin ?? filter.historyEndDate,
          sector:
            raw.avancePorFecha?.filtro?.sector !== undefined &&
            raw.avancePorFecha?.filtro?.sector !== null
              ? AdvanceDashboardAdapter.toNumber(
                  raw.avancePorFecha.filtro.sector,
                )
              : filter.sector,
          zonaId:
            raw.avancePorFecha?.filtro?.zonaId !== undefined &&
            raw.avancePorFecha?.filtro?.zonaId !== null
              ? AdvanceDashboardAdapter.toNumber(
                  raw.avancePorFecha.filtro.zonaId,
                )
              : filter.zoneId,
        },
        enFecha: AdvanceDashboardAdapter.mapSnapshot(
          raw.avancePorFecha?.enFecha,
        ),
        enRango: AdvanceDashboardAdapter.mapSnapshot(
          raw.avancePorFecha?.enRango,
        ),
        porTabla: {
          acometida: AdvanceDashboardAdapter.mapTableSummary(
            raw.avancePorFecha?.porTabla?.acometida,
          ),
          ciudadano: AdvanceDashboardAdapter.mapTableSummary(
            raw.avancePorFecha?.porTabla?.ciudadano,
          ),
          empresa: AdvanceDashboardAdapter.mapTableSummary(
            raw.avancePorFecha?.porTabla?.empresa,
          ),
          predio: AdvanceDashboardAdapter.mapTableSummary(
            raw.avancePorFecha?.porTabla?.predio,
          ),
        },
        serieDiaria: (raw.avancePorFecha?.serieDiaria ?? []).map((item) =>
          AdvanceDashboardAdapter.mapDailyItem(item),
        ),
      },
    };
  }

  public static toUpdatedRecordsResponse(
    rows: DashboardUpdatedRecordSqlRow[],
    filter: DashboardUpdatedRecordsFilter,
  ): DashboardUpdatedRecordsResponse {
    const total =
      rows.length > 0
        ? AdvanceDashboardAdapter.toNumber(rows[0].total_count)
        : 0;

    return {
      items: rows.map((row) => ({
        entity: row.entity,
        recordId: String(row.record_id),
        cadastralKey: row.cadastral_key ?? null,
        clientId: row.client_id ?? null,
        displayName: row.display_name ?? row.record_id,
        address: row.address ?? null,
        sector:
          row.sector !== null && row.sector !== undefined
            ? AdvanceDashboardAdapter.toNumber(row.sector)
            : null,
        zoneId:
          row.zone_id !== null && row.zone_id !== undefined
            ? AdvanceDashboardAdapter.toNumber(row.zone_id)
            : null,
        meterNumber: row.meter_number ?? null,
        hasFacade: row.has_facade === null ? null : Boolean(row.has_facade),
        meterUpdated:
          row.meter_updated === null ? null : Boolean(row.meter_updated),
        hasRouteLocation:
          row.has_route_location === null
            ? null
            : Boolean(row.has_route_location),
        operationType: row.operation_type === 'CREADO' ? 'CREADO' : 'ACTUALIZADO',
        updatedAt:
          row.updated_at instanceof Date
            ? row.updated_at.toISOString()
            : new Date(row.updated_at).toISOString(),
      })),
      total,
      limit: filter.limit,
      offset: filter.offset,
      filtro: {
        fechaInicio: filter.dateFilter.startDate,
        fechaFin: filter.dateFilter.endDate,
        entity: filter.entity,
        sector: filter.dateFilter.sector,
        hasFacade: filter.hasFacade,
        search: filter.search,
      },
    };
  }

  private static parseRawJson(
    rawInput: AdvanceDashboardStatsRawJson | string | null | undefined,
  ): AdvanceDashboardStatsRawJson {
    if (!rawInput) {
      return {};
    }

    if (typeof rawInput === 'string') {
      return JSON.parse(rawInput) as AdvanceDashboardStatsRawJson;
    }

    return rawInput;
  }

  private static mapOperationBreakdown(
    raw: RawDashboardTableOperationBreakdown | null | undefined,
  ): DashboardTableOperationBreakdown {
    return {
      nuevos: AdvanceDashboardAdapter.toNumber(raw?.nuevos),
      modificados: AdvanceDashboardAdapter.toNumber(raw?.modificados),
    };
  }

  private static mapSnapshot(
    raw: RawDashboardTableUpdateSnapshot | null | undefined,
  ): DashboardTableUpdateSnapshot {
    const acometidas = AdvanceDashboardAdapter.toNumber(raw?.acometidas);
    const ciudadanos = AdvanceDashboardAdapter.toNumber(raw?.ciudadanos);
    const empresas = AdvanceDashboardAdapter.toNumber(raw?.empresas);
    const predios = AdvanceDashboardAdapter.toNumber(raw?.predios);

    return {
      acometidas,
      ciudadanos,
      empresas,
      predios,
      medidoresActualizados: AdvanceDashboardAdapter.toNumber(
        raw?.medidoresActualizados,
      ),
      geolocalizaciones: AdvanceDashboardAdapter.toNumber(
        raw?.geolocalizaciones,
      ),
      conFachadaActualizadas: AdvanceDashboardAdapter.toNumber(
        raw?.conFachadaActualizadas,
      ),
      acometidasCompletas: AdvanceDashboardAdapter.toNumber(
        raw?.acometidasCompletas,
      ),
      totalRegistrosActualizados:
        raw?.totalRegistrosActualizados !== undefined &&
        raw?.totalRegistrosActualizados !== null
          ? AdvanceDashboardAdapter.toNumber(raw.totalRegistrosActualizados)
          : acometidas + ciudadanos + empresas + predios,
      desgloseOperacion: {
        acometida: AdvanceDashboardAdapter.mapOperationBreakdown(
          raw?.desgloseOperacion?.acometida,
        ),
        ciudadano: AdvanceDashboardAdapter.mapOperationBreakdown(
          raw?.desgloseOperacion?.ciudadano,
        ),
        empresa: AdvanceDashboardAdapter.mapOperationBreakdown(
          raw?.desgloseOperacion?.empresa,
        ),
        predio: AdvanceDashboardAdapter.mapOperationBreakdown(
          raw?.desgloseOperacion?.predio,
        ),
      },
    };
  }

  private static mapTableSummary(
    raw: RawDashboardTableTotalSummary | null | undefined,
  ): DashboardTableTotalSummary {
    return {
      total: AdvanceDashboardAdapter.toNumber(raw?.total),
      actualizadosEnFecha: AdvanceDashboardAdapter.toNumber(
        raw?.actualizadosEnFecha,
      ),
      actualizadosEnRango: AdvanceDashboardAdapter.toNumber(
        raw?.actualizadosEnRango,
      ),
      nuevosEnFecha: AdvanceDashboardAdapter.toNumber(raw?.nuevosEnFecha),
      modificadosEnFecha: AdvanceDashboardAdapter.toNumber(
        raw?.modificadosEnFecha,
      ),
      nuevosEnRango: AdvanceDashboardAdapter.toNumber(raw?.nuevosEnRango),
      modificadosEnRango: AdvanceDashboardAdapter.toNumber(
        raw?.modificadosEnRango,
      ),
      ultimaActualizacion: raw?.ultimaActualizacion
        ? String(raw.ultimaActualizacion)
        : null,
    };
  }

  private static mapDailyItem(
    item: RawDashboardDailyTableAdvanceItem,
  ): DashboardDailyTableAdvanceItem {
    const acometidas = AdvanceDashboardAdapter.toNumber(item.acometidas);
    const ciudadanos = AdvanceDashboardAdapter.toNumber(item.ciudadanos);
    const empresas = AdvanceDashboardAdapter.toNumber(item.empresas);
    const predios = AdvanceDashboardAdapter.toNumber(item.predios);

    return {
      fecha: AdvanceDashboardAdapter.toString(item.fecha),
      acometidas,
      ciudadanos,
      empresas,
      predios,
      medidoresActualizados: AdvanceDashboardAdapter.toNumber(
        item.medidoresActualizados,
      ),
      conFachada: AdvanceDashboardAdapter.toNumber(item.conFachada),
      total:
        item.total !== undefined && item.total !== null
          ? AdvanceDashboardAdapter.toNumber(item.total)
          : acometidas + ciudadanos + empresas + predios,
    };
  }

  private static toNumber(value: number | string | null | undefined): number {
    if (value === null || value === undefined || value === '') {
      return 0;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private static toString(value: string | null | undefined): string {
    return value ?? '';
  }
}
