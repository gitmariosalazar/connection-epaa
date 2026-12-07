import { Injectable, Logger } from '@nestjs/common';
import {
  DatabaseAbstract,
  IDatabaseClient,
} from '../../../../shared/connections/database/abstract/abstract.database';
import {
  IInitialReadingPort,
  InitialReadingResult,
  RegisterInitialReadingCommand,
} from '../../domain/contracts/initial-reading.port';
import {
  normalizeCadastralServiceType,
  shouldRegisterInitialReading,
} from '../../domain/policies/initial-reading-eligibility.policy';

interface ConnectionLookupRow {
  acometida_id: string;
  sector: number;
  cuenta: number;
  clave_catastral: string;
}

interface ExistingReadingRow {
  lectura_id: number;
  codigo_lectura: string | null;
  lectura_actual: string | number | null;
}

interface InstallationInitialReadingRow {
  lectura_inicial: string | number | null;
  tipo_servicio: string | null;
}

interface ReadingStateRow {
  lectura_estado_id: number;
}

interface NoveltyTypeRow {
  tipo_novedad_lectura_id: number;
}

interface InsertedReadingRow {
  lectura_id: number;
  codigo_lectura: string | null;
}

const LEGACY_CONNECTION_ID_MAX_LENGTH = 10;
const INITIAL_READING_NOVELTY = 'LECTURA INICIAL';
const INITIAL_READING_OBSERVATION =
  'Lectura inicial automática por activación de nueva acometida (Fase 14)';
const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/**
 * Adaptador PostgreSQL (Clean Architecture / SRP / DIP / Zero `any`):
 * Registra de forma atómica e idempotente la lectura inicial en `public.lectura`
 * cuando una nueva acometida queda activa en la Fase 14:
 *  - Toma `lectura_inicial` del informe de instalación (`acometidas.informe_instalacion`), o 0 por defecto.
 *  - Cumple con `trg_block_duplicate_lectura` (`novedad = 'LECTURA INICIAL'`).
 *  - Usa hora/fecha de Ecuador (`America/Guayaquil`) para evitar falsas alertas en `trg_control_siguiente_mensual`.
 *  - Registra la auditoría en `public.usuario_lectura` y `app.usuario_id` para `public.seguimiento_lectura`.
 */
@Injectable()
export class PostgreSqlInitialReadingAdapter implements IInitialReadingPort {
  private readonly logger = new Logger(PostgreSqlInitialReadingAdapter.name);

  constructor(private readonly databaseService: DatabaseAbstract) {}

