import { BenefitConnectionStatusModel } from '../../domain/schemas/models/benefit-connection-status.model';
import { BenefitDocumentModel } from '../../domain/schemas/models/benefit-document.model';
import { BenefitRecordModel } from '../../domain/schemas/models/benefit-record.model';
import { BenefitRequestModel } from '../../domain/schemas/models/benefit-request.model';
import { BenefitRequirementModel } from '../../domain/schemas/models/benefit-requirement.model';
import {
  BenefitConnectionStatusResponseDto,
  BenefitDocumentResponseDto,
  BenefitRecordResponseDto,
  BenefitRequestResponseDto,
  BenefitRequirementResponseDto,
} from '../dto/response/benefit-process.responses';

export class BenefitProcessMapper {
  public static toRequirementResponse(
    model: BenefitRequirementModel,
  ): BenefitRequirementResponseDto {
    return {
      requirementId: model.requirementId,
      requestTypeId: model.requestTypeId,
      benefitType: model.benefitType,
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

  public static toDocumentResponse(
    model: BenefitDocumentModel,
  ): BenefitDocumentResponseDto {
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

  public static toBenefitRecordResponse(
    model: BenefitRecordModel,
  ): BenefitRecordResponseDto {
    return {
      benefitId: model.benefitId,
      connectionId: model.connectionId,
      clientId: model.clientId,
      clientName: model.clientName,
      benefitTypeId: model.benefitTypeId,
      benefitTypeCode: model.benefitTypeCode,
      benefitTypeName: model.benefitTypeName,
      chargeConceptId: model.chargeConceptId,
      benefitGroup: model.benefitGroup,
      isAccumulable: model.isAccumulable,
      resolutionNumber: model.resolutionNumber,
      conadisCard: model.conadisCard,
      disabilityPercentage: model.disabilityPercentage,
      startDate: model.startDate.toISOString(),
      expirationDate: model.expirationDate
        ? model.expirationDate.toISOString()
        : null,
      endDate: model.endDate ? model.endDate.toISOString() : null,
      terminationReason: model.terminationReason,
      status: model.status,
      requestId: model.requestId,
      requestNumber: model.requestNumber,
      supportDocumentId: model.supportDocumentId,
      supportDocumentName: model.supportDocumentName,
      supportDocumentStoragePath: model.supportDocumentStoragePath,
      createdAt: model.createdAt.toISOString(),
      updatedAt: model.updatedAt.toISOString(),
    };
  }

  public static toConnectionStatusResponse(
    model: BenefitConnectionStatusModel,
  ): BenefitConnectionStatusResponseDto {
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
      activeBenefit: model.activeBenefit
        ? this.toBenefitRecordResponse(model.activeBenefit)
        : null,
      clientActiveBenefitOtherConnection:
        model.clientActiveBenefitOtherConnection
          ? this.toBenefitRecordResponse(
              model.clientActiveBenefitOtherConnection,
            )
          : null,
      activeRequestNumber: model.activeRequestNumber,
      canApplyTerceraEdad: model.canApplyTerceraEdad,
      canApplyDiscapacidad: model.canApplyDiscapacidad,
    };
  }

  public static toRequestResponse(
    model: BenefitRequestModel,
  ): BenefitRequestResponseDto {
    return {
      requestId: model.requestId,
      requestNumber: model.requestNumber,
      requestTypeId: model.requestTypeId,
      benefitType: model.benefitType,
      connectionId: model.connectionId,
      clientId: model.clientId,
      clientName: model.clientName,
      personType: model.personType,
      status: model.status,
      channel: model.channel,
      address: model.address,
      cadastralKey: model.cadastralKey,
      analystId: model.analystId,
      rejectionReason: model.rejectionReason,
      conadisCard: model.conadisCard,
      disabilityPercentage: model.disabilityPercentage,
      expirationDate: model.expirationDate,
      observation: model.observation,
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
      appliedBenefit: model.appliedBenefit
        ? this.toBenefitRecordResponse(model.appliedBenefit)
        : null,
    };
  }
}
