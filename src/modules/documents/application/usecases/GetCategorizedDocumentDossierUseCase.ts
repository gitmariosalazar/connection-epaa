import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import {
  SOLICITUD_DOSSIER_READ_REPOSITORY,
  type ISolicitudDossierReadRepository,
} from '../../domain/contracts/dossier-read.interface.repository';
import type { CategorizedDocumentDossier } from '../../domain/models/categorized-dossier.model';
import { CategorizedDocumentDossierAssembler } from '../../domain/policies/dossier-category.assembler';

/**
 * Application Use Case (SRP + DIP) — GetCategorizedDocumentDossierUseCase
 *
 * Retrieves the complete, categorized document dossier for a solicitud
 * (accepting either UUID or official `SOL-EPAA-...` number), normalizing
 * statuses and computing completion metrics through pure domain policies.
 */
@Injectable()
export class GetCategorizedDocumentDossierUseCase {
  constructor(
    @Inject(SOLICITUD_DOSSIER_READ_REPOSITORY)
    private readonly dossierReadRepository: ISolicitudDossierReadRepository,
  ) {}

  async execute(
    solicitudIdOrNumber: string,
  ): Promise<CategorizedDocumentDossier> {
    const normalizedKey = solicitudIdOrNumber?.trim();
    if (!normalizedKey) {
      throw new RpcException({
        statusCode: statusCode.BAD_REQUEST,
        message: 'El identificador o número de solicitud es requerido.',
      });
    }

    const snapshot =
      await this.dossierReadRepository.getSolicitudDossierSnapshot(
        normalizedKey,
      );

    if (!snapshot) {
      throw new RpcException({
        statusCode: statusCode.NOT_FOUND,
        message: `No se encontró la solicitud "${normalizedKey}".`,
      });
    }

    return CategorizedDocumentDossierAssembler.assemble(snapshot);
  }
}
