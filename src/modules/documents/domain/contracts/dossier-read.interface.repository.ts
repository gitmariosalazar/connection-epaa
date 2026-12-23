import type { SolicitudDossierRawSnapshot } from '../models/categorized-dossier.model';

/**
 * ISP Read-Only Port — ISolicitudDossierReadRepository
 *
 * Segregated from the CRUD `InterfaceConnectionDocumentRepository` so
 * read-only dossier aggregation evolves independently (CQRS / ISP / DIP).
 */
export const SOLICITUD_DOSSIER_READ_REPOSITORY =
  'ISolicitudDossierReadRepository';

export interface ISolicitudDossierReadRepository {
  getSolicitudDossierSnapshot(
    solicitudIdOrNumber: string,
  ): Promise<SolicitudDossierRawSnapshot | null>;
}
