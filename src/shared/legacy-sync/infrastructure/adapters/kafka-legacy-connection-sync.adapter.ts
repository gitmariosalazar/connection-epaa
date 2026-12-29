import { Inject, Injectable, Logger } from '@nestjs/common';
import { DatabaseAbstract } from '../../../connections/database/abstract/abstract.database';
import { LegacyOutboxRelayService } from '../../application/services/legacy-outbox-relay.service';
import {
  ILegacyOutboxRepository,
  LEGACY_OUTBOX_REPOSITORY,
} from '../../domain/contracts/legacy-outbox.repository.interface';
import type { ILegacyConnectionSyncPort } from '../../domain/ports/legacy-connection-sync.port';
import {
  LegacyConnectionSnapshotMapper,
  LegacyConnectionSnapshotRow,
} from '../mappers/legacy-connection-snapshot.mapper';

const CONNECTION_SYNC_UPSERT_PATTERN = 'epaa-legacy.connections.sync-upsert';

const SNAPSHOT_QUERY = /*sql*/ `
  SELECT
    a.acometida_id,
    a.cliente_id,
    a.sector,
    a.cuenta,
    a.clave_catastral,
    a.numero_medidor,
    a.direccion,
    cat.nombre AS tarifa_nombre,
    a.observaciones,
    a.numero_contrato,
    a.alcantarillado,
    a.estado,
    a.estado_id,
    ce.nombre AS estado_nombre,
    ce.permite_facturar,
    a.predio_clave_catastral,
    a.fecha_instalacion,
    a.created_at,
    CASE WHEN a.coordenadas IS NOT NULL THEN ST_Y(a.coordenadas) ELSE NULL END AS latitud,
    CASE WHEN a.coordenadas IS NOT NULL THEN ST_X(a.coordenadas) ELSE NULL END AS longitud,
    a.numero_personas,
    a.zona,
    a.zona_id,
    a.referencia,
    a.tipo_acometida,
    EXISTS (
      SELECT 1
      FROM public.acometida_beneficio ab
      INNER JOIN public.cat_tipo_beneficio tb ON tb.id_tipo_beneficio = ab.tipo_beneficio_id
      WHERE ab.acometida_id = a.acometida_id
        AND UPPER(COALESCE(ab.estado, '')) = 'ACTIVO'
        AND UPPER(tb.codigo) LIKE '%TERCERA_EDAD%'
    ) AS tiene_tercera_edad,
    EXISTS (
      SELECT 1
      FROM public.acometida_beneficio ab
      INNER JOIN public.cat_tipo_beneficio tb ON tb.id_tipo_beneficio = ab.tipo_beneficio_id
      WHERE ab.acometida_id = a.acometida_id
        AND UPPER(COALESCE(ab.estado, '')) = 'ACTIVO'
        AND UPPER(tb.codigo) LIKE '%DISCAPACIDAD%'
    ) AS tiene_discapacidad,
    (
      SELECT MAX(ab.porcentaje_discapacidad)
      FROM public.acometida_beneficio ab
      INNER JOIN public.cat_tipo_beneficio tb ON tb.id_tipo_beneficio = ab.tipo_beneficio_id
      WHERE ab.acometida_id = a.acometida_id
        AND UPPER(COALESCE(ab.estado, '')) = 'ACTIVO'
        AND UPPER(tb.codigo) LIKE '%DISCAPACIDAD%'
    ) AS porc_discapacidad,
    COALESCE(ci.apellidos, emp.razon_social) AS citizen_apellidos,
    COALESCE(ci.nombres, emp.nombre_comercial) AS citizen_nombres
  FROM public.acometida a
  LEFT JOIN public.tarifa t ON t.tarifa_id = a.tarifa_id
  LEFT JOIN public.categoria cat ON cat.categoria_id = t.categoria_id
  LEFT JOIN public.cat_estados_acometida ce ON ce.id_estado = a.estado_id
  LEFT JOIN public.ciudadano ci ON ci.ciudadano_id = a.cliente_id
  LEFT JOIN public.empresa emp ON emp.ruc = a.cliente_id
  WHERE a.acometida_id = $1 OR a.clave_catastral = $1
  LIMIT 1;
`;

