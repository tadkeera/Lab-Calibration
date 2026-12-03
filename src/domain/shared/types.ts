/** Identifier of a persisted entity (UUID v4 or a stable seed identifier). */
export type EntityId = string;

/** ISO-8601 timestamp in UTC, e.g. `2026-12-04T09:15:00.000Z`. */
export type ISODateTime = string;

/** Calendar date, `YYYY-MM-DD`. */
export type ISODate = string;

/**
 * A user-facing text with an optional Arabic translation.
 * The English text is always required and is used as the fallback.
 */
export interface LocalizedText {
  en: string;
  ar: string | null;
}

/** Creation metadata carried by every persisted entity. */
export interface CreationMetadata {
  createdAt: ISODateTime;
  createdBy: EntityId;
  createdByName: string;
}

/** Last modification metadata. */
export interface ModificationMetadata {
  updatedAt: ISODateTime;
  updatedBy: EntityId;
  updatedByName: string;
}
