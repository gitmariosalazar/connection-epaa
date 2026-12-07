import {
  BOX_COVER_MATERIALS,
  BoxCoverMaterial,
  InstallationServiceType,
  INTERVENED_SURFACE_TYPES,
  IntervenedSurfaceType,
  isBoxCoverMaterial,
  isIntervenedSurfaceType,
  isJunctionType,
  isPipeMaterial,
  isSewerSystemType,
  JUNCTION_TYPES,
  JunctionType,
  PIPE_MATERIALS,
  PipeMaterial,
  SEWER_SYSTEM_TYPES,
  SewerSystemType,
} from '../enums/installation-report.enums';
import { InstallationReportDomainError } from '../errors/installation-report.domain-error';
import { SewerInstallationDetailModel } from '../schemas/models/sewer-installation-detail.model';
import {
  BuiltInstallationDetails,
  IInstallationDetailPolicy,
  InstallationDetailSubmissionInput,
  SewerDetailInput,
} from './installation-detail-policy.interface';

const WKT_POINT_REGEX =
  /^POINT\s*\(\s*-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s*\)$/i;

export class SewerInstallationDetailPolicy implements IInstallationDetailPolicy {
  public readonly serviceType = InstallationServiceType.ALCANTARILLADO;

  public validateAndBuild(
    input: InstallationDetailSubmissionInput,
  ): BuiltInstallationDetails {
    if (input.waterDetail) {
      throw new InstallationReportDomainError(
        'No se puede enviar waterDetail cuando el tipo de servicio es ALCANTARILLADO',
      );
    }

    const source = input.sewerDetail;
    const hasAnySewerField = source ? this.hasAnyField(source) : false;

    if (!input.isSuccessful && !hasAnySewerField) {
      return { waterDetail: null, sewerDetail: null };
    }

    if (!source) {
      throw new InstallationReportDomainError(
        'El objeto sewerDetail es obligatorio para informes exitosos de ALCANTARILLADO',
      );
    }

    const systemType = this.validateSystemType(source.systemType);
    const pipeDiameter = this.requireNonEmptyString(
      source.pipeDiameter,
      'pipeDiameter (diametro_tuberia)',
      20,
    );
    const pipeMaterial = this.validatePipeMaterial(source.pipeMaterial);
    const connectionLengthMeters = this.requirePositiveNumber(
      source.connectionLengthMeters,
      'connectionLengthMeters (longitud_acometida_m)',
    );
    const junctionDepthMeters = this.validateOptionalPositiveNumber(
      source.junctionDepthMeters,
      'junctionDepthMeters (profundidad_empalme_m)',
    );
    const junctionType = this.validateJunctionType(source.junctionType);
    const hasInspectionBox =
      source.hasInspectionBox === null || source.hasInspectionBox === undefined
        ? true
        : Boolean(source.hasInspectionBox);
    const inspectionBoxDimension = this.optionalTrimmedString(
      source.inspectionBoxDimension,
      'inspectionBoxDimension (dimension_caja_revision)',
      30,
    );
    const boxCoverMaterial = this.validateOptionalBoxCoverMaterial(
      source.boxCoverMaterial,
    );
    const intervenedSurfaceType = this.validateIntervenedSurfaceType(
      source.intervenedSurfaceType,
    );
    const requiresSurfaceRestoration =
      source.requiresSurfaceRestoration === null ||
      source.requiresSurfaceRestoration === undefined
        ? false
        : Boolean(source.requiresSurfaceRestoration);
    const geomInspectionBox = this.validateOptionalWktPoint(
      source.geomInspectionBox,
      'geomInspectionBox (geom_caja_revision)',
    );
    const geomJunctionPoint = this.validateOptionalWktPoint(
      source.geomJunctionPoint,
      'geomJunctionPoint (geom_punto_empalme)',
    );

    const sewerDetail = new SewerInstallationDetailModel({
      systemType,
      pipeDiameter,
      pipeMaterial,
      connectionLengthMeters,
      junctionDepthMeters,
      junctionType,
      hasInspectionBox,
      inspectionBoxDimension,
      boxCoverMaterial,
      intervenedSurfaceType,
      requiresSurfaceRestoration,
      geomInspectionBox,
      geomJunctionPoint,
    });

    return { waterDetail: null, sewerDetail };
  }

  private hasAnyField(source: SewerDetailInput): boolean {
    return (
      this.hasNonEmptyText(source.systemType) ||
      this.hasNonEmptyText(source.pipeDiameter) ||
      this.hasNonEmptyText(source.pipeMaterial) ||
      (source.connectionLengthMeters !== null &&
        source.connectionLengthMeters !== undefined) ||
      (source.junctionDepthMeters !== null &&
        source.junctionDepthMeters !== undefined) ||
      this.hasNonEmptyText(source.junctionType) ||
      (source.hasInspectionBox !== null &&
        source.hasInspectionBox !== undefined) ||
      this.hasNonEmptyText(source.inspectionBoxDimension) ||
      this.hasNonEmptyText(source.boxCoverMaterial) ||
      this.hasNonEmptyText(source.intervenedSurfaceType) ||
      (source.requiresSurfaceRestoration !== null &&
        source.requiresSurfaceRestoration !== undefined) ||
      this.hasNonEmptyText(source.geomInspectionBox) ||
      this.hasNonEmptyText(source.geomJunctionPoint)
    );
  }

