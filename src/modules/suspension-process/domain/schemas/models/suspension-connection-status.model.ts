export class SuspensionConnectionStatusModel {
  constructor(
    public readonly connectionId: string,
    public readonly cadastralKey: string,
    public readonly propertyCadastralKey: string | null,
    public readonly sector: number,
    public readonly account: number,
    public readonly meterNumber: string | null,
    public readonly address: string | null,
    public readonly clientId: string,
    public readonly clientName: string,
    public readonly currentStateId: number,
    public readonly currentStateName: string,
    public readonly isServiceActive: boolean,
    public readonly allowsBilling: boolean,
    public readonly allowsReading: boolean,
    public readonly canSuspendTemporarily: boolean,
    public readonly canSuspendDefinitively: boolean,
    public readonly activeRequestNumber: string | null,
  ) {}
}
