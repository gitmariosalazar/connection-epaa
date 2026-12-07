import {
  InspectionServiceType,
  isSewerCollectorMaterial,
  isSewerSystemType,
  SEWER_COLLECTOR_MATERIALS,
  SEWER_SYSTEM_TYPES,
  SewerCollectorMaterial,
  SewerSystemType,
} from '../enums/inspection-report.enums';
import { InspectionReportDomainError } from '../errors/inspection-report.domain-error';
import { SewerInspectionDetailModel } from '../schemas/models/sewer-inspection-detail.model';
import {
  BuiltInspectionDetails,
  IInspectionDetailPolicy,
  InspectionDetailSubmissionInput,
  SewerInspectionDetailInput,
} from './inspection-detail-policy.interface';

export class SewerInspectionDetailPolicy implements IInspectionDetailPolicy {
  public readonly serviceType = InspectionServiceType.ALCANTARILLADO;

  public validateAndBuild(
    input: InspectionDetailSubmissionInput,
  ): BuiltInspectionDetails {
    if (input.waterDetail) {
      throw new InspectionReportDomainError(
        'No se puede enviar waterDetail cuando el tipo de servicio es ALCANTARILLADO',
      );
    }

    const source = input.sewerDetail;
    const hasAnySewerField = source ? this.hasAnyField(source) : false;

    if (!input.isFeasible && !hasAnySewerField) {
      return { waterDetail: null, sewerDetail: null };
    }

    if (!source) {
      throw new InspectionReportDomainError(
        'El objeto sewerDetail es obligatorio para informes factibles de ALCANTARILLADO',
      );
    }

    const systemType = this.validateSystemType(source.systemType);
    const pipeDiameter = this.requireNonEmptyString(
      source.pipeDiameter,
      'pipeDiameter (diametro_tuberia)',
      20,
    );
    const collectorDepthMeters = this.requirePositiveNumber(
      source.collectorDepthMeters,
      'collectorDepthMeters (profundidad_colector_m)',
    );
    const gravityDischarge =
      source.gravityDischarge === null || source.gravityDischarge === undefined
        ? true
        : Boolean(source.gravityDischarge);
    const requiresInspectionBox =
      source.requiresInspectionBox === null ||
      source.requiresInspectionBox === undefined
        ? true
        : Boolean(source.requiresInspectionBox);
    const collectorMainMaterial = this.validateOptionalCollectorMaterial(
      source.collectorMainMaterial,
    );

    const sewerDetail = new SewerInspectionDetailModel({
      systemType,
      pipeDiameter,
      collectorDepthMeters,
      gravityDischarge,
      requiresInspectionBox,
      collectorMainMaterial,
    });

    return { waterDetail: null, sewerDetail };
  }

  private hasAnyField(source: SewerInspectionDetailInput): boolean {
    return (
      this.hasNonEmptyText(source.systemType) ||
      this.hasNonEmptyText(source.pipeDiameter) ||
      (source.collectorDepthMeters !== null &&
        source.collectorDepthMeters !== undefined) ||
      (source.gravityDischarge !== null &&
        source.gravityDischarge !== undefined) ||
      (source.requiresInspectionBox !== null &&
        source.requiresInspectionBox !== undefined) ||
      this.hasNonEmptyText(source.collectorMainMaterial)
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
        `El campo ${fieldName} es obligatorio para informes de inspección de ALCANTARILLADO`,
      );
    }
    if (trimmed.length > maxLength) {
      throw new InspectionReportDomainError(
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
      throw new InspectionReportDomainError(
        `El campo ${fieldName} es obligatorio y debe ser mayor a 0`,
      );
    }
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      throw new InspectionReportDomainError(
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
      throw new InspectionReportDomainError(
        `systemType (tipo_sistema) inválido '${value ?? ''}'. Valores permitidos: ${SEWER_SYSTEM_TYPES.join(', ')}`,
      );
    }
    return normalized;
  }

  private validateOptionalCollectorMaterial(
    value: string | null | undefined,
  ): SewerCollectorMaterial | null {
    if (!value || !value.trim()) return null;
    const normalized = value.trim().toUpperCase();
    if (!isSewerCollectorMaterial(normalized)) {
      throw new InspectionReportDomainError(
        `collectorMainMaterial (material_colector_matriz) inválido '${value}'. Valores permitidos: ${SEWER_COLLECTOR_MATERIALS.join(', ')}`,
      );
    }
    return normalized;
  }
}
