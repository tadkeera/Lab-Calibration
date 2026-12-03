/** Base class for all errors raised by domain services. */
export class AppError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** The requested entity does not exist. */
export class NotFoundError extends AppError {}

/** The input violates a domain rule or a validation schema. */
export class ValidationError extends AppError {
  readonly issues: readonly string[];

  constructor(message: string, issues: readonly string[] = []) {
    super(message);
    this.issues = issues;
  }
}

/** The active local profile does not hold the permission required for the action. */
export class PermissionDeniedError extends AppError {
  readonly permission: string;

  constructor(permission: string) {
    super(`Permission required: ${permission}`);
    this.permission = permission;
  }
}

/** The operation conflicts with the current state of the data. */
export class ConflictError extends AppError {}

/** Converts an unknown thrown value into a readable message. */
export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return String(error);
}