  private hasNonEmptyText(value: string | null | undefined): boolean {
    return typeof value === 'string' && value.trim().length > 0;
  }

  private requireNonEmptyString(
    value: string | null | undefined,
    fieldName: string,
    maxLength: number,
  ): string {
    const trimmed = typeof value === 'string' ? value.trim() : '';
    if (!trimmed) {
      throw new InstallationReportDomainError(
        `El campo ${fieldName} es obligatorio para informes de ALCANTARILLADO`,
      );
    }
    if (trimmed.length > maxLength) {
      throw new InstallationReportDomainError(
        `El campo ${fieldName} excede la longitud máxima de ${maxLength} caracteres`,
      );
    }
    return trimmed;
  }

  private optionalTrimmedString(
    value: string | null | undefined,
    fieldName: string,
    maxLength: number,
  ): string | null {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (trimmed.length > maxLength) {
      throw new InstallationReportDomainError(
        `El campo ${fieldName} excede la longitud máxima de ${maxLength} caracteres`,
      );
    }
    return trimmed;
  }

  private requirePositiveNumber(
    value: number | null | undefined,
    fieldName: string,
  ): number {
    if (value === null || value === undefined) {
      throw new InstallationReportDomainError(
        `El campo ${fieldName} es obligatorio y debe ser mayor a 0`,
      );
    }
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      throw new InstallationReportDomainError(
        `El campo ${fieldName} debe ser un número mayor a 0`,
      );
    }
    return numeric;
  }

  private validateOptionalPositiveNumber(
    value: number | null | undefined,
    fieldName: string,
  ): number | null {
    if (value === null || value === undefined) return null;
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      throw new InstallationReportDomainError(
        `El campo ${fieldName} debe ser un número mayor a 0`,
      );
    }
    return numeric;
  }

  private validateSystemType(
    value: string | null | undefined,
  ): SewerSystemType {
    const normalized =
      typeof value === 'string' ? value.trim().toUpperCase() : '';
    if (!normalized || !isSewerSystemType(normalized)) {
      throw new InstallationReportDomainError(
        `systemType (tipo_sistema) inválido '${value ?? ''}'. Valores permitidos: ${SEWER_SYSTEM_TYPES.join(', ')}`,
      );
    }
    return normalized;
  }

  private validatePipeMaterial(value: string | null | undefined): PipeMaterial {
    const normalized =
      typeof value === 'string' ? value.trim().toUpperCase() : '';
    if (!normalized || !isPipeMaterial(normalized)) {
      throw new InstallationReportDomainError(
        `pipeMaterial (material_tuberia) inválido '${value ?? ''}'. Valores permitidos: ${PIPE_MATERIALS.join(', ')}`,
      );
    }
    return normalized;
  }

  private validateJunctionType(value: string | null | undefined): JunctionType {
    if (!value || !value.trim()) {
      return JunctionType.SILLETA;
    }
    const normalized = value.trim().toUpperCase();
    if (!isJunctionType(normalized)) {
      throw new InstallationReportDomainError(
        `junctionType (tipo_empalme) inválido '${value}'. Valores permitidos: ${JUNCTION_TYPES.join(', ')}`,
      );
    }
    return normalized;
  }

  private validateOptionalBoxCoverMaterial(
    value: string | null | undefined,
  ): BoxCoverMaterial | null {
    if (!value || !value.trim()) return null;
    const normalized = value.trim().toUpperCase();
    if (!isBoxCoverMaterial(normalized)) {
      throw new InstallationReportDomainError(
        `boxCoverMaterial (material_tapa_caja) inválido '${value}'. Valores permitidos: ${BOX_COVER_MATERIALS.join(', ')}`,
      );
    }
    return normalized;
  }

  private validateIntervenedSurfaceType(
    value: string | null | undefined,
  ): IntervenedSurfaceType {
    if (!value || !value.trim()) {
      return IntervenedSurfaceType.TIERRA;
    }
    const normalized = value.trim().toUpperCase();
    if (!isIntervenedSurfaceType(normalized)) {
      throw new InstallationReportDomainError(
        `intervenedSurfaceType (tipo_calzada_intervenida) inválido '${value}'. Valores permitidos: ${INTERVENED_SURFACE_TYPES.join(', ')}`,
      );
    }
    return normalized;
  }

  private validateOptionalWktPoint(
    value: string | null | undefined,
    fieldName: string,
  ): string | null {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (!WKT_POINT_REGEX.test(trimmed)) {
      throw new InstallationReportDomainError(
        `El campo ${fieldName} debe tener formato WKT válido, por ejemplo: POINT(-78.1173 0.3517)`,
      );
    }
    return trimmed;
  }
}