  async registerInitialReading(
    command: RegisterInitialReadingCommand,
  ): Promise<InitialReadingResult | null> {
    // Defensa en profundidad: solo AGUA_POTABLE registra lectura inicial en public.lectura
    if (
      command.serviceType &&
      !shouldRegisterInitialReading(command.serviceType)
    ) {
      this.logger.log(
        `⏭️ Lectura inicial omitida en adaptador para solicitud ${command.solicitudId}: tipo_servicio='${command.serviceType}'.`,
      );
      return null;
    }

    return await this.databaseService.transaction(
      async (client: IDatabaseClient): Promise<InitialReadingResult | null> => {
        // 1. Localizar la acometida activada en public.acometida
        const trimmedKey = command.cadastralKey.trim();
        const normalizedId = (
          command.connectionId?.trim() ||
          trimmedKey.substring(0, LEGACY_CONNECTION_ID_MAX_LENGTH)
        ).substring(0, LEGACY_CONNECTION_ID_MAX_LENGTH);

        const connectionRows = await client.query<ConnectionLookupRow>(
          `SELECT acometida_id, sector, cuenta, clave_catastral
           FROM public.acometida
           WHERE acometida_id = $1 OR clave_catastral = $1 OR clave_catastral = $2
           LIMIT 1`,
          [normalizedId, trimmedKey],
        );

        if (connectionRows.length === 0) {
          this.logger.warn(
            `⚠️ No se encontró la acometida '${normalizedId}' en public.acometida para registrar la lectura inicial (solicitud ${command.solicitudId}).`,
          );
          return null;
        }

        const connection = connectionRows[0];

        // 2. Idempotencia: si la acometida ya tiene una lectura registrada, no duplicar
        const existingRows = await client.query<ExistingReadingRow>(
          `SELECT lectura_id, codigo_lectura, lectura_actual
           FROM public.lectura
           WHERE acometida_id = $1
           ORDER BY lectura_id ASC
           LIMIT 1`,
          [connection.acometida_id],
        );

        if (existingRows.length > 0) {
          const existing = existingRows[0];
          const existingValue = Number(existing.lectura_actual ?? 0);
          this.logger.log(
            `✅ Acometida ${connection.acometida_id} ya posee lectura inicial (lectura_id=${existing.lectura_id}). Se omite inserción duplicada.`,
          );
          return {
            readingId: Number(existing.lectura_id),
            readingCode: existing.codigo_lectura ?? null,
            connectionId: connection.acometida_id,
            initialValue: Number.isFinite(existingValue) ? existingValue : 0,
            created: false,
          };
        }

        // 3. Obtener lectura_inicial y tipo_servicio (prioriza detalle agua potable, fallback a cabecera y solicitud)
        const reportRows = await client.query<InstallationInitialReadingRow>(
          `SELECT
             COALESCE(ag.lectura_inicial, i.lectura_inicial) AS lectura_inicial,
             COALESCE(i.tipo_servicio, s.tipo_acometida) AS tipo_servicio
           FROM tramites.solicitud s
           LEFT JOIN LATERAL (
             SELECT id_informe, tipo_servicio, lectura_inicial
             FROM acometidas.informe_instalacion
             WHERE id_solicitud = s.id_solicitud
             ORDER BY created_at DESC
             LIMIT 1
           ) i ON TRUE
           LEFT JOIN acometidas.informe_instalacion_agua ag ON ag.id_informe = i.id_informe
           WHERE s.id_solicitud = $1
           LIMIT 1`,
          [command.solicitudId],
        );

        const effectiveDbServiceType =
          normalizeCadastralServiceType(command.serviceType) ??
          normalizeCadastralServiceType(reportRows[0]?.tipo_servicio);

        if (!shouldRegisterInitialReading(effectiveDbServiceType)) {
          this.logger.log(
            `⏭️ Lectura inicial omitida para acometida ${connection.acometida_id} (solicitud ${command.solicitudId}): tipo_servicio='${effectiveDbServiceType ?? 'DESCONOCIDO'}'.`,
          );
          return null;
        }

        const parsedInitial = Number(reportRows[0]?.lectura_inicial ?? 0);
        const initialValue =
          Number.isFinite(parsedInitial) && parsedInitial >= 0
            ? parsedInitial
            : 0;

        // 4. Resolver dinámicamente lectura_estado_id (REAL / inicial) y tipo_novedad_lectura_id
        const stateRows = await client.query<ReadingStateRow>(
          `SELECT lectura_estado_id
           FROM public.lectura_estado
           WHERE activo = TRUE
           ORDER BY CASE
             WHEN UPPER(codigo) = 'REAL' THEN 1
             WHEN es_inicial = TRUE THEN 2
             ELSE 3
           END, orden ASC
           LIMIT 1`,
          [],
        );

        const noveltyRows = await client.query<NoveltyTypeRow>(
          `SELECT tipo_novedad_lectura_id
           FROM public.tipo_novedad_lectura
           ORDER BY CASE
             WHEN UPPER(nombre) LIKE '%INICIAL%' THEN 1
             WHEN UPPER(nombre) LIKE '%NORMAL%' THEN 2
             ELSE 3
           END, tipo_novedad_lectura_id ASC
           LIMIT 1`,
          [],
        );

        const readingStateId = stateRows[0]?.lectura_estado_id ?? null;
        const noveltyTypeId = noveltyRows[0]?.tipo_novedad_lectura_id ?? null;

        // 5. Propagar usuario en sesión de transacción para trigger fn_auditar_cambio_estado (seguimiento_lectura)
        const trimmedUserId = command.userId?.trim() ?? '';
        const hasValidUserUuid = UUID_REGEX.test(trimmedUserId);
        if (hasValidUserUuid) {
          await client.query(`SELECT set_config('app.usuario_id', $1, true)`, [
            trimmedUserId,
          ]);
        }

        // 6. Insertar lectura inicial en public.lectura (dispara siguiente_lectura y seguimiento_lectura)
        const hasCoordinates =
          typeof command.latitude === 'number' &&
          Number.isFinite(command.latitude) &&
          typeof command.longitude === 'number' &&
          Number.isFinite(command.longitude);

        const notaAdicional = `Lectura inicial de activación | Solicitud: ${command.solicitudId} | Medidor: ${command.meterNumber}`;

        const insertedRows = await client.query<InsertedReadingRow>(
          `INSERT INTO public.lectura (
             acometida_id,
             fecha_lectura,
             hora_lectura,
             sector,
             cuenta,
             clave_catastral,
             valor_lectura,
             tasa_alcantarillado,
             lectura_anterior,
             lectura_actual,
             novedad,
             tipo_novedad_lectura_id,
             lectura_estado_id,
             observacion,
             mes_lectura,
             ubicacion_captura,
             nota_adicional,
             consumo_m3,
             total
           ) VALUES (
             $1::varchar,
             (NOW() AT TIME ZONE 'America/Guayaquil'),
             (NOW() AT TIME ZONE 'America/Guayaquil')::time,
             $2,
             $3,
             $4,
             0.00,
             0.00,
             $5::numeric,
             $5::numeric,
             $6,
             $7,
             $8,
             $9,
             TO_CHAR(NOW() AT TIME ZONE 'America/Guayaquil', 'YYYY-MM'),
             COALESCE(
               CASE
                 WHEN $10::double precision IS NOT NULL AND $11::double precision IS NOT NULL
                 THEN ST_SetSRID(ST_MakePoint($11::double precision, $10::double precision), 4326)
                 ELSE NULL
               END,
               (SELECT coordenadas FROM public.acometida WHERE acometida_id = $1::varchar)
             ),
             $12,
             0.00,
             0.00
           )
           RETURNING lectura_id, codigo_lectura`,
          [
            connection.acometida_id,
            connection.sector,
            connection.cuenta,
            connection.clave_catastral,
            initialValue,
            INITIAL_READING_NOVELTY,
            noveltyTypeId,
            readingStateId,
            INITIAL_READING_OBSERVATION,
            hasCoordinates ? command.latitude! : null,
            hasCoordinates ? command.longitude! : null,
            notaAdicional,
          ],
        );

        if (insertedRows.length === 0) {
          throw new Error(
            `No se pudo registrar la lectura inicial para la acometida ${connection.acometida_id}`,
          );
        }

        const inserted = insertedRows[0];

        // 7. Registrar trazabilidad en public.usuario_lectura (consistente con readings-service)
        if (hasValidUserUuid) {
          await client.query(
            `INSERT INTO public.usuario_lectura (usuario_id, lectura_id, action_type_id)
             SELECT $1::uuid, $2, id
             FROM public.cat_action_types
             WHERE UPPER(code) LIKE '%CREATE%'
             ORDER BY id ASC
             LIMIT 1`,
            [trimmedUserId, inserted.lectura_id],
          );
        }

        this.logger.log(
          `📏 Lectura inicial registrada para acometida ${connection.acometida_id}: lectura_id=${inserted.lectura_id} (${inserted.codigo_lectura ?? 'N/A'}), valor_inicial=${initialValue}`,
        );

        return {
          readingId: Number(inserted.lectura_id),
          readingCode: inserted.codigo_lectura ?? null,
          connectionId: connection.acometida_id,
          initialValue,
          created: true,
        };
      },
    );
  }
}
