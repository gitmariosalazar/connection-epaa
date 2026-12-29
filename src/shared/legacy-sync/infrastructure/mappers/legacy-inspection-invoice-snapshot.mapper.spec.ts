import {
  LegacyInspectionInvoiceSnapshotMapper,
  LegacyInspectionInvoiceSnapshotRow,
} from './legacy-inspection-invoice-snapshot.mapper';

describe('LegacyInspectionInvoiceSnapshotMapper', () => {
  const baseRow: LegacyInspectionInvoiceSnapshotRow = {
    invoice_id: '22222222-2222-4222-8222-222222222222',
    request_id: '11111111-1111-4111-8111-111111111111',
    invoice_number: '001-001-000000123',
    concept_id: 1,
    amount: 10.0,
    status: 'PENDIENTE',
    expiration_date: '2026-12-10T00:00:00.000Z',
    payment_date: null,
    payment_method: null,
    payment_reference: null,
    created_at: '2026-11-10T15:31:50.373Z',
    updated_at: '2026-11-10T15:31:50.373Z',
    request_number: 'SOL-2026-00045',
    client_id: '1002413738',
    connection_type: 'AGUA_POTABLE',
    address: 'VIA A LA PLANTA',
    cadastral_key: null,
    concept_code: 'TASA_INSPECCION',
    concept_name: 'S INSPECCION AGUA P.',
    citizen_apellidos: 'MALES CAMUENDO',
    citizen_nombres: 'SEGUNDO',
    collector_username: 'delatorreb',
    analyst_username: 'analista1',
    actor_username: null,
    billing_subtotal: 10.0,
    billing_iva: 0,
    billing_total: 10.0,
    billing_description: 'Tasa de inspección técnica',
    billing_generated_xml: true,
    billing_xml_number: '001239831',
    billing_emission_date: '2026-11-10T15:31:50.373Z',
  };

  it('maps pending inspection invoice with SO5, NULL Estado_Ingreso, Tipo_De_Ingreso V and split SRI invoice number', () => {
    const payload =
      LegacyInspectionInvoiceSnapshotMapper.toSyncPayload(baseRow);

    expect(payload).not.toBeNull();
    expect(payload).toMatchObject({
      codClienteIngreso: '1002413738',
      codTituloDatos: 'SO5',
      valorTitulo: 10,
      iva: 0,
      estadoIngreso: null,
      tipoDeIngreso: 'V',
      userIngreso: 'delatorreb',
      userCobro: null,
      claveCatastral: '0',
      numTramite: 'SOL-2026-00045',
      nombre: 'MALES CAMUENDO SEGUNDO',
      comentario: 'S INSPECCION AGUA P.',
      direccion: 'VIA A LA PLANTA',
      numeroFacturaSerie: '001-001-000000123',
      numeroSerie: '001-001',
      numeroFactura: '000000123',
      generadoXml: 'SI',
      numeroXml: '001239831',
      fechaPago: null,
      fechaPagoAux: null,
      formaDePago: null,
    });
  });

  it('maps paid inspection invoice with Estado_Ingreso P, User_Cobro, FormaDePago and FechaPagoAux', () => {
    const payload = LegacyInspectionInvoiceSnapshotMapper.toSyncPayload({
      ...baseRow,
      status: 'PAGADO',
      payment_date: '2026-11-10T15:38:10.000Z',
      payment_method: 'EFECTIVO',
      collector_username: 'DTERAN',
    });

    expect(payload).not.toBeNull();
    expect(payload?.estadoIngreso).toBe('P');
    expect(payload?.tipoDeIngreso).toBe('V');
    expect(payload?.userCobro).toBe('DTERAN');
    expect(payload?.formaDePago).toBe('Efectivo');
    expect(payload?.fechaPago).toBe('2026-11-10T15:38:10.000Z');
    expect(payload?.fechaPagoAux).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });

  it('maps cancelled inspection invoice with Estado_Ingreso A and Tipo_De_Ingreso A', () => {
    const payload = LegacyInspectionInvoiceSnapshotMapper.toSyncPayload({
      ...baseRow,
      status: 'ANULADO',
    });

    expect(payload?.estadoIngreso).toBe('A');
    expect(payload?.tipoDeIngreso).toBe('A');
  });

  it('returns null when client_id or positive amount is missing', () => {
    expect(
      LegacyInspectionInvoiceSnapshotMapper.toSyncPayload({
        ...baseRow,
        client_id: '   ',
      }),
    ).toBeNull();

    expect(
      LegacyInspectionInvoiceSnapshotMapper.toSyncPayload({
        ...baseRow,
        amount: 0,
        billing_subtotal: 0,
      }),
    ).toBeNull();
  });
});
