import { InspectionServiceType } from '../enums/inspection-report.enums';
import { InspectionReportDomainError } from '../errors/inspection-report.domain-error';
import { IInspectionDetailPolicy } from './inspection-detail-policy.interface';

export const INSPECTION_DETAIL_POLICY_REGISTRY =
  'INSPECTION_DETAIL_POLICY_REGISTRY';

export interface IInspectionDetailPolicyRegistry {
  getPolicy(serviceType: InspectionServiceType): IInspectionDetailPolicy;
}

export class InspectionDetailPolicyRegistry implements IInspectionDetailPolicyRegistry {
  private readonly policies: ReadonlyMap<
    InspectionServiceType,
    IInspectionDetailPolicy
  >;

  constructor(policies: readonly IInspectionDetailPolicy[]) {
    this.policies = new Map(
      policies.map((policy) => [policy.serviceType, policy]),
    );
  }

  public getPolicy(
    serviceType: InspectionServiceType,
  ): IInspectionDetailPolicy {
    const policy = this.policies.get(serviceType);
    if (!policy) {
      throw new InspectionReportDomainError(
        `No existe política de inspección registrada para el tipo de servicio '${serviceType}'`,
      );
    }
    return policy;
  }
}
