import {
  InstallationServiceType,
  isMeterLocation,
  METER_LOCATIONS,
  MeterLocation,
} from '../enums/installation-report.enums';
import { InstallationReportDomainError } from '../errors/installation-report.domain-error';
import { WaterInstallationDetailModel } from '../schemas/models/water-installation-detail.model';
import {
  BuiltInstallationDetails,
  IInstallationDetailPolicy,
  InstallationDetailSubmissionInput,
  WaterDetailInput,
} from './installation-detail-policy.interface';

const WKT_POINT_REGEX =
  /^POINT\s*\(\s*-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s*\)$/i;

export class WaterInstallationDetailPolicy implements IInstallationDetailPolicy {
  public readonly serviceType = InstallationServiceType.AGUA_POTABLE;

  public validateAndBuild(
    input: InstallationDetailSubmissionInput,
  ): BuiltInstallationDetails {
    if (input.sewerDetail) {
      throw new InstallationReportDomainError(
        'No se puede enviar sewerDetail cuando el tipo de servicio es AGUA_POTABLE',
      );
    }

    const source = this.mergeWaterSource(input.waterDetail, input.legacyWater);
    const hasAnyWaterField = this.hasAnyField(source);

    if (!input.isSuccessful && !hasAnyWaterField) {
      return { waterDetail: null, sewerDetail: null };
    }

    const meterNumber = this.requireNonEmptyString(
      source.meterNumber,
      'meterNumber (numero_medidor)',
      50,
    );
    const securitySeal = this.requireNonEmptyString(
      source.securitySeal,
      'securitySeal (sello_seguridad)',
      50,
    );
    const connectionDiameter = this.requireNonEmptyString(
      source.connectionDiameter,
      'connectionDiameter (diametro_conexion)',
      20,
    );

    const initialReading = this.validateInitialReading(source.initialReading);
    const meterBrand = this.optionalTrimmedString(
      source.meterBrand,
      'meterBrand (marca_medidor)',
      60,
    );
    const meterModel = this.optionalTrimmedString(
      source.meterModel,
      'meterModel (modelo_medidor)',
      60,
    );
    const networkPressurePsi = this.validateOptionalPressure(
      source.networkPressurePsi,
    );
    const meterLocation = this.validateMeterLocation(source.meterLocation);
    const geomMeter = this.validateOptionalWktPoint(
      source.geomMeter,
      'geomMeter (geom_medidor)',
    );

    const waterDetail = new WaterInstallationDetailModel({
      meterNumber,
      meterBrand,
      meterModel,
      initialReading,
      securitySeal,
      connectionDiameter,
      networkPressurePsi,
      meterLocation,
      geomMeter,
    });

    return { waterDetail, sewerDetail: null };
  }

  private mergeWaterSource(
    structured?: WaterDetailInput | null,
    legacy?: WaterDetailInput,
  ): WaterDetailInput {
    return {
      meterNumber: structured?.meterNumber ?? legacy?.meterNumber ?? null,
      meterBrand: structured?.meterBrand ?? legacy?.meterBrand ?? null,
      meterModel: structured?.meterModel ?? legacy?.meterModel ?? null,
      initialReading:
        structured?.initialReading ?? legacy?.initialReading ?? null,
      securitySeal: structured?.securitySeal ?? legacy?.securitySeal ?? null,
      connectionDiameter:
        structured?.connectionDiameter ?? legacy?.connectionDiameter ?? null,
      networkPressurePsi:
        structured?.networkPressurePsi ?? legacy?.networkPressurePsi ?? null,
      meterLocation: structured?.meterLocation ?? legacy?.meterLocation ?? null,
      geomMeter: structured?.geomMeter ?? legacy?.geomMeter ?? null,
    };
  }

  private hasAnyField(source: WaterDetailInput): boolean {
    return (
      this.hasNonEmptyText(source.meterNumber) ||
      this.hasNonEmptyText(source.meterBrand) ||
      this.hasNonEmptyText(source.meterModel) ||
      (source.initialReading !== null && source.initialReading !== undefined) ||
      this.hasNonEmptyText(source.securitySeal) ||
      this.hasNonEmptyText(source.connectionDiameter) ||
      (source.networkPressurePsi !== null &&
        source.networkPressurePsi !== undefined) ||
      this.hasNonEmptyText(source.meterLocation) ||
      this.hasNonEmptyText(source.geomMeter)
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
        `El campo ${fieldName} es obligatorio para informes de AGUA_POTABLE`,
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

  private validateInitialReading(value: number | null | undefined): number {
    if (value === null || value === undefined) return 0;
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) {
      throw new InstallationReportDomainError(
        'El campo initialReading (lectura_inicial) debe ser un número mayor o igual a 0',
      );
    }
    return numeric;
  }

  private validateOptionalPressure(
    value: number | null | undefined,
  ): number | null {
    if (value === null || value === undefined) return null;
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) {
      throw new InstallationReportDomainError(
        'El campo networkPressurePsi (presion_red_psi) debe ser un número mayor o igual a 0',
      );
    }
    return numeric;
  }

  private validateMeterLocation(
    value: string | null | undefined,
  ): MeterLocation {
    if (!value || !value.trim()) {
      return MeterLocation.ACERA;
    }
    const normalized = value.trim().toUpperCase();
    if (!isMeterLocation(normalized)) {
      throw new InstallationReportDomainError(
        `ubicacion_medidor inválida '${value}'. Valores permitidos: ${METER_LOCATIONS.join(', ')}`,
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
