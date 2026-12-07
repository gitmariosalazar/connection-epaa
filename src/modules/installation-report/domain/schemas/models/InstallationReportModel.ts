import { InstallationServiceType } from '../../enums/installation-report.enums';
import { InstallationReportDomainError } from '../../errors/installation-report.domain-error';
import { SewerInstallationDetailModel } from './sewer-installation-detail.model';
import { WaterInstallationDetailModel } from './water-installation-detail.model';

export type InstallationReportDetailModel =
  | WaterInstallationDetailModel
  | SewerInstallationDetailModel;

export interface InstallationReportProps {
  readonly reportId: string | null;
  readonly workOrderId: string;
  readonly solicitudId: string | null;
  readonly serviceType: InstallationServiceType;
  readonly result: string;
  readonly installationDate: string | null;
  readonly waterDetail: WaterInstallationDetailModel | null;
  readonly sewerDetail: SewerInstallationDetailModel | null;
  readonly finalConditions: string | null;
  readonly observations: string | null;
  readonly clientSignatureUrl: string | null;
  readonly approved: boolean | null;
  readonly approverId: string | null;
  readonly approvalDate: string | null;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
}

export class InstallationReportModel {
  public readonly reportId: string | null;
  public readonly workOrderId: string;
  public readonly solicitudId: string | null;
  public readonly serviceType: InstallationServiceType;
  public readonly result: string;
  public readonly installationDate: string | null;
  public readonly waterDetail: WaterInstallationDetailModel | null;
  public readonly sewerDetail: SewerInstallationDetailModel | null;
  public readonly finalConditions: string | null;
  public readonly observations: string | null;
  public readonly clientSignatureUrl: string | null;
  public readonly approved: boolean | null;
  public readonly approverId: string | null;
  public readonly approvalDate: string | null;
  public readonly createdAt: string | null;
  public readonly updatedAt: string | null;

  constructor(props: InstallationReportProps) {
    if (
      props.serviceType === InstallationServiceType.AGUA_POTABLE &&
      props.sewerDetail !== null
    ) {
      throw new InstallationReportDomainError(
        'Un informe de AGUA_POTABLE no puede contener detalle de ALCANTARILLADO',
      );
    }
    if (
      props.serviceType === InstallationServiceType.ALCANTARILLADO &&
      props.waterDetail !== null
    ) {
      throw new InstallationReportDomainError(
        'Un informe de ALCANTARILLADO no puede contener detalle de AGUA_POTABLE',
      );
    }

    this.reportId = props.reportId;
    this.workOrderId = props.workOrderId;
    this.solicitudId = props.solicitudId;
    this.serviceType = props.serviceType;
    this.result = props.result;
    this.installationDate = props.installationDate;
    this.waterDetail = props.waterDetail;
    this.sewerDetail = props.sewerDetail;
    this.finalConditions = props.finalConditions;
    this.observations = props.observations;
    this.clientSignatureUrl = props.clientSignatureUrl;
    this.approved = props.approved;
    this.approverId = props.approverId;
    this.approvalDate = props.approvalDate;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  get detail(): InstallationReportDetailModel | null {
    return this.serviceType === InstallationServiceType.AGUA_POTABLE
      ? this.waterDetail
      : this.sewerDetail;
  }

  get meterNumber(): string | null {
    return this.waterDetail?.meterNumber ?? null;
  }

  get initialReading(): number | null {
    return this.waterDetail?.initialReading ?? null;
  }

  get securitySeal(): string | null {
    return this.waterDetail?.securitySeal ?? null;
  }

  get connectionDiameter(): string | null {
    return this.waterDetail?.connectionDiameter ?? null;
  }

  get geomMeter(): string | null {
    return this.waterDetail?.geomMeter ?? null;
  }
}
