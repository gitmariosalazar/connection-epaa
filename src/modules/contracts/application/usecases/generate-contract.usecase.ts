import { Inject, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { statusCode } from '../../../../settings/environments/status-code';
import { INotificationPort } from '../../../../shared/notifications/notification.port';
import { InterfaceContractsRepository } from '../../domain/contracts/contracts.interface.repository';
import { ContractSignatureStatus } from '../../domain/enums/contract.enums';
import { ContractModel } from '../../domain/schemas/models/ContractModel';
import { GenerateContractDto } from '../dto/request/generate-contract.dto';

/**
 * Fase 10: Generación de Contrato (CONTRATO_GENERADO)
 *
 * SRP: Asigna automáticamente el número oficial secuencial de contrato
 *      (`CTR-EPAA-YYYY-NNNNNN`) cuando no se especifica uno manual, registra el
 *      contrato en estado `PENDIENTE` (listo para firmas de cliente y EPAA),
 *      transiciona la solicitud a `CONTRATO_GENERADO` y notifica al cliente.
 * DIP: Depende de `InterfaceContractsRepository` e `INotificationPort`.
 */
@Injectable()
export class GenerateContractUseCase {
  constructor(
    @Inject('InterfaceContractsRepository')
    private readonly repository: InterfaceContractsRepository,
    @Inject('INotificationPort')
    private readonly notification: INotificationPort,
  ) {}

  async execute(dto: GenerateContractDto): Promise<ContractModel> {
    const solicitudId = dto.solicitudId?.trim();
    const generatorId = dto.generatorId?.trim();

    if (!solicitudId) {
      throw new RpcException({
        message: 'El ID de la solicitud es requerido para generar el contrato.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    if (!generatorId) {
      throw new RpcException({
        message: 'El ID del usuario generador es requerido.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    const materialCost = Number(dto.materialCost ?? 0);
    const laborCost = Number(dto.laborCost ?? 0);
    const connectionFee = Number(dto.connectionFee ?? 0);

    if (
      !Number.isFinite(materialCost) ||
      materialCost < 0 ||
      !Number.isFinite(laborCost) ||
      laborCost < 0 ||
      !Number.isFinite(connectionFee) ||
      connectionFee < 0
    ) {
      throw new RpcException({
        message: 'Los valores económicos del contrato deben ser números válidos mayores o iguales a 0.',
        statusCode: statusCode.BAD_REQUEST,
      });
    }

    const resolvedContractNumber = dto.contractNumber?.trim()
      ? dto.contractNumber.trim()
      : await this.repository.generateNextContractNumber();

    const contract = new ContractModel({
      contractId: null,
      solicitudId,
      contractNumber: resolvedContractNumber,
      tariffId: dto.tariffId ?? null,
      materialCost,
      laborCost,
      connectionFee,
      signatureStatus: ContractSignatureStatus.PENDIENTE,
      signedContractUrl: null,
      waterGeneratedContractUrl: dto.waterGeneratedContractUrl?.trim() || null,
      sewerGeneratedContractUrl: dto.sewerGeneratedContractUrl?.trim() || null,
      generatorId,
    });

    const saved = await this.repository.generateContract(contract);
    if (!saved) {
      throw new RpcException({
        message: 'No se pudo generar el contrato de servicio.',
        statusCode: statusCode.INTERNAL_SERVER_ERROR,
      });
    }

    await this.repository.changeRequestStatus(
      solicitudId,
      'CONTRATO_GENERADO',
      generatorId,
      `Contrato N° ${saved.contractNumber} generado y listo para firmas (Agua Potable y Canalización)`,
    );

    const clientId = await this.repository.getClientIdBySolicitud(solicitudId);
    if (clientId) {
      this.notification.notifyContratoGenerado(
        clientId,
        solicitudId,
        saved.contractNumber,
      );
    }

    return saved;
  }
}
