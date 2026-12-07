import {
  InspectionServiceType,
  isWaterMainMaterial,
  WATER_MAIN_MATERIALS,
  WaterMainMaterial,
} from '../enums/inspection-report.enums';
import { InspectionReportDomainError } from '../errors/inspection-report.domain-error';
import { WaterInspectionDetailModel } from '../schemas/models/water-inspection-detail.model';
import {
  BuiltInspectionDetails,
  IInspectionDetailPolicy,
  InspectionDetailSubmissionInput,
  WaterInspectionDetailInput,
} from './inspection-detail-policy.interface';

export class WaterInspectionDetailPolicy implements IInspectionDetailPolicy {
  public readonly serviceType = InspectionServiceType.AGUA_POTABLE;

  public validateAndBuild(
    input: InspectionDetailSubmissionInput,
  ): BuiltInspectionDetails {
    if (input.sewerDetail) {
      throw new InspectionReportDomainError(
        'No se puede enviar sewerDetail cuando el tipo de servicio es AGUA_POTABLE',
      );
    }

    const source = this.mergeWaterSource(input.waterDetail, input.legacyWater);
    const hasAnyWaterField = this.hasAnyField(source);

    if (!input.isFeasible && !hasAnyWaterField) {
      return { waterDetail: null, sewerDetail: null };
    }

    const connectionDiameter = this.requireNonEmptyString(
      source.connectionDiameter,
      'connectionDiameter (diametro_conexion)',
      20,
    );
    const waterMainMaterial = this.validateOptionalMainMaterial(
      source.waterMainMaterial,
    );
    const estimatedPressurePsi = this.validateOptionalPressure(
      source.estimatedPressurePsi,
    );

    const waterDetail = new WaterInspectionDetailModel({
      connectionDiameter,
      waterMainMaterial,
      estimatedPressurePsi,
    });

    return { waterDetail, sewerDetail: null };
  }

  private mergeWaterSource(
    structured?: WaterInspectionDetailInput | null,
    legacy?: WaterInspectionDetailInput,
  ): WaterInspectionDetailInput {
    return {
      connectionDiameter:
        structured?.connectionDiameter ?? legacy?.connectionDiameter ?? null,
      waterMainMaterial:
        structured?.waterMainMaterial ?? legacy?.waterMainMaterial ?? null,
      estimatedPressurePsi:
        structured?.estimatedPressurePsi ??
        legacy?.estimatedPressurePsi ??
        null,
    };
  }

  private hasAnyField(source: WaterInspectionDetailInput): boolean {
    return (
      this.hasNonEmptyText(source.connectionDiameter) ||
      this.hasNonEmptyText(source.waterMainMaterial) ||
      (source.estimatedPressurePsi !== null &&
        source.estimatedPressurePsi !== undefined)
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
      throw new InspectionReportDomainError(
        `El campo ${fieldName} es obligatorio para informes de inspección de AGUA_POTABLE`,
      );
    }
    if (trimmed.length > maxLength) {
      throw new InspectionReportDomainError(
        `El campo ${fieldName} excede la longitud máxima de ${maxLength} caracteres`,
      );
    }
    return trimmed;
  }

  private validateOptionalMainMaterial(
    value: string | null | undefined,
  ): WaterMainMaterial | null {
    if (!value || !value.trim()) return null;
    const normalized = value.trim().toUpperCase();
    if (!isWaterMainMaterial(normalized)) {
      throw new InspectionReportDomainError(
        `waterMainMaterial (material_red_matriz) inválido '${value}'. Valores permitidos: ${WATER_MAIN_MATERIALS.join(', ')}`,
      );
    }
    return normalized;
  }

  private validateOptionalPressure(
    value: number | null | undefined,
  ): number | null {
    if (value === null || value === undefined) return null;
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) {
      throw new InspectionReportDomainError(
        'El campo estimatedPressurePsi (presion_estimada_psi) debe ser un número mayor o igual a 0',
      );
    }
    return numeric;
  }
}
