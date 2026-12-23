import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { InterfaceInspectionReportRepository } from '../../domain/contracts/inspection-report.interface.repository';
import { UploadSignedInspectionReportDto } from '../dto/request/upload-signed-inspection-report.dto';

export interface UploadSignedInspectionReportResult {
  readonly reportId: string;
  readonly solicitudId: string;
  readonly signedReportUrl: string;
}

/**
 * Fase 9 (paso previo al dictamen): Adjuntar la solicitud / informe técnico PDF firmado.
 *
 * SRP: Valida y persiste la referencia del documento firmado asociado al informe de inspección.
 * DIP: Depende únicamente del puerto InterfaceInspectionReportRepository.
 */
@Injectable()
export class UploadSignedInspectionReportUseCase {
  constructor(
    @Inject('InterfaceInspectionReportRepository')
    private readonly repository: InterfaceInspectionReportRepository,
  ) {}

  async execute(
    dto: UploadSignedInspectionReportDto,
  ): Promise<UploadSignedInspectionReportResult> {
    const reportId = dto.reportId?.trim();
    const signedReportUrl = dto.signedReportUrl?.trim();
    const userId = dto.userId?.trim();

    if (!reportId) {
      throw new RpcException({
        message: 'El ID del informe de inspección es requerido.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    if (!signedReportUrl) {
      throw new RpcException({
        message: 'La URL del informe técnico PDF firmado es requerida.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    if (!userId) {
      throw new RpcException({
        message: 'El ID del usuario que registra el documento firmado es requerido.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    const updated = await this.repository.attachSignedReportDocument(
      reportId,
      signedReportUrl,
    );

    if (!updated) {
      throw new RpcException({
        message: `Informe ${reportId} no encontrado`,
        statusCode: statusCode.NOT_FOUND,
      });
    }

    return {
      reportId,
      solicitudId: updated.solicitudId,
      signedReportUrl: updated.signedReportUrl,
    };
  }
}
