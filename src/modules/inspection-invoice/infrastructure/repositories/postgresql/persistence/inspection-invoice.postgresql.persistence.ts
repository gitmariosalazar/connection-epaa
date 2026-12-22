import { Injectable } from '@nestjs/common';
import { DatabaseAbstract } from '../../../../../../shared/connections/database/abstract/abstract.database';
import { InterfaceInspectionInvoiceRepository } from '../../../../domain/contracts/inspection-invoice.interface.repository';
import { InspectionInvoiceModel } from '../../../../domain/schemas/models/InspectionInvoiceModel';
import { InspectionBillingContext } from '../../../../domain/schemas/models/inspection-billing-context.model';
import { InspectionInvoiceSqlResult } from '../../../interfaces/sql/inspection-invoice.sql.result';
import { InspectionInvoiceAdapter } from '../../../adapters/inspection-invoice.adapter';

@Injectable()
export class InspectionInvoicePostgreSqlPersistence implements InterfaceInspectionInvoiceRepository {
  // Implement your PostgreSQL persistence logic here
  constructor(private readonly databaseService: DatabaseAbstract) {}

  async createInspectionInvoice(
    inspectionInvoice: InspectionInvoiceModel,
  ): Promise<InspectionInvoiceModel | null> {
    try {
      const query = `
      INSERT INTO acometidas.factura_inspeccion (  
          id_solicitud, numero_factura, id_concepto, monto, fecha_vencimiento, id_cajero  
      ) VALUES ($1, $2, $3, $4, $5, $6) RETURNING
        id_factura AS invoice_id,
        id_solicitud AS request_id,
        numero_factura AS invoice_number,
        id_concepto AS concept_id,
        monto AS amount,
        estado AS status,
        fecha_vencimiento AS expiration_date,
        fecha_pago AS payment_date,
        metodo_pago AS payment_method,
        referencia_pago AS payment_reference,
        url_comprobante AS proof_of_payment,
        id_cajero AS collector_id,
        created_at AS created_at,
        updated_at AS updated_at
        ;
      `;
      const values = [
        inspectionInvoice.requestId,
        inspectionInvoice.invoiceNumber,
        inspectionInvoice.conceptId,
        inspectionInvoice.amount,
        inspectionInvoice.expirationDate,
        inspectionInvoice.collectorId ?? null,
      ];
      const result =
        await this.databaseService.query<InspectionInvoiceSqlResult>(
          query,
          values,
        );
      if (result.length === 0) {
        return null;
      }
      const model: InspectionInvoiceModel = InspectionInvoiceAdapter.toResponse(
        result[0],
      );
      return model;
    } catch (error) {
      throw error;
    }
  }

  async updateInspectionInvoice(
    invoiceId: string,
    updatedFields: Partial<InspectionInvoiceModel>,
  ): Promise<InspectionInvoiceModel | null> {
    try {
      const query = `
        UPDATE acometidas.factura_inspeccion
        SET estado = $1,
            fecha_pago = $2,
            metodo_pago = $3,
            referencia_pago = $4,
            url_comprobante = $5,
            id_cajero = $6,
            updated_at = NOW()
        WHERE id_factura = $7
        RETURNING
          id_factura AS invoice_id,
          id_solicitud AS request_id,
          numero_factura AS invoice_number,
          id_concepto AS concept_id,
          monto AS amount,
          estado AS status,
          fecha_vencimiento AS expiration_date,
          fecha_pago AS payment_date,
          metodo_pago AS payment_method,
          referencia_pago AS payment_reference,
          url_comprobante AS proof_of_payment,
          id_cajero AS collector_id,
          created_at AS created_at,
          updated_at AS updated_at
      `;

      const result =
        await this.databaseService.query<InspectionInvoiceSqlResult>(query, [
          updatedFields.status,
          updatedFields.paymentDate,
          updatedFields.paymentMethod,
          updatedFields.paymentReference,
          updatedFields.proofOfPayment,
          updatedFields.collectorId,
          invoiceId,
        ]);
      if (result.length === 0) {
        return null;
      }
      const model: InspectionInvoiceModel = InspectionInvoiceAdapter.toResponse(
        result[0],
      );
      return model;
    } catch (error) {
      throw error;
    }
  }

