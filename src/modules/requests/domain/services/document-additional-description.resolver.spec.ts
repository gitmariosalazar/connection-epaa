import { DocumentAdditionalDescriptionResolver } from './document-additional-description.resolver';

describe('DocumentAdditionalDescriptionResolver', () => {
  it('composes document type name with qualifier when caller sends only qualifier (e.g. Cónyuge)', () => {
    expect(
      DocumentAdditionalDescriptionResolver.resolve(
        'Cédula de Identidad',
        'Cónyuge',
        'cedula_esposa.pdf',
      ),
    ).toBe('Cédula de Identidad - Cónyuge');
  });

  it('keeps full description without duplicating the document type name when already included', () => {
    expect(
      DocumentAdditionalDescriptionResolver.resolve(
        'Cédula de Identidad',
        'Cédula de Identidad - Cónyuge',
        'cedula_esposa.pdf',
      ),
    ).toBe('Cédula de Identidad - Cónyuge');
  });

  it('keeps full requirement description directly without prefixing catalog name for duplicate document types', () => {
    expect(
      DocumentAdditionalDescriptionResolver.resolve(
        'Cédula de identidad o pasaporte (copia)',
        'Cédula o pasaporte del cónyuge (copia)',
        '001061500.pdf',
      ),
    ).toBe('Cédula o pasaporte del cónyuge (copia)');

    expect(
      DocumentAdditionalDescriptionResolver.resolve(
        'Certificado de no adeudar al GADM-AA',
        'Certificado de no adeudar a la EPAA-AA cónyuge',
        '001061500.pdf',
      ),
    ).toBe('Certificado de no adeudar a la EPAA-AA cónyuge');

    expect(
      DocumentAdditionalDescriptionResolver.resolve(
        'Comprobante de pago del Impuesto Predial',
        'Pago de impuesto predial (copia)',
        '001061500.pdf',
      ),
    ).toBe('Pago de impuesto predial (copia)');
  });

  it('defaults to official catalog document type name when no additional description is provided', () => {
    expect(
      DocumentAdditionalDescriptionResolver.resolve(
        'Escritura Pública de Propiedad',
        null,
        'escritura.pdf',
      ),
    ).toBe('Escritura Pública de Propiedad');
  });

  it('falls back to original filename if catalog type name is unavailable', () => {
    expect(
      DocumentAdditionalDescriptionResolver.resolve(
        null,
        '',
        'autorizacion_propietario.pdf',
      ),
    ).toBe('autorizacion_propietario.pdf');
  });

  it('truncates output safely to 255 characters for varchar(255)', () => {
    const longQualifier = 'A'.repeat(300);
    const resolved = DocumentAdditionalDescriptionResolver.resolve(
      'Cédula',
      longQualifier,
    );
    expect(resolved).not.toBeNull();
    expect(resolved!.length).toBeLessThanOrEqual(255);
  });
});
