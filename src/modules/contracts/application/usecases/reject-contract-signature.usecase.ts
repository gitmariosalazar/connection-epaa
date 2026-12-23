import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { InterfaceContractsRepository } from '../../domain/contracts/contracts.interface.repository';
import { ContractSignatureStatus } from '../../domain/enums/contract.enums';
import { RejectContractSignatureDto } from '../dto/request/reject-contract-signature.dto';

export interface RejectContractSignatureExecutionResult {
  readonly contractId: string;
  readonly solicitudId: string;
  readonly signatureStatus: ContractSignatureStatus;
  readonly observation: string;
}

/**
 * FASE 11 (Híbrido): Observar / devolver firma de contrato al cliente.
 *
 * SRP: Valida la observación, reinicia `estado_firma` a `PENDIENTE`, registra
 *      el motivo en `observacion_firma` y en `tramites.solicitud_historial`,
 *      y notifica al cliente de forma best-effort para que vuelva a cargar los PDFs.
 */
@Injectable()
export class RejectContractSignatureUseCase {
  constructor(
    @Inject('InterfaceContractsRepository')
    private readonly repository: InterfaceContractsRepository,
    @Inject('INotificationPort')
    private readonly notifications: INotificationPort,
  ) {}

  async execute(
    dto: RejectContractSignatureDto,
  ): Promise<RejectContractSignatureExecutionResult> {
    const contractId = dto.contractId?.trim();
    if (!contractId) {
      throw new RpcException({
        message: 'El ID del contrato es requerido.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    const reason = dto.reason?.trim();
    if (!reason || reason.length < 5) {
      throw new RpcException({
        message:
          'Debe ingresar un motivo de observación claro (mínimo 5 caracteres).',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    const reviewerId = dto.reviewerId?.trim();
    if (!reviewerId) {
      throw new RpcException({
        message: 'El ID del usuario revisor es requerido.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    const existing = await this.repository.getContractById(contractId);
    if (!existing) {
      throw new RpcException({
        message: `Contrato ${contractId} no encontrado`,
        statusCode: statusCode.NOT_FOUND,
      });
    }

    if (existing.signatureStatus === ContractSignatureStatus.COMPLETO) {
      throw new RpcException({
        message:
          'No se puede observar un contrato que ya fue formalizado por ambas partes (COMPLETO).',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    const updated = await this.repository.rejectContractSignature({
      contractId,
      reason,
    });

    if (!updated) {
      throw new RpcException({
        message: `Contrato ${contractId} no encontrado`,
        statusCode: statusCode.NOT_FOUND,
      });
    }

    // Traza de auditoría en tramites.solicitud_historial (mantiene CONTRATO_GENERADO)
    try {
      await this.repository.recordContractObservationHistory(
        updated.solicitudId,
        reviewerId,
        `Firma de contrato N° ${updated.contractNumber} observada por EPAA-AA: ${reason}`,
      );
    } catch {
      // Best-effort audit insert — never breaks the observation transaction
    }

    // Notificación al ciudadano (best-effort)
    try {
      const clientId = await this.repository.getClientIdBySolicitud(
        updated.solicitudId,
      );
      if (clientId) {
        this.notifications.notifyDocsRechazados(
          clientId,
          updated.solicitudId,
          `Observación en firma del contrato N° ${updated.contractNumber}: ${reason}`,
        );
      }
    } catch {
      // Best-effort notification
    }

    return {
      contractId,
      solicitudId: updated.solicitudId,
      signatureStatus: updated.signatureStatus,
      observation: reason,
    };
  }
}
