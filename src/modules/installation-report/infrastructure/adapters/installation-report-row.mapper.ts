import {
  BoxCoverMaterial,
  InstallationServiceType,
  IntervenedSurfaceType,
  isBoxCoverMaterial,
  isInstallationServiceType,
  isIntervenedSurfaceType,
  isJunctionType,
  isMeterLocation,
  isPipeMaterial,
  isSewerSystemType,
  JunctionType,
  MeterLocation,
  PipeMaterial,
  SewerSystemType,
} from '../../domain/enums/installation-report.enums';
import { InstallationReportModel } from '../../domain/schemas/models/InstallationReportModel';
import { SewerInstallationDetailModel } from '../../domain/schemas/models/sewer-installation-detail.model';
import { WaterInstallationDetailModel } from '../../domain/schemas/models/water-installation-detail.model';
import {
  SqlDateValue,
  SqlJoinedInstallationReportRow,
  SqlNumericValue,
  SqlParentInstallationReportRow,
  SqlSewerInstallationDetailRow,
  SqlWaterInstallationDetailRow,
} from '../interfaces/sql/sql-result';

export class InstallationReportRowMapper {
  public static toIsoString(value: SqlDateValue): string | null {
    if (value === null || value === undefined) return null;
    if (value instanceof Date) return value.toISOString();
    return String(value);
  }

