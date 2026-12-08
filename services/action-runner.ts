import "server-only";

import * as Sentry from "@sentry/nextjs";
import { unstable_rethrow } from "next/navigation";
import { GENERIC_ACTION_ERROR, UserFacingError, type ActionResult } from "@/lib/action-result";
import { AccessDeniedError } from "@/lib/authz";
import { redactedError } from "@/lib/sentry-scrub";

/** Reports an unexpected error from an action without its message (DB errors carry query params). */
export function reportActionError(scope: string, name: string, error: unknown): void {
  const report = redactedError(scope, name, error);
  Sentry.captureException(report, { tags: { action: name, module: scope } });
  console.error(report.message);
}

/**
 * Runs a server action body and turns its outcome into an ActionResult:
 * - UserFacingError / AccessDeniedError → { ok: false, error: message };
 * - redirect() and notFound() are thrown on purpose and pass through;
 * - anything else is reported and answered with a generic message.
 */
export async function runAction<T>(scope: string, name: string, action: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await action() };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof UserFacingError || error instanceof AccessDeniedError) {
      return { ok: false, error: error.message };
    }
    reportActionError(scope, name, error);
    return { ok: false, error: GENERIC_ACTION_ERROR };
  }
}
