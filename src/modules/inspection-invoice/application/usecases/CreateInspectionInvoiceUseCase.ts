import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { validateFields } from '../../../../shared/validators/fields.validators';
import {
  BILLING_INVOICE_PORT,
  InterfaceBillingInvoicePort,
} from '../../domain/contracts/billing-invoice.port';
import { InterfaceInspectionInvoiceRepository } from '../../domain/contracts/inspection-invoice.interface.repository';
import { BillingInvoiceSummary } from '../../domain/schemas/models/inspection-billing-context.model';
import { InspectionInvoiceModel } from '../../domain/schemas/models/InspectionInvoiceModel';
import { CreateInspectionInvoiceRequest } from '../dto/request/create-inspection-invoice.request';
import { InspectionInvoiceResponse } from '../dto/response/inspection-invoice.response';
import { InspectionInvoiceMapper } from '../mappers/inspection-invoice.mapper';

@Injectable()
export class CreateInspectionInvoiceUseCase {
  private readonly logger = new Logger(CreateInspectionInvoiceUseCase.name);

  constructor(
    @Inject('InterfaceInspectionInvoiceRepository')
    private readonly inspectionInvoiceRepository: InterfaceInspectionInvoiceRepository,
    @Inject('INotificationPort')
    private readonly notification: INotificationPort,
    @Inject(BILLING_INVOICE_PORT)
    private readonly billingInvoicePort: InterfaceBillingInvoicePort,
  ) {}

  async execute(
    request: CreateInspectionInvoiceRequest,
  ): Promise<InspectionInvoiceResponse> {
    try {
      const requiredFields: string[] = [
        'requestId',
        'conceptId',
        'amount',
        'expirationDate',
      ];

      const missingFields: string[] = validateFields(request, requiredFields);

      if (missingFields.length > 0) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: missingFields,
        });
      }

      if (Number(request.amount) <= 0) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Inspection invoice amount must be greater than zero',
        });
      }

      const alreadyExists =
        await this.inspectionInvoiceRepository.existsInspectionInvoiceForRequest(
          request.requestId,
        );

      if (alreadyExists) {
        throw new RpcException({
          statusCode: statusCode.CONFLICT,
          message: `An inspection invoice already exists for request ${request.requestId}`,
        });
      }

      const billingContext =
        await this.inspectionInvoiceRepository.getInspectionBillingContext(
          request.requestId,
          request.conceptId,
        );

      if (!billingContext || !billingContext.clientId.trim()) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: `Request ${request.requestId} was not found or has no associated client`,
        });
      }

      // 1. Emit the official SRI invoice first in `billing` to obtain the atomic sequential number (`001-001-XXXXXXXXX`)
      const billingCommand = InspectionInvoiceMapper.toBillingInvoiceCommand(
        request,
        billingContext,
      );
      const billingInvoice: BillingInvoiceSummary =
        await this.billingInvoicePort.createInspectionBillingInvoice(
          billingCommand,
        );

      // 2. Persist directly in `acometidas.factura_inspeccion` with the official SRI number & final total.
      //    This guarantees clean audit logs and ensures `trg_factura_inspeccion_created` only fires
      //    once the official invoice already exists in `public.factura`.
      const inspectionInvoiceModel: InspectionInvoiceModel =
        InspectionInvoiceMapper.toModel(
          request,
          billingInvoice.invoiceNumber,
          billingInvoice.totalAmount,
        );

      const createdInvoice =
        await this.inspectionInvoiceRepository.createInspectionInvoice(
          inspectionInvoiceModel,
        );

      if (!createdInvoice) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Failed to create inspection invoice',
        });
      }

      // 3. Link `FACTURA_INSPECCION` origin in `public.factura_origen` (exclusive-arc compliant, non-blocking).
      //    La sincronización hacia `dbo.Datos_ingreso` (SQL Server 2000/2022) se dispara desde `billing`
      //    como única fuente de verdad al emitir `public.factura` y vincular su origen.
      await this.attachInspectionOriginSafely(
        billingInvoice.invoiceId,
        createdInvoice.invoiceId,
        billingInvoice.invoiceNumber,
        billingContext.requestNumber,
      );

      // Fase 10 — Notificar al cliente que tiene una factura pendiente de pago
      const clientUserId =
        await this.inspectionInvoiceRepository.getClientIdBySolicitud(
          request.requestId,
        );
      if (clientUserId) {
        this.notification.notifyFacturaEmitida(
          clientUserId,
          request.requestId,
          createdInvoice.amount,
          createdInvoice.invoiceNumber,
        );
      }

      return InspectionInvoiceMapper.toResponse(createdInvoice, billingInvoice);
    } catch (error: unknown) {
      if (error instanceof RpcException) {
        throw error;
      }
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Unexpected error creating inspection invoice: ${message}`,
      );
      throw new RpcException({
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
        message: 'Error creating inspection invoice',
      });
    }
  }

  private async attachInspectionOriginSafely(
    billingInvoiceId: number,
    inspectionInvoiceId: string,
    invoiceNumber: string,
    requestNumber: string,
  ): Promise<void> {
    try {
      await this.billingInvoicePort.attachInspectionInvoiceOrigin({
        invoiceId: billingInvoiceId,
        originType: 'FACTURA_INSPECCION',
        inspectionInvoiceId,
        externalReference: invoiceNumber,
        observation: `Factura de inspección ${invoiceNumber} - Solicitud ${requestNumber}`,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Official invoice ${invoiceNumber} and inspection invoice ${inspectionInvoiceId} were created, but linking FACTURA_INSPECCION origin failed: ${message}`,
      );
    }
  }
}
