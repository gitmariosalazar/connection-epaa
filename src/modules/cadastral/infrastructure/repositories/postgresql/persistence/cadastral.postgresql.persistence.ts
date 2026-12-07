import { Injectable } from '@nestjs/common';
import { DatabaseAbstract } from '../../../../../../shared/connections/database/abstract/abstract.database';
import { InterfaceCadastralRepository } from '../../../../domain/contracts/cadastral.interface.repository';
import { CadastralRegistrationModel } from '../../../../domain/schemas/models/CadastralRegistrationModel';

interface CadastralInsertSqlRow {
  registration_id: string;
  solicitud_id: string;
  account_number: string;
  active: boolean;
  created_at: Date;
}

@Injectable()
export class CadastralPostgreSQLPersistence implements InterfaceCadastralRepository {
  constructor(private readonly databaseService: DatabaseAbstract) {}

  async registerCadastral(
    reg: CadastralRegistrationModel,
  ): Promise<CadastralRegistrationModel | null> {
    const result = await this.databaseService.query<CadastralInsertSqlRow>(
      `INSERT INTO acometidas.registro_catastral (
         id_solicitud, id_contrato, clave_catastral, numero_medidor,
         direccion_exacta, geom, diametro_conexion, tipo_servicio,
         fecha_instalacion, numero_cuenta, activo, fecha_activacion, id_registrador
       ) VALUES ($1, $2, $3, $4, $5,
         ST_SetSRID(ST_MakePoint($6, $7), 4326),
         $8, $9, $10, $11, TRUE, NOW(), $12)
       RETURNING
         id_registro AS registration_id,
         id_solicitud AS solicitud_id,
         numero_cuenta AS account_number,
         activo AS active,
         created_at`,
      [
        reg.solicitudId,
        reg.contractId,
        reg.cadastralKey,
        reg.meterNumber,
        reg.exactAddress,
        reg.longitude,
        reg.latitude,
        reg.connectionDiameter,
        reg.serviceType,
        reg.installationDate,
        reg.accountNumber,
        reg.registratorId,
      ],
    );
    if (result.length === 0) return null;
    const r = result[0];
    return new CadastralRegistrationModel(
      r.registration_id,
      reg.solicitudId,
      reg.contractId,
      reg.cadastralKey,
      reg.meterNumber,
      reg.exactAddress,
      reg.longitude,
      reg.latitude,
      reg.connectionDiameter,
      reg.serviceType,
      reg.installationDate,
      r.account_number,
      reg.registratorId,
      r.created_at,
    );
  }

  async changeRequestStatus(
    solicitudId: string,
    newStatus: string,
    userId: string,
    comment: string,
  ): Promise<void> {
    await this.databaseService.query(
      `SELECT tramites.fn_cambiar_estado_solicitud($1, $2, $3, $4)`,
      [solicitudId, newStatus, userId, comment],
    );
  }

  async getClientIdBySolicitud(solicitudId: string): Promise<string | null> {
    const result = await this.databaseService.query<{ user_id: string }>(
      `SELECT COALESCE(cu.cliente_usuario_id::text, s.id_usuario::text, s.id_cliente) AS user_id
       FROM tramites.solicitud s
       LEFT JOIN public.cliente_usuario cu ON cu.cliente_id = s.id_cliente AND cu.deleted_at IS NULL
       WHERE s.id_solicitud = $1`,
      [solicitudId],
    );
    return result.length > 0 ? result[0].user_id : null;
  }

  async getSolicitudServiceType(solicitudId: string): Promise<string | null> {
    const result = await this.databaseService.query<{
      tipo_servicio: string | null;
    }>(
      `SELECT COALESCE(
         (SELECT i.tipo_servicio
          FROM acometidas.informe_instalacion i
          WHERE i.id_solicitud = s.id_solicitud
          ORDER BY i.created_at DESC
          LIMIT 1),
         s.tipo_acometida
       ) AS tipo_servicio
       FROM tramites.solicitud s
       WHERE s.id_solicitud = $1
       LIMIT 1`,
      [solicitudId],
    );
    return result.length > 0 ? (result[0].tipo_servicio ?? null) : null;
  }

  async ensureConnectionActiveState(
    connectionId: string,
    activeStateId: number,
  ): Promise<void> {
    await this.databaseService.query(
      `UPDATE public.acometida
       SET estado_id = $2,
           estado = TRUE,
           updated_at = NOW()
       WHERE acometida_id = $1
         AND (estado_id IS DISTINCT FROM $2 OR estado IS DISTINCT FROM TRUE)`,
      [connectionId, activeStateId],
    );
  }
}
