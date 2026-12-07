export class ApproveInspectionReportDto {
  reportId!: string;
  approved!: boolean;
  rejectionReason?: string | null;
  approverId!: string;
}
