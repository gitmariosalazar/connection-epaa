/**
 * Pure Domain Service (SRP + OCP):
 * Resolves the `descripcion_adicional` column (`varchar(255)`) for `acometidas.documento_adjunto`.
 *
 * Rules:
 *  1. If `providedDescription` is supplied:
 *     - If it is already a full document description (contains the catalog name,
 *       contains the primary keyword of the catalog type, or shares >= 2 significant
 *       keywords with the catalog name — e.g. "Cédula o pasaporte del cónyuge (copia)"
 *       or "Certificado de no adeudar a la EPAA-AA cónyuge"), keep it directly without
 *       prefixing the catalog name.
 *     - Otherwise, treat it as a short qualifier (e.g. "Cónyuge", "Titular", "Copropietario")
 *       and compose `"${catalogDocumentTypeName} - ${providedDescription}"`.
 *  2. If no `providedDescription` is supplied:
 *     - Uses the official document type name from `acometidas.catalogo_tipo_documento`.
 *     - Falls back to `originalFileName` only if the catalog lookup has no match.
 *  3. Always trims and caps length at 255 characters to match PostgreSQL `varchar(255)`.
 */
export class DocumentAdditionalDescriptionResolver {
  private static readonly MAX_LENGTH = 255;

  private static readonly STOPWORDS: ReadonlySet<string> = new Set([
    'para',
    'como',
    'este',
    'esta',
    'estos',
    'estas',
    'copia',
    'vigente',
    'opcional',
    'legible',
    'debidamente',
    'simple',
  ]);

  public static resolve(
    catalogDocumentTypeName: string | null | undefined,
    providedDescription?: string | null,
    originalFileName?: string | null,
  ): string | null {
    const cleanTypeName = this.normalize(catalogDocumentTypeName);
    const cleanProvided = this.normalize(providedDescription);
    const cleanOriginal = this.normalize(originalFileName);

    if (cleanProvided) {
      if (!cleanTypeName) {
        return this.truncate(cleanProvided);
      }

      if (this.isAlreadyFullDocumentDescription(cleanTypeName, cleanProvided)) {
        return this.truncate(cleanProvided);
      }

      return this.truncate(`${cleanTypeName} - ${cleanProvided}`);
    }

    if (cleanTypeName) {
      return this.truncate(cleanTypeName);
    }

    if (cleanOriginal) {
      return this.truncate(cleanOriginal);
    }

    return null;
  }

  private static isAlreadyFullDocumentDescription(
    catalogTypeName: string,
    providedDescription: string,
  ): boolean {
    const normalizedCatalog = this.stripDiacritics(catalogTypeName).toLowerCase();
    const normalizedProvided = this.stripDiacritics(providedDescription).toLowerCase();

    if (normalizedProvided.includes(normalizedCatalog)) {
      return true;
    }

    const catalogTokens = this.extractSignificantTokens(normalizedCatalog);
    if (catalogTokens.length === 0) {
      return false;
    }

    const providedTokens = new Set(
      this.extractSignificantTokens(normalizedProvided),
    );
    if (providedTokens.size === 0) {
      return false;
    }

    // Contains the primary noun/keyword of the catalog document type
    // (e.g. "cedula", "papeleta", "escritura", "certificado").
    if (providedTokens.has(catalogTokens[0])) {
      return true;
    }

    // Or shares at least 2 significant keywords
    // (e.g. "Pago de impuesto predial" vs "Comprobante de pago del Impuesto Predial").
    let overlapCount = 0;
    for (const token of catalogTokens) {
      if (providedTokens.has(token)) {
        overlapCount += 1;
        if (overlapCount >= 2) {
          return true;
        }
      }
    }

    return false;
  }

  private static extractSignificantTokens(normalizedLowerText: string): string[] {
    return normalizedLowerText
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length >= 4 && !this.STOPWORDS.has(token));
  }

  private static stripDiacritics(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  private static normalize(value: string | null | undefined): string {
    if (typeof value !== 'string') {
      return '';
    }
    return value.replace(/\s+/g, ' ').trim();
  }

  private static truncate(value: string): string {
    return value.length > this.MAX_LENGTH
      ? value.slice(0, this.MAX_LENGTH).trim()
      : value;
  }
}
