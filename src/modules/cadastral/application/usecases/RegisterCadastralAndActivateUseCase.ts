import { Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import {
  ILegacyConnectionSyncPort,
  LEGACY_CONNECTION_SYNC_PORT,
} from '../../../../shared/legacy-sync/domain/ports/legacy-connection-sync.port';
import { InterfaceCadastralRepository } from '../../domain/contracts/cadastral.interface.repository';
import {
  CONNECTION_ACTIVATION_PORT,
  IConnectionActivationPort,
} from '../../domain/contracts/connection-activation.port';
import {
  IInitialReadingPort,
  INITIAL_READING_PORT,
} from '../../domain/contracts/initial-reading.port';
import {
  normalizeCadastralServiceType,
  shouldRegisterInitialReading,
} from '../../domain/policies/initial-reading-eligibility.policy';
import { CadastralRegistrationModel } from '../../domain/schemas/models/CadastralRegistrationModel';
import { INotificationPort } from '../../../../shared/notifications/notification.port';

export class RegisterCadastralDto {
  solicitudId!: string;
  contractId?: string;
  cadastralKey!: string;
  meterNumber!: string;
  exactAddress!: string;
  longitude!: number;
  latitude!: number;
  connectionDiameter?: string;
  serviceType?: string;
  installationDate!: string;
  accountNumber!: string;
  registratorId!: string;
}

/**
 * Fase 14: Registro Catastral y Activación (SUMINISTRO_ACTIVO)
 * Este es el cierre definitivo del proceso BPMN.
 * SRP: Registra el predio en catastro y activa el suministro en facturación.
 */
@Injectable()
export class RegisterCadastralAndActivateUseCase {
  private readonly logger = new Logger(
    RegisterCadastralAndActivateUseCase.name,
  );

  constructor(
    @Inject('InterfaceCadastralRepository')
    private readonly repository: InterfaceCadastralRepository,
    @Inject(CONNECTION_ACTIVATION_PORT)
    private readonly connectionActivationPort: IConnectionActivationPort,
    @Inject(INITIAL_READING_PORT)
    private readonly initialReadingPort: IInitialReadingPort,
    @Inject('INotificationPort')
    private readonly notification: INotificationPort,
    @Optional()
    @Inject(LEGACY_CONNECTION_SYNC_PORT)
    private readonly legacyConnectionSyncPort?: ILegacyConnectionSyncPort,
  ) {}

  async execute(
    dto: RegisterCadastralDto,
  ): Promise<{ solicitudId: string; accountNumber: string; status: string }> {
    const resolvedServiceType =
      normalizeCadastralServiceType(dto.serviceType) ??
      normalizeCadastralServiceType(
        await this.repository.getSolicitudServiceType(dto.solicitudId),
      );

    const registration = new CadastralRegistrationModel(
      null,
      dto.solicitudId,
      dto.contractId ?? null,
      dto.cadastralKey,
      dto.meterNumber,
      dto.exactAddress,
      dto.longitude,
      dto.latitude,
      dto.connectionDiameter ?? null,
      resolvedServiceType,
      dto.installationDate,
      dto.accountNumber,
      dto.registratorId,
    );

    // 1. Insertar registro catastral definitivo (dispara sincronización en public.acometida)
    const saved = await this.repository.registerCadastral(registration);
    if (!saved)
      throw new NotFoundException('No se pudo registrar el predio en catastro');

    // 2. Activar formalmente la acometida hacia estado ACTIVA en ledger state-history + evento Kafka
    const activation = await this.connectionActivationPort.activateConnection({
      cadastralKey: dto.cadastralKey,
      accountNumber: dto.accountNumber,
      meterNumber: dto.meterNumber,
      solicitudId: dto.solicitudId,
      userId: dto.registratorId,
      latitude: dto.latitude,
      longitude: dto.longitude,
    });

    // 3. Registrar la primera lectura inicial en public.lectura ÚNICAMENTE para AGUA_POTABLE
    if (shouldRegisterInitialReading(resolvedServiceType)) {
      await this.initialReadingPort.registerInitialReading({
        connectionId: activation?.connectionId,
        cadastralKey: dto.cadastralKey,
        solicitudId: dto.solicitudId,
        meterNumber: dto.meterNumber,
        serviceType: resolvedServiceType,
        userId: dto.registratorId,
        latitude: dto.latitude,
        longitude: dto.longitude,
      });
    } else {
      this.logger.log(
        `⏭️ Lectura inicial omitida para solicitud ${dto.solicitudId}: tipo_servicio='${resolvedServiceType ?? 'DESCONOCIDO'}' (solo aplica para AGUA_POTABLE).`,
      );
    }

    // 4. Transición de cierre de la solicitud (estado final del proceso BPMN)
    const statusComment = shouldRegisterInitialReading(resolvedServiceType)
      ? 'Proceso concluido. Suministro de agua ingresado a cartera de facturación'
      : 'Proceso concluido. Acometida de alcantarillado activada en catastro';
    await this.repository.changeRequestStatus(
      dto.solicitudId,
      'SUMINISTRO_ACTIVO',
      dto.registratorId,
      statusComment,
    );

    // 3. Notificación final al cliente: su suministro está activo (BPMN Punto 3)
    const clientId = await this.repository.getClientIdBySolicitud(
      dto.solicitudId,
    );
    if (clientId) {
      this.notification.notifySuministroActivo(
        clientId,
        dto.solicitudId,
        dto.accountNumber,
        dto.meterNumber,
      );
    }

    this.legacyConnectionSyncPort?.syncConnectionById(
      activation?.connectionId || dto.cadastralKey,
      dto.registratorId,
    );

    return {
      solicitudId: dto.solicitudId,
      accountNumber: dto.accountNumber,
      status: 'SUMINISTRO_ACTIVO',
    };
  }
}