  async getInspectionInvoiceById(
    invoiceId: string,
  ): Promise<InspectionInvoiceModel | null> {
    try {
      const query = `
        SELECT
          id_factura AS invoice_id,
          id_solicitud AS request_id,
          numero_factura AS invoice_number,
          id_concepto AS concept_id,
          monto AS amount,
          estado AS status,
          fecha_vencimiento AS expiration_date,
          fecha_pago AS payment_date,
          metodo_pago AS payment_method,
          referencia_pago AS payment_reference,
          url_comprobante AS proof_of_payment,
          id_cajero AS collector_id,
          created_at AS created_at,
          updated_at AS updated_at
        FROM acometidas.factura_inspeccion
        WHERE id_factura = $1
      `;
      const result =
        await this.databaseService.query<InspectionInvoiceSqlResult>(query, [
          invoiceId,
        ]);
      if (result.length === 0) {
        return null;
      }
      const model: InspectionInvoiceModel = InspectionInvoiceAdapter.toResponse(
        result[0],
      );
      return model;
    } catch (error) {
      throw error;
    }
  }

  async findAllInspectionInvoices(
    limit: number,
    offset: number,
  ): Promise<InspectionInvoiceModel[]> {
    try {
      const query = `
        SELECT
          id_factura AS invoice_id,
          id_solicitud AS request_id,
          numero_factura AS invoice_number,
          id_concepto AS concept_id,
          monto AS amount,
          estado AS status,
          fecha_vencimiento AS expiration_date,
          fecha_pago AS payment_date,
          metodo_pago AS payment_method,
          referencia_pago AS payment_reference,
          url_comprobante AS proof_of_payment,
          id_cajero AS collector_id,
          created_at AS created_at,
          updated_at AS updated_at
        FROM acometidas.factura_inspeccion
        ORDER BY created_at DESC
        LIMIT $1 OFFSET $2
      `;
      const result =
        await this.databaseService.query<InspectionInvoiceSqlResult>(query, [
          limit,
          offset,
        ]);
      return result.map((sqlResult) =>
        InspectionInvoiceAdapter.toResponse(sqlResult),
      );
    } catch (error) {
      throw error;
    }
  }

  async findAllInspectionInvoicesByRequestId(
    requestId: string,
    limit: number,
    offset: number,
  ): Promise<InspectionInvoiceModel[]> {
    try {
      const query = `
        SELECT
          id_factura AS invoice_id,
          id_solicitud AS request_id,
          numero_factura AS invoice_number,
          id_concepto AS concept_id,
          monto AS amount,
          estado AS status,
          fecha_vencimiento AS expiration_date,
          fecha_pago AS payment_date,
          metodo_pago AS payment_method,
          referencia_pago AS payment_reference,
          url_comprobante AS proof_of_payment,
          id_cajero AS collector_id,
          created_at AS created_at,
          updated_at AS updated_at
        FROM acometidas.factura_inspeccion
        WHERE id_solicitud = $1
        ORDER BY created_at DESC
        LIMIT $2 OFFSET $3
      `;
      const result =
        await this.databaseService.query<InspectionInvoiceSqlResult>(query, [
          requestId,
          limit,
          offset,
        ]);
      return result.map((sqlResult) =>
        InspectionInvoiceAdapter.toResponse(sqlResult),
      );
    } catch (error) {
      throw error;
    }
  }

  async deleteInspectionInvoice(invoiceId: string): Promise<boolean> {
    try {
      const query = `
        UPDATE acometidas.factura_inspeccion
        SET estado = 'ANULADO'
        WHERE id_factura = $1
      `;
      const result = await this.databaseService.execute(query, [invoiceId]);
      return result.affectedRows > 0;
    } catch (error) {
      throw error;
    }
  }

