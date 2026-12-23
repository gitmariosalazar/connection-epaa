import { Controller, Get, Patch, Post } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  AttachGeneratedContractDocumentsDto,
  AttachGeneratedContractDocumentsUseCase,
  ContractResponseDto,
  GenerateContractDto,
  GenerateContractUseCase,
  GetContractBySolicitudUseCase,
  RejectContractSignatureDto,
  RejectContractSignatureUseCase,
  SignContractDto,
  SignContractUseCase,
  type RejectContractSignatureExecutionResult,
  type SignContractExecutionResult,
} from '../../application/usecases/ContractUseCases';

@Controller('contracts')
export class ContractsController {
  constructor(
    private readonly generateContractUseCase: GenerateContractUseCase,
    private readonly attachGeneratedDocumentsUseCase: AttachGeneratedContractDocumentsUseCase,
    private readonly signContractUseCase: SignContractUseCase,
    private readonly rejectContractSignatureUseCase: RejectContractSignatureUseCase,
    private readonly getContractBySolicitudUseCase: GetContractBySolicitudUseCase,
  ) {}

  /** FASE 10: POST /contracts/solicitudes/:solicitudId/generar */
  @Post('solicitudes/:solicitudId/generar')
  @MessagePattern('contracts.generate')
  async generateContract(
    @Payload() dto: GenerateContractDto,
  ): Promise<ContractResponseDto> {
    const saved = await this.generateContractUseCase.execute(dto);
    return new ContractResponseDto(saved);
  }

  /** FASE 10 (adjunto 2 PDFs generados listos para firma) */
  @Patch(':contractId/documentos-generados')
  @MessagePattern('contracts.attach_generated_documents')
  async attachGeneratedDocuments(
    @Payload() dto: AttachGeneratedContractDocumentsDto,
  ): Promise<ContractResponseDto> {
    const updated = await this.attachGeneratedDocumentsUseCase.execute(dto);
    return new ContractResponseDto(updated);
  }

  /** FASE 11: PATCH /contracts/:contractId/firmar */
  @Patch(':contractId/firmar')
  @MessagePattern('contracts.sign')
  async signContract(
    @Payload() dto: SignContractDto,
  ): Promise<SignContractExecutionResult> {
    return await this.signContractUseCase.execute(dto);
  }

  /** FASE 11 (Híbrido): PATCH /contracts/:contractId/observar-firma */
  @Patch(':contractId/observar-firma')
  @MessagePattern('contracts.reject_signature')
  async rejectContractSignature(
    @Payload() dto: RejectContractSignatureDto,
  ): Promise<RejectContractSignatureExecutionResult> {
    return await this.rejectContractSignatureUseCase.execute(dto);
  }

  @Get('solicitudes/:solicitudId')
  @MessagePattern('contracts.get_by_solicitud')
  async getBySolicitud(
    @Payload() payload: { solicitudId: string },
  ): Promise<ContractResponseDto> {
    const contract = await this.getContractBySolicitudUseCase.execute(
      payload.solicitudId,
    );
    return new ContractResponseDto(contract);
  }
}
