export interface ResubmitOwnerDocumentItemDto {
  /**
   * UUID del documento rechazado en `documents.documento` que se está reemplazando.
   * Si se omite (`null` / `undefined`), el nuevo documento se agrega como requisito adicional al expediente.
   */
  replacedDocumentId?: string | null;
  /** UUID del nuevo documento ya subido en `documents.documento` */
  newDocumentId: string;
}

export interface ResubmitOwnerChangeDocumentsDto {
  requestId: string;
  userId: string;
  replacements: ResubmitOwnerDocumentItemDto[];
  observation?: string | null;
}