  public static toNullableNumber(value: SqlNumericValue): number | null {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  public static toNumber(value: SqlNumericValue, fallback = 0): number {
    const parsed = InstallationReportRowMapper.toNullableNumber(value);
    return parsed ?? fallback;
  }

  public static resolveServiceType(
    raw: string | null | undefined,
  ): InstallationServiceType {
    if (raw && isInstallationServiceType(raw)) {
      return raw;
    }
    return InstallationServiceType.AGUA_POTABLE;
  }

  public static mapWaterDetailRow(
    row: SqlWaterInstallationDetailRow,
  ): WaterInstallationDetailModel {
    const meterLocation =
      row.ubicacion_medidor && isMeterLocation(row.ubicacion_medidor)
        ? row.ubicacion_medidor
        : MeterLocation.ACERA;

    return new WaterInstallationDetailModel({
      meterNumber: row.numero_medidor,
      meterBrand: row.marca_medidor,
      meterModel: row.modelo_medidor,
      initialReading: InstallationReportRowMapper.toNumber(
        row.lectura_inicial,
        0,
      ),
      securitySeal: row.sello_seguridad,
      connectionDiameter: row.diametro_conexion,
      networkPressurePsi: InstallationReportRowMapper.toNullableNumber(
        row.presion_red_psi,
      ),
      meterLocation,
      geomMeter: row.geom_medidor,
      createdAt: InstallationReportRowMapper.toIsoString(row.created_at),
      updatedAt: InstallationReportRowMapper.toIsoString(row.updated_at),
    });
  }

  public static mapSewerDetailRow(
    row: SqlSewerInstallationDetailRow,
  ): SewerInstallationDetailModel {
    const systemType = isSewerSystemType(row.tipo_sistema)
      ? row.tipo_sistema
      : SewerSystemType.SANITARIO;
    const pipeMaterial = isPipeMaterial(row.material_tuberia)
      ? row.material_tuberia
      : PipeMaterial.PVC;
    const junctionType =
      row.tipo_empalme && isJunctionType(row.tipo_empalme)
        ? row.tipo_empalme
        : JunctionType.SILLETA;
    const boxCoverMaterial: BoxCoverMaterial | null =
      row.material_tapa_caja && isBoxCoverMaterial(row.material_tapa_caja)
        ? row.material_tapa_caja
        : null;
    const intervenedSurfaceType = isIntervenedSurfaceType(
      row.tipo_calzada_intervenida,
    )
      ? row.tipo_calzada_intervenida
      : IntervenedSurfaceType.TIERRA;

    return new SewerInstallationDetailModel({
      systemType,
      pipeDiameter: row.diametro_tuberia,
      pipeMaterial,
      connectionLengthMeters: InstallationReportRowMapper.toNumber(
        row.longitud_acometida_m,
        0,
      ),
      junctionDepthMeters: InstallationReportRowMapper.toNullableNumber(
        row.profundidad_empalme_m,
      ),
      junctionType,
      hasInspectionBox: Boolean(row.tiene_caja_revision),
      inspectionBoxDimension: row.dimension_caja_revision,
      boxCoverMaterial,
      intervenedSurfaceType,
      requiresSurfaceRestoration: Boolean(row.requiere_reposicion),
      geomInspectionBox: row.geom_caja_revision,
      geomJunctionPoint: row.geom_punto_empalme,
      createdAt: InstallationReportRowMapper.toIsoString(row.created_at),
      updatedAt: InstallationReportRowMapper.toIsoString(row.updated_at),
    });
  }

  public static mapParentWithDetails(
    parent: SqlParentInstallationReportRow,
    waterDetail: WaterInstallationDetailModel | null,
    sewerDetail: SewerInstallationDetailModel | null,
  ): InstallationReportModel {
    const serviceType = InstallationReportRowMapper.resolveServiceType(
      parent.tipo_servicio,
    );

    return new InstallationReportModel({
      reportId: parent.id_informe,
      workOrderId: parent.id_orden_trabajo,
      solicitudId: parent.id_solicitud,
      serviceType,
      result: parent.resultado,
      installationDate: InstallationReportRowMapper.toIsoString(
        parent.fecha_instalacion,
      ),
      waterDetail,
      sewerDetail,
      finalConditions: parent.condiciones_finales,
      observations: parent.observaciones,
      clientSignatureUrl: parent.firma_cliente,
      approved: parent.aprobado,
      approverId: parent.id_aprobador,
      approvalDate: InstallationReportRowMapper.toIsoString(
        parent.fecha_aprobacion,
      ),
      createdAt: InstallationReportRowMapper.toIsoString(parent.created_at),
      updatedAt: InstallationReportRowMapper.toIsoString(parent.updated_at),
    });
  }

  public static mapJoinedRow(
    row: SqlJoinedInstallationReportRow,
  ): InstallationReportModel {
    const serviceType = InstallationReportRowMapper.resolveServiceType(
      row.tipo_servicio,
    );

    let waterDetail: WaterInstallationDetailModel | null = null;
    if (serviceType === InstallationServiceType.AGUA_POTABLE) {
      if (row.agua_id_informe) {
        waterDetail = InstallationReportRowMapper.mapWaterDetailRow({
          id_informe: row.agua_id_informe,
          tipo_servicio: InstallationServiceType.AGUA_POTABLE,
          numero_medidor: row.agua_numero_medidor ?? '',
          marca_medidor: row.agua_marca_medidor,
          modelo_medidor: row.agua_modelo_medidor,
          lectura_inicial: row.agua_lectura_inicial,
          sello_seguridad: row.agua_sello_seguridad ?? '',
          diametro_conexion: row.agua_diametro_conexion ?? '',
          presion_red_psi: row.agua_presion_red_psi,
          ubicacion_medidor: row.agua_ubicacion_medidor,
          geom_medidor: row.agua_geom_medidor,
          created_at: row.agua_created_at,
          updated_at: row.agua_updated_at,
        });
      } else if (
        row.legacy_numero_medidor !== null ||
        row.legacy_diametro_conexion !== null
      ) {
        waterDetail = new WaterInstallationDetailModel({
          meterNumber: row.legacy_numero_medidor ?? '',
          meterBrand: null,
          meterModel: null,
          initialReading: InstallationReportRowMapper.toNumber(
            row.legacy_lectura_inicial,
            0,
          ),
          securitySeal: row.legacy_sello_seguridad ?? '',
          connectionDiameter: row.legacy_diametro_conexion ?? '',
          networkPressurePsi: null,
          meterLocation: MeterLocation.ACERA,
          geomMeter: row.legacy_geom_medidor,
          createdAt: InstallationReportRowMapper.toIsoString(row.created_at),
          updatedAt: InstallationReportRowMapper.toIsoString(row.updated_at),
        });
      }
    }

    let sewerDetail: SewerInstallationDetailModel | null = null;
    if (
      serviceType === InstallationServiceType.ALCANTARILLADO &&
      row.alcant_id_informe
    ) {
      sewerDetail = InstallationReportRowMapper.mapSewerDetailRow({
        id_informe: row.alcant_id_informe,
        tipo_servicio: InstallationServiceType.ALCANTARILLADO,
        tipo_sistema: row.alcant_tipo_sistema ?? SewerSystemType.SANITARIO,
        diametro_tuberia: row.alcant_diametro_tuberia ?? '',
        material_tuberia: row.alcant_material_tuberia ?? PipeMaterial.PVC,
        longitud_acometida_m: row.alcant_longitud_acometida_m,
        profundidad_empalme_m: row.alcant_profundidad_empalme_m,
        tipo_empalme: row.alcant_tipo_empalme,
        tiene_caja_revision: row.alcant_tiene_caja_revision ?? true,
        dimension_caja_revision: row.alcant_dimension_caja_revision,
        material_tapa_caja: row.alcant_material_tapa_caja,
        tipo_calzada_intervenida:
          row.alcant_tipo_calzada_intervenida ?? IntervenedSurfaceType.TIERRA,
        requiere_reposicion: row.alcant_requiere_reposicion ?? false,
        geom_caja_revision: row.alcant_geom_caja_revision,
        geom_punto_empalme: row.alcant_geom_punto_empalme,
        created_at: row.alcant_created_at,
        updated_at: row.alcant_updated_at,
      });
    }

    return InstallationReportRowMapper.mapParentWithDetails(
      row,
      waterDetail,
      sewerDetail,
    );
  }
}
