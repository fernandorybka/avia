/**
 * What every server action returns. Next.js hides the message of an error thrown by a
 * server action in production, so the outcome travels as a value instead of an exception.
 */
export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };

/**
 * An error written for the person: its message is shown as is. Never put a value the
 * person typed, or anything from the database, in the message.
 * Any other error is reported (without its message) and replaced by a generic one.
 */
export class UserFacingError extends Error {}

export const GENERIC_ACTION_ERROR = "Não foi possível concluir. Tente de novo.";