  async getClientIdBySolicitud(solicitudId: string): Promise<string | null> {
    const result = await this.databaseService.query<{ user_id: string }>(
      `SELECT COALESCE(cu.cliente_usuario_id::text, s.id_usuario::text, s.id_cliente) AS user_id
       FROM tramites.solicitud s
       LEFT JOIN public.cliente_usuario cu ON cu.cliente_id = s.id_cliente AND cu.deleted_at IS NULL
       WHERE s.id_solicitud = $1`,
      [solicitudId],
    );
    return result.length > 0 ? result[0].user_id : null;
  }

  async existsInspectionInvoiceForRequest(
    solicitudId: string,
  ): Promise<boolean> {
    const result = await this.databaseService.query<{ exists: boolean }>(
      `SELECT EXISTS(
         SELECT 1
         FROM acometidas.factura_inspeccion
         WHERE id_solicitud = $1
       ) AS exists`,
      [solicitudId],
    );
    return Boolean(result[0]?.exists);
  }

  async getInspectionBillingContext(
    solicitudId: string,
    conceptId: number,
  ): Promise<InspectionBillingContext | null> {
    const result = await this.databaseService.query<{
      readonly request_id: string;
      readonly request_number: string;
      readonly client_id: string;
      readonly connection_id: string | null;
      readonly cadastral_key: string | null;
      readonly address: string | null;
      readonly concept_code: string | null;
      readonly concept_name: string | null;
    }>(
      `SELECT
         s.id_solicitud::text AS request_id,
         s.numero_solicitud AS request_number,
         s.id_cliente AS client_id,
         s.acometida_id AS connection_id,
         s.clave_catastral AS cadastral_key,
         s.direccion AS address,
         ccf.codigo AS concept_code,
         ccf.nombre AS concept_name
       FROM tramites.solicitud s
       LEFT JOIN acometidas.catalogo_concepto_factura ccf ON ccf.id = $2
       WHERE s.id_solicitud = $1
       LIMIT 1`,
      [solicitudId, conceptId],
    );

    if (result.length === 0) {
      return null;
    }

    const row = result[0];
    return {
      requestId: row.request_id,
      requestNumber: row.request_number,
      clientId: row.client_id,
      connectionId: row.connection_id,
      cadastralKey: row.cadastral_key,
      address: row.address,
      conceptId,
      conceptCode: row.concept_code,
      conceptName: row.concept_name,
    };
  }

  async updateInspectionInvoiceNumber(
    invoiceId: string,
    officialInvoiceNumber: string,
    totalAmount?: number,
  ): Promise<InspectionInvoiceModel | null> {
    const query = `
      UPDATE acometidas.factura_inspeccion
      SET numero_factura = $1,
          monto = COALESCE($2, monto),
          updated_at = NOW()
      WHERE id_factura = $3
      RETURNING
        id_factura AS invoice_id,
        id_solicitud AS request_id,
        numero_factura AS invoice_number,
        id_concepto AS concept_id,
        monto AS amount,
        estado AS status,
        fecha_vencimiento AS expiration_date,
        fecha_pago AS payment_date,
        metodo_pago AS payment_method,
        referencia_pago AS payment_reference,
        url_comprobante AS proof_of_payment,
        id_cajero AS collector_id,
        created_at AS created_at,
        updated_at AS updated_at
    `;
    const result = await this.databaseService.query<InspectionInvoiceSqlResult>(
      query,
      [officialInvoiceNumber, totalAmount ?? null, invoiceId],
    );
    if (result.length === 0) {
      return null;
    }
    return InspectionInvoiceAdapter.toResponse(result[0]);
  }

  async compensateCreatedInspectionInvoice(invoiceId: string): Promise<void> {
    await this.databaseService.execute(
      `DELETE FROM acometidas.factura_inspeccion WHERE id_factura = $1`,
      [invoiceId],
    );
  }
}
