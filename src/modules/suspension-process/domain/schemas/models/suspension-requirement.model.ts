export class SuspensionRequirementModel {
  constructor(
    public readonly requirementId: string,
    public readonly requestTypeId: number,
    public readonly documentTypeId: number,
    public readonly documentTypeCode: string,
    public readonly documentTypeName: string,
    public readonly description: string,
    public readonly requirementType: string,
    public readonly isMandatory: boolean,
    public readonly cost: number,
    public readonly note: string | null,
    public readonly order: number,
    public readonly allowedExtensions: string[],
    public readonly maxSizeMb: number,
  ) {}
}
