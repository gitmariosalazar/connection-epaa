import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { InterfaceContractsRepository } from '../../domain/contracts/contracts.interface.repository';
import {
  ContractSignatureStatus,
  normalizeContractSignatureStatus,
} from '../../domain/enums/contract.enums';
import { ContractDomainError } from '../../domain/errors/contract.domain-error';
import { ContractSignaturePolicy } from '../../domain/policies/contract-signature.policy';
import { SignContractDto } from '../dto/request/sign-contract.dto';

export interface SignContractExecutionResult {
  readonly solicitudId: string;
  readonly newStatus: ContractSignatureStatus;
  readonly waterSignedContractUrl: string | null;
  readonly sewerSignedContractUrl: string | null;
  readonly signedContractUrl: string | null;
}

/**
 * Fase 11: Firma de Contrato (FIRMADO_CLIENTE / FIRMADO_EPAA / COMPLETO -> CONTRATO_FIRMADO)
 *
 * SRP: Gestiona la firma por parte del cliente y/o de la EPAA-AA soportando
 *      los 2 documentos oficiales (Agua Potable + Canalización) y promoviendo
 *      automáticamente a `COMPLETO` cuando ambas partes hayan firmado.
 */
@Injectable()
export class SignContractUseCase {
  constructor(
    @Inject('InterfaceContractsRepository')
    private readonly repository: InterfaceContractsRepository,
  ) {}

  async execute(dto: SignContractDto): Promise<SignContractExecutionResult> {
    const contractId = dto.contractId?.trim();
    const userId = dto.userId?.trim();

    if (!contractId) {
      throw new RpcException({
        message: 'El ID del contrato es requerido.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    if (!userId) {
      throw new RpcException({
        message: 'El ID del usuario que registra la firma es requerido.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    const normalizedIncomingStatus = normalizeContractSignatureStatus(
      dto.signatureStatus,
    );

    if (!normalizedIncomingStatus) {
      throw new RpcException({
        message:
          'Estado de firma inválido. Debe ser FIRMADO_USUARIO, FIRMADO_EPAA o COMPLETO.',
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

    const mergedWaterSignedUrl =
      dto.waterSignedContractUrl?.trim() || existing.waterSignedContractUrl;
    const mergedSewerSignedUrl =
      dto.sewerSignedContractUrl?.trim() || existing.sewerSignedContractUrl;
    const primarySignedUrl = ContractSignaturePolicy.resolvePrimarySignedUrl({
      signedContractUrl: dto.signedContractUrl,
      waterSignedContractUrl: mergedWaterSignedUrl,
      sewerSignedContractUrl: mergedSewerSignedUrl,
    });

    if (!primarySignedUrl) {
      throw new RpcException({
        message:
          'Debe adjuntar al menos un documento de contrato firmado (Agua Potable y/o Canalización).',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    let transition;
    try {
      transition = ContractSignaturePolicy.resolveTransition(
        existing.signatureStatus,
        normalizedIncomingStatus,
      );
    } catch (error: unknown) {
      if (error instanceof ContractDomainError) {
        throw new RpcException({
          message: error.message,
          statusCode: statusCode.BAD_REQUEST,
        });
      }
      throw error;
    }

    const persisted = await this.repository.signContract({
      contractId,
      signatureStatus: transition.finalStatus,
      signedContractUrl: primarySignedUrl,
      waterSignedContractUrl: mergedWaterSignedUrl,
      sewerSignedContractUrl: mergedSewerSignedUrl,
      stampClientSignedAt: transition.stampClientSignedAt,
      stampEpaaSignedAt: transition.stampEpaaSignedAt,
    });

    if (!persisted) {
      throw new RpcException({
        message: `Contrato ${contractId} no encontrado`,
        statusCode: statusCode.NOT_FOUND,
      });
    }

    if (transition.shouldTransitionSolicitudToSigned) {
      await this.repository.changeRequestStatus(
        persisted.solicitudId,
        'CONTRATO_FIRMADO',
        userId,
        'Contratos de servicio legalmente suscritos por ambas partes',
      );
    }

    return {
      solicitudId: persisted.solicitudId,
      newStatus: persisted.signatureStatus,
      waterSignedContractUrl: mergedWaterSignedUrl,
      sewerSignedContractUrl: mergedSewerSignedUrl,
      signedContractUrl: primarySignedUrl,
    };
  }
}
