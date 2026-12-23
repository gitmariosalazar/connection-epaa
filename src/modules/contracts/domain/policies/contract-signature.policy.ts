import { ContractSignatureStatus } from '../enums/contract.enums';
import { ContractDomainError } from '../errors/contract.domain-error';

export interface SignatureTransitionResolution {
  readonly finalStatus: ContractSignatureStatus;
  readonly stampClientSignedAt: boolean;
  readonly stampEpaaSignedAt: boolean;
  readonly shouldTransitionSolicitudToSigned: boolean;
}

export interface SignedDocumentUrlsInput {
  readonly waterSignedContractUrl?: string | null;
  readonly sewerSignedContractUrl?: string | null;
  readonly signedContractUrl?: string | null;
}

/**
 * DOMAIN POLICY (SRP + OCP) — ContractSignaturePolicy
 *
 * Pure domain rules governing client + EPAA signature state transitions,
 * signature timestamps, and primary signed document resolution.
 */
export class ContractSignaturePolicy {
  static resolveTransition(
    currentStatus: ContractSignatureStatus,
    incomingStatus: ContractSignatureStatus,
  ): SignatureTransitionResolution {
    if (incomingStatus === ContractSignatureStatus.PENDIENTE) {
      throw new ContractDomainError(
        'No se puede registrar una firma con estado PENDIENTE.',
      );
    }

    let finalStatus: ContractSignatureStatus = incomingStatus;

    // Automatic promotion when both parties have signed in separate steps
    if (
      (currentStatus === ContractSignatureStatus.FIRMADO_USUARIO &&
        incomingStatus === ContractSignatureStatus.FIRMADO_EPAA) ||
      (currentStatus === ContractSignatureStatus.FIRMADO_EPAA &&
        incomingStatus === ContractSignatureStatus.FIRMADO_USUARIO) ||
      currentStatus === ContractSignatureStatus.COMPLETO
    ) {
      finalStatus = ContractSignatureStatus.COMPLETO;
    }

    const stampClientSignedAt =
      incomingStatus === ContractSignatureStatus.FIRMADO_USUARIO ||
      incomingStatus === ContractSignatureStatus.COMPLETO;

    const stampEpaaSignedAt =
      incomingStatus === ContractSignatureStatus.FIRMADO_EPAA ||
      incomingStatus === ContractSignatureStatus.COMPLETO;

    return {
      finalStatus,
      stampClientSignedAt,
      stampEpaaSignedAt,
      shouldTransitionSolicitudToSigned:
        finalStatus === ContractSignatureStatus.COMPLETO,
    };
  }

  static resolvePrimarySignedUrl(input: SignedDocumentUrlsInput): string | null {
    const candidates = [
      input.signedContractUrl,
      input.waterSignedContractUrl,
      input.sewerSignedContractUrl,
    ];
    for (const candidate of candidates) {
      if (candidate?.trim()) {
        return candidate.trim();
      }
    }
    return null;
  }
}
