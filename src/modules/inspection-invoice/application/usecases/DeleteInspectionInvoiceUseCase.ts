import { Inject, Optional } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InterfaceInspectionInvoiceRepository } from '../../domain/contracts/inspection-invoice.interface.repository';
import { statusCode } from '../../../../settings/environments/status-code';
import {
  ILegacyIncomeDataSyncPort,
  LEGACY_INCOME_DATA_SYNC_PORT,
} from '../../../../shared/legacy-sync/domain/ports/legacy-income-data-sync.port';

export class DeleteInspectionInvoiceUseCase {
  constructor(
    @Inject('InterfaceInspectionInvoiceRepository')
    private readonly inspectionInvoiceRepository: InterfaceInspectionInvoiceRepository,
    @Optional()
    @Inject(LEGACY_INCOME_DATA_SYNC_PORT)
    private readonly legacyIncomeDataSync?: ILegacyIncomeDataSyncPort,
  ) {}

  async execute(invoiceId: string): Promise<boolean> {
    try {
      if (!invoiceId) {
        throw new RpcException({
          statusCode: statusCode.BAD_REQUEST,
          message: 'Invoice ID is required for deletion',
        });
      }
      const verifyIfExists =
        await this.inspectionInvoiceRepository.getInspectionInvoiceById(
          invoiceId,
        );

      if (!verifyIfExists) {
        throw new RpcException({
          statusCode: statusCode.NOT_FOUND,
          message: 'Inspection invoice not found',
        });
      }

      const result =
        await this.inspectionInvoiceRepository.deleteInspectionInvoice(
          invoiceId,
        );
      if (result) {
        this.legacyIncomeDataSync?.syncInspectionInvoiceById(invoiceId);
      }
      return result;
    } catch (error) {
      if (error instanceof RpcException) {
        throw error;
      }
      throw new RpcException({
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
        message: 'Error deleting inspection invoice',
      });
    }
  }
}
