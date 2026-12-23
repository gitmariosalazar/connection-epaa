/**
 * DTOs de Aplicación — Solicitudes de Acometida / Trámites (`connection`)
 *
 * Espejo 1-a-1 de los DTOs del frontend (`solicitud-request.dto.ts`) y de `client-gateway`.
 * Tipado estricto: cero `any`.
 *
 * Operación atómica de creación + carga de documentos + envío (`POST /requests/submit-with-documents`):
 *   1. INSERT INTO tramites.solicitud  → id_solicitud
 *   2. INSERT INTO acometidas.documento_adjunto (batch con `descripcion_adicional`)
 *   3. fn_cambiar_estado_solicitud(id, 'DOCS_SUBMITTED', ...)
 */

import type { SolicitudIntakeChannel } from '../../../domain/policies/solicitud-intake-channel.policy';

export type SolicitudPersonType = 'NATURAL' | 'JURIDICA';

export type SolicitudConnectionType =
  | 'AGUA_POTABLE'
  | 'ALCANTARILLADO'
  | 'AMBAS';

export type SolicitudPropertyUse = 'RESIDENCIAL' | 'COMERCIAL' | 'INDUSTRIAL';

/**
 * Información adicional del predio y contacto enviada en `additionalInfo`
 * (almacenada como `jsonb` en `tramites.solicitud.datos_adicionales`).
 *
 * Mantiene los campos conocidos fuertemente tipados (mismos nombres que el frontend)
 * y permite claves adicionales tipadas con `unknown` para extensibilidad OCP de otros trámites.
 */
export interface SolicitudAdditionalInfoDto {
  readonly nombres?: string;
  readonly apellidos?: string;
  readonly email?: string;
  readonly telefono?: string;
  readonly referencia?: string;
  readonly diametro_solicitado?: string;
  readonly observaciones?: string;
  readonly [key: string]: unknown;
}

export class SubmitDocumentItem {
  constructor(
    public readonly documentTypeId: string,
    public readonly originalName: string,
    public readonly mimeType: string,
    public readonly sizeInBytes: number,
    /** Referencia a un archivo ya guardado en disco (preferido: evita mandar el archivo por Kafka). */
    public readonly fileUrl?: string,
    public readonly hashSha256?: string,
    /** Alternativa legacy: archivo completo codificado en base64. */
    public readonly fileBase64?: string,
    /** Descripción adicional del documento (ej. "Cédula de Identidad - Cónyuge", "Cónyuge", etc.). */
    public readonly descriptionAdditional?: string | null,
  ) {}
}

export class SubmitSolicitudWithDocumentsRequestDto {
  constructor(
    // ── Datos de la solicitud ──────────────────────────────────
    public readonly clientId: string, // cédula/RUC del cliente (varchar 13)
    public readonly userId: string, // UUID del usuario autenticado (para auditoría)
    public readonly personType: SolicitudPersonType | string,
    public readonly connectionType: SolicitudConnectionType | string,
    public readonly propertyUse: SolicitudPropertyUse | string,
    public readonly address: string,
    public readonly cadastralKey: string | null,
    public readonly longitude: number | null,
    public readonly latitude: number | null,
    public readonly additionalInfo: SolicitudAdditionalInfoDto,
    // ── Documentos adjuntos ────────────────────────────────────
    public readonly documents: readonly SubmitDocumentItem[],
    public readonly requestTypeId?: number,
    public readonly acometidaId?: string | null,
    /** Canal de ingreso opcional (`PRESENCIAL` desde ventanilla o `PORTAL_WEB` desde portal ciudadano). */
    public readonly intakeChannel?: SolicitudIntakeChannel,
  ) {}
}

/**
 * Alias retrocompatible para consumidores existentes dentro del microservicio `connection`.
 */
export type SubmitWithDocumentsRequest = SubmitSolicitudWithDocumentsRequestDto;
export const SubmitWithDocumentsRequest = SubmitSolicitudWithDocumentsRequestDto;

export interface SubmitSolicitudWithDocumentsResponseDto {
  readonly solicitudId: string;
  /** Número legible generado por el trigger: SOL-EPAA-2026-0000035 */
  readonly numeroSolicitud: string;
  readonly estado: string;
  readonly documentosInsertados: number;
  /** UUID del analista asignado por round-robin. null si no hay analistas activos. */
  readonly analistaId: string | null;
  /** UUID real de `public.cliente_usuario` del ciudadano (null si ingresó en ventanilla sin cuenta web). */
  readonly clienteUsuarioId?: string | null;
  /** Canal efectivo de ingreso resuelto en dominio (`PRESENCIAL` | `PORTAL_WEB`). */
  readonly intakeChannel?: SolicitudIntakeChannel;
}

/** Alias retrocompatible para consumidores existentes. */
export type SubmitWithDocumentsResponse = SubmitSolicitudWithDocumentsResponseDto;
