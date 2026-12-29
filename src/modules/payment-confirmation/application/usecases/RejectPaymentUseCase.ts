import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InterfacePaymentConfirmationRepository } from '../../domain/contracts/payment-confirmation.interface.repository';
import { RejectPaymentRequest } from '../dto/request/reject-payment.request';
import {
  ILegacyIncomeDataSyncPort,
  LEGACY_INCOME_DATA_SYNC_PORT,
} from '../../../../shared/legacy-sync/domain/ports/legacy-income-data-sync.port';

/**
 * Fase de Rechazo de Comprobante
 * SRP: Marca la factura sin comprobante y devuelve la solicitud a la fase anterior.
 */
@Injectable()
export class RejectPaymentUseCase {
  constructor(
    @Inject('InterfacePaymentConfirmationRepository')
    private readonly repository: InterfacePaymentConfirmationRepository,
    @Optional()
    @Inject(LEGACY_INCOME_DATA_SYNC_PORT)
    private readonly legacyIncomeDataSync?: ILegacyIncomeDataSyncPort,
  ) {}

  async execute(dto: RejectPaymentRequest): Promise<{ solicitudId: string; newStatus: string }> {
    // 1. Limpiar el comprobante en la factura y obtener el id_solicitud relacionado
    const solicitudId = await this.repository.rejectInvoicePayment(dto.invoiceId);

    if (!solicitudId) {
      throw new NotFoundException(`Factura ${dto.invoiceId} no encontrada`);
    }

    // 2. Disparar transición de estado (devolver a FACTURA_INSPECCION_EMITIDA)
    await this.repository.changeRequestStatus(
      solicitudId,
      'FACTURA_INSPECCION_EMITIDA',
      dto.adminId,
      `Comprobante de pago rechazado: ${dto.reason}`,
    );

    // 2.5 Sincronizar reversión a pendiente hacia dbo.Datos_ingreso en SQL Server Legacy (Outbox)
    this.legacyIncomeDataSync?.syncInspectionInvoiceById(
      dto.invoiceId,
      dto.adminId,
    );

    return { solicitudId, newStatus: 'FACTURA_INSPECCION_EMITIDA' };
  }
}
