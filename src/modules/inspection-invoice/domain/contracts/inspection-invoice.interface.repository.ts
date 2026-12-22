import { InspectionInvoiceModel } from '../schemas/models/InspectionInvoiceModel';
import { InspectionBillingContext } from '../schemas/models/inspection-billing-context.model';

export interface InterfaceInspectionInvoiceRepository {
  createInspectionInvoice(
    inspectionInvoice: InspectionInvoiceModel,
  ): Promise<InspectionInvoiceModel | null>;

  getInspectionInvoiceById(
    invoiceId: string,
  ): Promise<InspectionInvoiceModel | null>;

  updateInspectionInvoice(
    invoiceId: string,
    updatedFields: Partial<InspectionInvoiceModel>,
  ): Promise<InspectionInvoiceModel | null>;

  deleteInspectionInvoice(invoiceId: string): Promise<boolean>;

  findAllInspectionInvoices(
    limit: number,
    offset: number,
  ): Promise<InspectionInvoiceModel[]>;

  findAllInspectionInvoicesByRequestId(
    requestId: string,
    limit: number,
    offset: number,
  ): Promise<InspectionInvoiceModel[]>;

  /** Devuelve el usuario_id del cliente dueño de la solicitud */
  getClientIdBySolicitud(solicitudId: string): Promise<string | null>;

  /** Verifica si ya existe una factura de inspección registrada para la solicitud */
  existsInspectionInvoiceForRequest(solicitudId: string): Promise<boolean>;

  /** Obtiene los datos del trámite y del concepto necesarios para emitir la factura oficial en billing */
  getInspectionBillingContext(
    solicitudId: string,
    conceptId: number,
  ): Promise<InspectionBillingContext | null>;

  /** Sincroniza el número oficial SRI emitido por billing en acometidas.factura_inspeccion */
  updateInspectionInvoiceNumber(
    invoiceId: string,
    officialInvoiceNumber: string,
    totalAmount?: number,
  ): Promise<InspectionInvoiceModel | null>;

  /** Compensación Saga: elimina la factura de inspección recién insertada si falla la emisión en billing */
  compensateCreatedInspectionInvoice(invoiceId: string): Promise<void>;
}