/**
 * KafkaLegacyConnectionSyncAdapter — Infrastructure Adapter (SRP + DIP)
 *
 * Lee el snapshot fresco de `public.acometida` (incluyendo cambios efectuados por
 * triggers PostgreSQL de catastro, cambio de propietario, beneficios y estados) y
 * persiste el evento en `public.legacy_sync_outbox` para entrega garantizada con ACK
 * hacia `epaa-database-legacy` (sobrevive caídas de Kafka, epaa-legacy o SQL Server).
 * Nunca lanza excepciones al flujo principal.
 */
@Injectable()
export class KafkaLegacyConnectionSyncAdapter
  implements ILegacyConnectionSyncPort
{
  private readonly logger = new Logger(KafkaLegacyConnectionSyncAdapter.name);

  constructor(
    private readonly databaseService: DatabaseAbstract,
    @Inject(LEGACY_OUTBOX_REPOSITORY)
    private readonly outboxRepository: ILegacyOutboxRepository,
    private readonly outboxRelay: LegacyOutboxRelayService,
  ) {}

  public syncConnectionById(
    connectionIdOrCadastralKey: string,
    updatedBy?: string | null,
  ): void {
    if (process.env.LEGACY_SYNC_ENABLED === 'false') return;
    const key = String(connectionIdOrCadastralKey ?? '').trim();
    if (!key) return;
    void this.enqueueAndFlushSingle(key, updatedBy);
  }

  public syncConnectionsBatch(
    connectionIds: readonly string[],
    updatedBy?: string | null,
  ): void {
    if (process.env.LEGACY_SYNC_ENABLED === 'false') return;
    const uniqueKeys = Array.from(
      new Set(
        (connectionIds ?? [])
          .map((id) => String(id ?? '').trim())
          .filter((id) => id.length > 0),
      ),
    );
    if (uniqueKeys.length === 0) return;

    void this.enqueueAndFlushBatch(uniqueKeys, updatedBy);
  }

  private async enqueueAndFlushSingle(
    key: string,
    updatedBy?: string | null,
  ): Promise<void> {
    const enqueued = await this.enqueueSingle(key, updatedBy);
    if (enqueued) {
      this.outboxRelay.triggerFlush();
    }
  }

  private async enqueueAndFlushBatch(
    keys: readonly string[],
    updatedBy?: string | null,
  ): Promise<void> {
    let anyEnqueued = false;
    for (const key of keys) {
      const enqueued = await this.enqueueSingle(key, updatedBy);
      if (enqueued) anyEnqueued = true;
    }
    if (anyEnqueued) {
      this.outboxRelay.triggerFlush();
    }
  }

  private async enqueueSingle(
    key: string,
    updatedBy?: string | null,
  ): Promise<boolean> {
    try {
      const rows = await this.databaseService.query<LegacyConnectionSnapshotRow>(
        SNAPSHOT_QUERY,
        [key],
      );
      if (!rows || rows.length === 0) {
        this.logger.warn(
          `⚠️ [LEGACY-SYNC] Connection snapshot not found for key=${key}; skipping legacy sync.`,
        );
        return false;
      }

      const payload = LegacyConnectionSnapshotMapper.toSyncPayload(
        rows[0],
        updatedBy,
      );
      if (!payload) {
        this.logger.warn(
          `⚠️ [LEGACY-SYNC] Incomplete sector/cuenta/cliente_id for connection ${key}; skipping legacy sync.`,
        );
        return false;
      }

      this.logger.log(
        `📝 [LEGACY-SYNC:ENQUEUE][connection] Enqueuing CONNECTION key=${payload.claveCatastral} pattern=${CONNECTION_SYNC_UPSERT_PATTERN} payload=${JSON.stringify(payload)}`,
      );

      await this.outboxRepository.enqueue({
        sourceService: 'connection',
        entityType: 'CONNECTION',
        entityKey: payload.claveCatastral,
        kafkaPattern: CONNECTION_SYNC_UPSERT_PATTERN,
        payload: { ...payload },
      });

      return true;
    } catch (error: unknown) {
      this.logger.error(
        `❌ [LEGACY-SYNC] Failed to enqueue connection ${key} into outbox: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }
  }
}
