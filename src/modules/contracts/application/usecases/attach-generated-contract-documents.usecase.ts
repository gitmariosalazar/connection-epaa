import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { InterfaceContractsRepository } from '../../domain/contracts/contracts.interface.repository';
import { ContractModel } from '../../domain/schemas/models/ContractModel';
import { AttachGeneratedContractDocumentsDto } from '../dto/request/attach-generated-contract-documents.dto';

/**
 * Fase 10 (adjunto de documentos oficiales listos para firma):
 * Registra los 2 PDFs oficiales generados (Agua Potable EPAA-AA-FCO-07 y
 * Canalización EPAA-AA-FCO-08) en `acometidas.contrato_servicio` para que
 * queden inmediatamente disponibles para firma del cliente y de la EPAA-AA.
 */
@Injectable()
export class AttachGeneratedContractDocumentsUseCase {
  constructor(
    @Inject('InterfaceContractsRepository')
    private readonly repository: InterfaceContractsRepository,
  ) {}

  async execute(
    dto: AttachGeneratedContractDocumentsDto,
  ): Promise<ContractModel> {
    const contractId = dto.contractId?.trim();
    const waterUrl = dto.waterGeneratedContractUrl?.trim() || null;
    const sewerUrl = dto.sewerGeneratedContractUrl?.trim() || null;

    if (!contractId) {
      throw new RpcException({
        message: 'El ID del contrato es requerido.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    if (!waterUrl && !sewerUrl) {
      throw new RpcException({
        message:
          'Debe proporcionar al menos un documento generado (Contrato de Agua Potable o Canalización).',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    const updated = await this.repository.attachGeneratedContractDocuments({
      contractId,
      waterGeneratedContractUrl: waterUrl,
      sewerGeneratedContractUrl: sewerUrl,
    });

    if (!updated) {
      throw new RpcException({
        message: `Contrato ${contractId} no encontrado.`,
        statusCode: statusCode.NOT_FOUND,
      });
    }

    return updated;
  }
}
