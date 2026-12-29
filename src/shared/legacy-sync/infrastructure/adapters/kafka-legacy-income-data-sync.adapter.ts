import { Inject, Injectable, Logger } from '@nestjs/common';
import { DatabaseAbstract } from '../../../connections/database/abstract/abstract.database';
import { LegacyOutboxRelayService } from '../../application/services/legacy-outbox-relay.service';
import {
  ILegacyOutboxRepository,
  LEGACY_OUTBOX_REPOSITORY,
} from '../../domain/contracts/legacy-outbox.repository.interface';
import type { ILegacyIncomeDataSyncPort } from '../../domain/ports/legacy-income-data-sync.port';
import {
  LegacyInspectionInvoiceSnapshotMapper,
  LegacyInspectionInvoiceSnapshotRow,
} from '../mappers/legacy-inspection-invoice-snapshot.mapper';

const INCOME_DATA_SYNC_UPSERT_PATTERN = 'epaa-legacy.income-data.sync-upsert';
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INSPECTION_INVOICE_SNAPSHOT_QUERY = /*sql*/ `
  SELECT
    fi.id_factura::text AS invoice_id,
    fi.id_solicitud::text AS request_id,
    fi.numero_factura AS invoice_number,
    fi.id_concepto AS concept_id,
    fi.monto AS amount,
    fi.estado AS status,
    fi.fecha_vencimiento AS expiration_date,
    fi.fecha_pago AS payment_date,
    fi.metodo_pago AS payment_method,
    fi.referencia_pago AS payment_reference,
    fi.created_at AS created_at,
    fi.updated_at AS updated_at,
    s.numero_solicitud AS request_number,
    s.id_cliente AS client_id,
    s.tipo_acometida AS connection_type,
    s.direccion AS address,
    s.clave_catastral AS cadastral_key,
    ccf.codigo AS concept_code,
    ccf.nombre AS concept_name,
    COALESCE(ci.apellidos, emp.razon_social) AS citizen_apellidos,
    COALESCE(ci.nombres, emp.nombre_comercial) AS citizen_nombres,
    uc.username AS collector_username,
    ua.username AS analyst_username,
    uact.username AS actor_username,
    bf.sub_total AS billing_subtotal,
    bf.iva AS billing_iva,
    bf.valor_factura AS billing_total,
    bf.descripcion AS billing_description,
    bf.generado_xml AS billing_generated_xml,
    bf.numero_xml AS billing_xml_number,
    bf.fecha_emision AS billing_emission_date
  FROM acometidas.factura_inspeccion fi
  INNER JOIN tramites.solicitud s ON s.id_solicitud = fi.id_solicitud
  LEFT JOIN acometidas.catalogo_concepto_factura ccf ON ccf.id = fi.id_concepto
  LEFT JOIN public.ciudadano ci ON ci.ciudadano_id = s.id_cliente
  LEFT JOIN public.empresa emp ON emp.ruc = s.id_cliente
  LEFT JOIN public.usuarios uc ON uc.usuario_id = fi.id_cajero
  LEFT JOIN public.usuarios ua ON ua.usuario_id = s.id_analista
  LEFT JOIN public.usuarios uact ON $2::uuid IS NOT NULL AND uact.usuario_id = $2::uuid
  LEFT JOIN LATERAL (
    SELECT
      f.sub_total,
      f.iva,
      f.valor_factura,
      f.descripcion,
      f.generado_xml,
      f.numero_xml,
      f.fecha_registro AS fecha_emision
    FROM public.factura f
    WHERE f.numero_factura = fi.numero_factura
    ORDER BY f.factura_id DESC
    LIMIT 1
  ) bf ON TRUE
  WHERE fi.id_factura = $1::uuid
  LIMIT 1;
`;

/**
 * KafkaLegacyIncomeDataSyncAdapter — Infrastructure Adapter (SRP + DIP)
 *
 * Lee el snapshot fresco de `acometidas.factura_inspeccion` (junto con su
 * trámite y factura SRI asociada) y encola el evento en `public.legacy_sync_outbox`
 * para entrega garantizada con ACK hacia `epaa-database-legacy` (`dbo.Datos_ingreso`
 * en SQL Server 2000 o 2022 según el motor activo). Nunca lanza excepciones al flujo principal.
 */
@Injectable()
export class KafkaLegacyIncomeDataSyncAdapter
  implements ILegacyIncomeDataSyncPort
{
  private readonly logger = new Logger(KafkaLegacyIncomeDataSyncAdapter.name);

  constructor(
    private readonly databaseService: DatabaseAbstract,
    @Inject(LEGACY_OUTBOX_REPOSITORY)
    private readonly outboxRepository: ILegacyOutboxRepository,
    private readonly outboxRelay: LegacyOutboxRelayService,
  ) {}

  public syncInspectionInvoiceById(
    invoiceId: string,
    actorUserId?: string | null,
  ): void {
    if (process.env.LEGACY_SYNC_ENABLED === 'false') return;
    const normalizedId = String(invoiceId ?? '').trim();
    if (!normalizedId || !UUID_REGEX.test(normalizedId)) return;

    const normalizedActor =
      actorUserId && UUID_REGEX.test(String(actorUserId).trim())
        ? String(actorUserId).trim()
        : null;

    void this.enqueueAndFlush(normalizedId, normalizedActor);
  }

  private async enqueueAndFlush(
    invoiceId: string,
    actorUserId: string | null,
  ): Promise<void> {
    try {
      const rows =
        await this.databaseService.query<LegacyInspectionInvoiceSnapshotRow>(
          INSPECTION_INVOICE_SNAPSHOT_QUERY,
          [invoiceId, actorUserId],
        );

      if (!rows || rows.length === 0) {
        this.logger.warn(
          `⚠️ [LEGACY-SYNC] Inspection invoice snapshot not found for id=${invoiceId}; skipping legacy sync.`,
        );
        return;
      }

      const payload = LegacyInspectionInvoiceSnapshotMapper.toSyncPayload(
        rows[0],
      );
      if (!payload) {
        this.logger.warn(
          `⚠️ [LEGACY-SYNC] Incomplete client/amount for inspection invoice ${invoiceId}; skipping legacy sync.`,
        );
        return;
      }

      const entityKey = (
        payload.numeroFacturaSerie ??
        payload.numTramite ??
        invoiceId
      ).slice(0, 64);

      this.logger.log(
        `📝 [LEGACY-SYNC:ENQUEUE][connection] Enqueuing INCOME_DATA key=${entityKey} pattern=${INCOME_DATA_SYNC_UPSERT_PATTERN} payload=${JSON.stringify(payload)}`,
      );

      await this.outboxRepository.enqueue({
        sourceService: 'connection',
        entityType: 'INCOME_DATA',
        entityKey,
        kafkaPattern: INCOME_DATA_SYNC_UPSERT_PATTERN,
        payload: { ...payload },
      });

      this.outboxRelay.triggerFlush();
    } catch (error: unknown) {
      this.logger.error(
        `❌ [LEGACY-SYNC] Failed to enqueue inspection invoice ${invoiceId} into outbox: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
