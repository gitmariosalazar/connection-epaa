import { InstallationServiceType } from '../enums/installation-report.enums';
import { InstallationReportDomainError } from '../errors/installation-report.domain-error';
import { IInstallationDetailPolicy } from './installation-detail-policy.interface';

export const INSTALLATION_DETAIL_POLICY_REGISTRY =
  'INSTALLATION_DETAIL_POLICY_REGISTRY';

export interface IInstallationDetailPolicyRegistry {
  getPolicy(serviceType: InstallationServiceType): IInstallationDetailPolicy;
}

export class InstallationDetailPolicyRegistry implements IInstallationDetailPolicyRegistry {
  private readonly policies: ReadonlyMap<
    InstallationServiceType,
    IInstallationDetailPolicy
  >;

  constructor(policies: readonly IInstallationDetailPolicy[]) {
    this.policies = new Map(
      policies.map((policy) => [policy.serviceType, policy]),
    );
  }

  public getPolicy(
    serviceType: InstallationServiceType,
  ): IInstallationDetailPolicy {
    const policy = this.policies.get(serviceType);
    if (!policy) {
      throw new InstallationReportDomainError(
        `No existe política de validación registrada para el tipo de servicio '${serviceType}'`,
      );
    }
    return policy;
  }
}
