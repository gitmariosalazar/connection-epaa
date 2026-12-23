import { InspectionReportResponse } from '../schemas/dto/response/inspection-response';
import { InspectionReportModel } from '../schemas/models/InspectionReportModel';

export interface InspectionWorkOrderContext {
  readonly solicitudId: string;
  readonly connectionType: string | null;
}

export interface InterfaceInspectionReportRepository {
  resolveWorkOrderContext(
    workOrderId: string,
    fallbackSolicitudId?: string | null,
  ): Promise<InspectionWorkOrderContext | null>;

  createInspectionReport(
    report: InspectionReportModel,
  ): Promise<InspectionReportModel | null>;

  approveInspectionReport(
    reportId: string,
    approved: boolean,
    rejectionReason: string | null,
    approverId: string,
  ): Promise<{ solicitudId: string } | null>;

  attachSignedReportDocument(
    reportId: string,
    signedReportUrl: string,
  ): Promise<{ solicitudId: string; signedReportUrl: string } | null>;

  getSignedReportUrlByReportId(
    reportId: string,
  ): Promise<{ solicitudId: string; signedReportUrl: string | null } | null>;

  getReportByWorkOrderId(
    workOrderId: string,
  ): Promise<InspectionReportModel | null>;

  closeWorkOrder(
    workOrderId: string,
    completedStatus: string,
    userId: string,
  ): Promise<void>;

  getClientIdBySolicitud(solicitudId: string): Promise<string | null>;

  getAnalystIdBySolicitud(solicitudId: string): Promise<string | null>;

  changeRequestStatus(
    solicitudId: string,
    newStatus: string,
    userId: string,
    comment: string,
  ): Promise<void>;

  getWorkOrderInspectionDetailByOrderCodeOrRequestNumber(
    orderCodeOrRequestNumber: string,
  ): Promise<InspectionReportResponse | null>;
}
