import { SuspensionConnectionStatusModel } from '../../domain/schemas/models/suspension-connection-status.model';
import { SuspensionDocumentModel } from '../../domain/schemas/models/suspension-document.model';
import { SuspensionHistoryEntryModel } from '../../domain/schemas/models/suspension-history-entry.model';
import { SuspensionRequestModel } from '../../domain/schemas/models/suspension-request.model';
import { SuspensionRequirementModel } from '../../domain/schemas/models/suspension-requirement.model';
import {
  SuspensionConnectionStatusResponseDto,
  SuspensionDocumentResponseDto,
  SuspensionHistoryEntryResponseDto,
  SuspensionRequestResponseDto,
  SuspensionRequirementResponseDto,
} from '../dto/response/suspension-process.responses';

export class SuspensionProcessMapper {
  static toRequirementResponse(
    model: SuspensionRequirementModel,
  ): SuspensionRequirementResponseDto {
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

  static toDocumentResponse(
    model: SuspensionDocumentModel,
  ): SuspensionDocumentResponseDto {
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

  static toConnectionStatusResponse(
    model: SuspensionConnectionStatusModel,
  ): SuspensionConnectionStatusResponseDto {
    return {
      connectionId: model.connectionId,
      cadastralKey: model.cadastralKey,
      propertyCadastralKey: model.propertyCadastralKey,
      sector: model.sector,
      account: model.account,
      meterNumber: model.meterNumber,
      address: model.address,
      clientId: model.clientId,
      clientName: model.clientName,
      currentStateId: model.currentStateId,
      currentStateName: model.currentStateName,
      isServiceActive: model.isServiceActive,
      allowsBilling: model.allowsBilling,
      allowsReading: model.allowsReading,
      canSuspendTemporarily: model.canSuspendTemporarily,
      canSuspendDefinitively: model.canSuspendDefinitively,
      activeRequestNumber: model.activeRequestNumber,
    };
  }

  static toHistoryEntryResponse(
    model: SuspensionHistoryEntryModel,
  ): SuspensionHistoryEntryResponseDto {
    return {
      historyId: model.historyId,
      connectionId: model.connectionId,
      clientId: model.clientId,
      clientName: model.clientName,
      previousStateId: model.previousStateId,
      previousStateName: model.previousStateName,
      newStateId: model.newStateId,
      newStateName: model.newStateName,
      suspensionType: model.suspensionType,
      changeDate: model.changeDate.toISOString(),
      effectiveDate: model.effectiveDate.toISOString(),
      reason: model.reason,
      procedureNumber: model.procedureNumber,
      observations: model.observations,
      operatorUserId: model.operatorUserId,
      operatorUsername: model.operatorUsername,
      origin: model.origin,
      documentId: model.documentId,
      documentName: model.documentName,
      documentStoragePath: model.documentStoragePath,
      documentHashSha256: model.documentHashSha256,
    };
  }

  static toRequestResponse(
    model: SuspensionRequestModel,
  ): SuspensionRequestResponseDto {
    return {
      requestId: model.requestId,
      requestNumber: model.requestNumber,
      requestTypeId: model.requestTypeId,
      connectionId: model.connectionId,
      clientId: model.clientId,
      clientName: model.clientName,
      personType: model.personType,
      suspensionType: model.suspensionType,
      reason: model.reason,
      status: model.status,
      channel: model.channel,
      address: model.address,
      cadastralKey: model.cadastralKey,
      analystId: model.analystId,
      rejectionReason: model.rejectionReason,
      additionalData: model.additionalData,
      createdAt: model.createdAt.toISOString(),
      updatedAt: model.updatedAt.toISOString(),
      documents: model.documents.map((d) => this.toDocumentResponse(d)),
      statusHistory: model.statusHistory.map((h) => ({
        historyId: h.historyId,
        previousStatus: h.previousStatus,
        newStatus: h.newStatus,
        actionUserId: h.actionUserId,
        comment: h.comment,
        changedAt: h.changedAt.toISOString(),
      })),
      stepper: model.stepper.map((st) => ({
        stepOrder: st.stepOrder,
        statusCode: st.statusCode,
        label: st.label,
        description: st.description,
        isInitial: st.isInitial,
        isTerminal: st.isTerminal,
        color: st.color,
        icon: st.icon,
      })),
    };
  }
}
