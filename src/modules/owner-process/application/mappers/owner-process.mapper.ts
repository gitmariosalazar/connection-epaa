import { CurrentOwnerModel } from '../../domain/schemas/models/current-owner.model';
import { OwnerChangeRequestModel } from '../../domain/schemas/models/owner-change-request.model';
import { OwnerDocumentModel } from '../../domain/schemas/models/owner-document.model';
import { OwnerHistoryEntryModel } from '../../domain/schemas/models/owner-history-entry.model';
import { OwnerRequirementModel } from '../../domain/schemas/models/owner-requirement.model';
import { CurrentOwnerResponseDto } from '../dto/response/current-owner.response';
import {
  OwnerChangeRequestResponseDto,
  OwnerDocumentResponseDto,
} from '../dto/response/owner-change-request.response';
import { OwnerHistoryEntryResponseDto } from '../dto/response/owner-history.response';
import { OwnerRequirementResponseDto } from '../dto/response/owner-requirement.response';

/**
 * OwnerProcessMapper — Conversión pura entre Modelos de Dominio y DTOs de Respuesta.
 * SRP: Única responsabilidad de transformación en capa de aplicación (Zero `any`).
 */
export class OwnerProcessMapper {
  public static toRequirementResponse(
    model: OwnerRequirementModel,
  ): OwnerRequirementResponseDto {
    return {
      requirementId: model.requirementId,
      requestTypeId: model.requestTypeId,
      documentTypeId: model.documentTypeId,
      documentTypeCode: model.documentTypeCode,
      documentTypeName: model.documentTypeName,
      description: model.description,
      requirementType: model.requirementType,
      isMandatory: model.isMandatory,
      cost: model.cost,
      note: model.note,
      order: model.order,
      allowedExtensions: model.allowedExtensions,
      maxSizeMb: model.maxSizeMb,
    };
  }

  public static toCurrentOwnerResponse(
    model: CurrentOwnerModel,
  ): CurrentOwnerResponseDto {
    return {
      connectionId: model.connectionId,
      cadastralKey: model.cadastralKey,
      propertyCadastralKey: model.propertyCadastralKey,
      sector: model.sector,
      account: model.account,
      meterNumber: model.meterNumber,
      currentClientId: model.currentClientId,
      currentClientName: model.currentClientName,
      clientIdentificationStatus: model.clientIdentificationStatus,
      ownerRecordId: model.ownerRecordId,
      ownershipStartDate: model.ownershipStartDate
        ? model.ownershipStartDate.toISOString()
        : null,
      cutoffReading: model.cutoffReading,
      procedureNumber: model.procedureNumber,
      supportDocument: model.supportDocument,
      observation: model.observation,
      documentId: model.documentId,
      requestId: model.requestId,
    };
  }

  public static toHistoryEntryResponse(
    model: OwnerHistoryEntryModel,
  ): OwnerHistoryEntryResponseDto {
    return {
      ownerRecordId: model.ownerRecordId,
      connectionId: model.connectionId,
      previousClientId: model.previousClientId,
      previousClientName: model.previousClientName,
      currentClientId: model.currentClientId,
      currentClientName: model.currentClientName,
      startDate: model.startDate.toISOString(),
      endDate: model.endDate ? model.endDate.toISOString() : null,
      validityStatus: model.isActive ? 'VIGENTE' : 'HISTORICO',
      isActive: model.isActive,
      meterNumber: model.meterNumber,
      cutoffReading: model.cutoffReading,
      procedureNumber: model.procedureNumber,
      supportDocument: model.supportDocument,
      propertyCadastralKey: model.propertyCadastralKey,
      userId: model.userId,
      observation: model.observation,
      documentId: model.documentId,
      requestId: model.requestId,
      documentOriginalName: model.documentOriginalName,
      documentStoragePath: model.documentStoragePath,
      documentHashSha256: model.documentHashSha256,
      createdAt: model.createdAt.toISOString(),
    };
  }

  public static toDocumentResponse(
    model: OwnerDocumentModel,
  ): OwnerDocumentResponseDto {
    return {
      documentId: model.documentId,
      documentTypeId: model.documentTypeId,
      documentTypeCode: model.documentTypeCode,
      documentTypeName: model.documentTypeName,
      originalName: model.originalName,
      storagePath: model.storagePath,
      mimeType: model.mimeType,
      fileSizeBytes: model.fileSizeBytes,
      fileHashSha256: model.fileHashSha256,
      status: model.status,
      rejectionReason: model.rejectionReason,
      validatedBy: model.validatedBy,
      validatedAt: model.validatedAt ? model.validatedAt.toISOString() : null,
      replacedDocumentId: model.replacedDocumentId,
      createdAt: model.createdAt.toISOString(),
    };
  }

  public static toRequestResponse(
    model: OwnerChangeRequestModel,
  ): OwnerChangeRequestResponseDto {
    return {
      requestId: model.requestId,
      requestNumber: model.requestNumber,
      requestTypeId: model.requestTypeId,
      connectionId: model.connectionId,
      newClientId: model.newClientId,
      newClientName: model.newClientName,
      previousClientId: model.previousClientId,
      previousClientName: model.previousClientName,
      personType: model.personType,
      address: model.address,
      cadastralKey: model.cadastralKey,
      status: model.status,
      analystId: model.analystId,
      channelCode: model.channelCode,
      rejectionReason: model.rejectionReason,
      additionalData: model.additionalData,
      createdAt: model.createdAt.toISOString(),
      updatedAt: model.updatedAt.toISOString(),
      documents: model.documents.map((doc) => this.toDocumentResponse(doc)),
      statusHistory: model.statusHistory.map((item) => ({
        historyId: item.historyId,
        previousStatus: item.previousStatus,
        newStatus: item.newStatus,
        actionUserId: item.actionUserId,
        comment: item.comment,
        changedAt: item.changedAt.toISOString(),
      })),
      stepper: model.stepper.map((step) => ({
        stepOrder: step.stepOrder,
        statusCode: step.statusCode,
        label: step.label,
        description: step.description,
        isInitial: step.isInitial,
        isTerminal: step.isTerminal,
        color: step.color,
        icon: step.icon,
      })),
    };
  }
}
