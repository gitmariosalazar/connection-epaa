import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { InterfaceContractsRepository } from '../../domain/contracts/contracts.interface.repository';
import { ContractModel } from '../../domain/schemas/models/ContractModel';

@Injectable()
export class GetContractBySolicitudUseCase {
  constructor(
    @Inject('InterfaceContractsRepository')
    private readonly repository: InterfaceContractsRepository,
  ) {}

  async execute(solicitudId: string): Promise<ContractModel> {
    const cleanId = solicitudId?.trim();
    if (!cleanId) {
      throw new RpcException({
        message: 'El ID de la solicitud es requerido.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    const contract = await this.repository.getContractBySolicitudId(cleanId);
    if (!contract) {
      throw new RpcException({
        message: `No se encontró un contrato para la solicitud ${cleanId}.`,
        statusCode: statusCode.NOT_FOUND,
      });
    }

    return contract;
  }
}
