import { ContractDomainError } from '../errors/contract.domain-error';

/**
 * DOMAIN POLICY (SRP) — ContractNumberPolicy
 *
 * Pure formatting policy for institutional EPAA-AA contract numbers.
 * Format: `CTR-EPAA-YYYY-NNNNNN` (e.g. `CTR-EPAA-2026-000001`).
 */
export class ContractNumberPolicy {
  private static readonly PREFIX = 'CTR-EPAA';
  private static readonly SEQUENCE_PAD_LENGTH = 6;

  static format(sequenceNumber: number, referenceDate: Date = new Date()): string {
    if (!Number.isInteger(sequenceNumber) || sequenceNumber <= 0) {
      throw new ContractDomainError(
        `El número secuencial de contrato debe ser un entero positivo (recibido: ${sequenceNumber}).`,
      );
    }

    const year = referenceDate.getFullYear();
    const padded = String(sequenceNumber).padStart(
      ContractNumberPolicy.SEQUENCE_PAD_LENGTH,
      '0',
    );
    return `${ContractNumberPolicy.PREFIX}-${year}-${padded}`;
  }
}
