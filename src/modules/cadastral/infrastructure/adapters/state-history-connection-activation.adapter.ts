import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  ActivateConnectionCommand,
  ConnectionActivationResult,
  IConnectionActivationPort,
} from '../../domain/contracts/connection-activation.port';
import { InterfaceCadastralRepository } from '../../domain/contracts/cadastral.interface.repository';
import { InterfaceStateHistoryRepository } from '../../../state-history/domain/contracts/state-history.interface.repository';
import { IStateHistoryEventPublisher } from '../../../state-history/domain/contracts/state-history-event.publisher.interface';
import { StateHistoryModel } from '../../../state-history/domain/schemas/models/state-history.model';
import { StateHistoryOriginEnum } from '../../../state-history/domain/enums/state-history.enums';
import { StateHistoryMapper } from '../../../state-history/application/mappers/state-history.mapper';

const ACTIVE_STATE_NAME = 'ACTIVA';
const MAX_SUPPORT_DOCUMENT_LENGTH = 50;
const LEGACY_CONNECTION_ID_MAX_LENGTH = 10;

/**
 * Adaptador de infraestructura (Clean Architecture / DIP / SRP):
 * Conecta el cierre catastral (Fase 14) con el ledger inmutable de `state-history`
 * para asegurar que toda acometida recién instalada/registrada transicione formalmente
 * desde su estado previo (ej. NUEVA_PENDIENTE) al estado oficial `ACTIVA`, sin acoplar
 * el caso de uso catastral a detalles de BD ni a IDs numéricos fijos de catálogo.
 */
@Injectable()
export class StateHistoryConnectionActivationAdapter implements IConnectionActivationPort {
  private readonly logger = new Logger(
    StateHistoryConnectionActivationAdapter.name,
  );

  constructor(
    @Inject('InterfaceStateHistoryRepository')
    private readonly stateHistoryRepository: InterfaceStateHistoryRepository,
    @Inject('IStateHistoryEventPublisher')
    private readonly eventPublisher: IStateHistoryEventPublisher,
    @Inject('InterfaceCadastralRepository')
    private readonly cadastralRepository: InterfaceCadastralRepository,
  ) {}

  async activateConnection(
    command: ActivateConnectionCommand,
  ): Promise<ConnectionActivationResult | null> {
    // 1. Resolver dinámicamente el ID oficial de 'ACTIVA' desde public.cat_estados_acometida
    const catalog = await this.stateHistoryRepository.getStateCatalog();
    const activeState = catalog.find(
      (item) => item.name.trim().toUpperCase() === ACTIVE_STATE_NAME,
    );

    if (!activeState) {
      this.logger.warn(
        `⚠️ No se encontró el estado '${ACTIVE_STATE_NAME}' en public.cat_estados_acometida. Se omite la transición de estado de la acometida.`,
      );
      return null;
    }

    // 2. Localizar la acometida recién sincronizada en public.acometida
    const trimmedKey = command.cadastralKey.trim();
    const normalizedId = trimmedKey.substring(
      0,
      LEGACY_CONNECTION_ID_MAX_LENGTH,
    );

    let currentState =
      await this.stateHistoryRepository.findCurrentStateByConnectionId(
        normalizedId,
      );

    if (!currentState && trimmedKey !== normalizedId) {
      currentState =
        await this.stateHistoryRepository.findCurrentStateByConnectionId(
          trimmedKey,
        );
    }

    if (!currentState) {
      this.logger.warn(
        `⚠️ No se encontró la acometida '${normalizedId}' en public.acometida tras el registro catastral de la solicitud ${command.solicitudId}.`,
      );
      return null;
    }

    // 3. Si ya está en estado ACTIVA, asegurar bandera booleana legacy sin violar chk_acometida_estado_hist_cambio_real
    if (currentState.stateId === activeState.stateId) {
      await this.cadastralRepository.ensureConnectionActiveState(
        currentState.connectionId,
        activeState.stateId,
      );

      this.logger.log(
        `✅ Acometida ${currentState.connectionId} ya se encontraba en estado ${activeState.name} (ID: ${activeState.stateId}).`,
      );

      return {
        connectionId: currentState.connectionId,
        previousStateId: currentState.stateId,
        previousStateName: currentState.stateName,
        activeStateId: activeState.stateId,
        activeStateName: activeState.name,
        historialId: null,
        transitioned: false,
      };
    }

    // 4. Registrar la transición formal hacia ACTIVA en el ledger inmutable acometidas.acometida_estado_historial
    const now = new Date();
    const hasCoordinates =
      typeof command.latitude === 'number' &&
      Number.isFinite(command.latitude) &&
      typeof command.longitude === 'number' &&
      Number.isFinite(command.longitude);

    const supportDocument = (command.accountNumber || command.cadastralKey)
      .trim()
      .slice(0, MAX_SUPPORT_DOCUMENT_LENGTH);

    const entry = new StateHistoryModel(
      null,
      currentState.connectionId,
      currentState.stateId,
      activeState.stateId,
      now,
      now,
      'Activación definitiva de nueva acometida por registro catastral (Fase 14)',
      supportDocument || null,
      `Cierre de proceso BPMN (SUMINISTRO_ACTIVO). Solicitud: ${command.solicitudId} | Cuenta: ${command.accountNumber} | Medidor: ${command.meterNumber}`,
      command.userId.trim(),
      StateHistoryOriginEnum.SYSTEM,
      null,
      null,
      hasCoordinates
        ? { latitude: command.latitude!, longitude: command.longitude! }
        : null,
      false,
      null,
      now,
    );

    const createdRecord =
      await this.stateHistoryRepository.createStateHistory(entry);

    // 5. Garantizar coherencia de estado_id y bandera legacy estado = TRUE en public.acometida
    await this.cadastralRepository.ensureConnectionActiveState(
      currentState.connectionId,
      activeState.stateId,
    );

    const response = StateHistoryMapper.toResponse(createdRecord);

    this.logger.log(
      `💾 Acometida ${currentState.connectionId} activada en ledger: ${currentState.stateName} (${currentState.stateId}) -> ${activeState.name} (${activeState.stateId}) | Historial ID #${response.historialId}`,
    );

    // 6. Publicar evento de dominio 'connection.state-changed' para sincronizar billing/readings/work-orders
    this.eventPublisher.publishStateChangedEvent({
      eventId: randomUUID(),
      eventType: 'CONNECTION_STATE_CHANGED',
      timestamp: now.toISOString(),
      data: {
        historialId: response.historialId,
        connectionId: response.connectionId,
        previousState: {
          id: currentState.stateId,
          name: currentState.stateName,
          allowsBilling: currentState.allowsBilling,
          allowsReading: currentState.allowsReading,
          requiresInspection: currentState.requiresInspection,
        },
        newState: {
          id: activeState.stateId,
          name: activeState.name,
          allowsBilling: activeState.allowsBilling,
          allowsReading: activeState.allowsReading,
          requiresInspection: activeState.requiresInspection,
        },
        effectiveDate: response.effectiveDate,
        userId: response.userId,
        origin: response.origin,
        location:
          response.latitude !== null && response.longitude !== null
            ? { latitude: response.latitude, longitude: response.longitude }
            : null,
        isReversal: false,
      },
    });

    return {
      connectionId: currentState.connectionId,
      previousStateId: currentState.stateId,
      previousStateName: currentState.stateName,
      activeStateId: activeState.stateId,
      activeStateName: activeState.name,
      historialId: response.historialId,
      transitioned: true,
    };
  }
}
