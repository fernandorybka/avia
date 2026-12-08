import type { Breadcrumb, Event } from "@sentry/nextjs";

// Routes of the projects module, whose requests and pages carry decrypted financial and personal data
const SENSITIVE_PATH = /\/(api\/)?projetos(\/|$|\?)/;

// Session tokens and anything that authenticates a request never leave the app
const SECRET_HEADERS = ["cookie", "authorization", "x-clerk-auth-token", "x-clerk-auth-status", "x-clerk-auth-reason"];

function isSensitiveUrl(url: string | undefined): boolean {
  return typeof url === "string" && SENSITIVE_PATH.test(url);
}

/**
 * Applied to every event, on every route:
 * - cookies and auth headers are dropped (they carry the Clerk session token);
 * - request bodies are dropped: server actions post form values (cadastros hold CPF, RG,
 *   addresses; projects hold payees and amounts), and none of it may reach telemetry;
 * - on the projects module the query string goes too.
 */
export function scrubSensitiveEvent<T extends Event>(event: T): T {
  const request = event.request;
  if (request) {
    delete request.data;
    delete request.cookies;
    if (request.headers) {
      for (const name of Object.keys(request.headers)) {
        if (SECRET_HEADERS.includes(name.toLowerCase())) delete request.headers[name];
      }
    }
    if (isSensitiveUrl(request.url)) {
      delete request.query_string;
    }
  }
  if (event.user) {
    // Keep the id to group errors by person, nothing that identifies them outside the app
    event.user = event.user.id ? { id: event.user.id } : undefined;
  }
  return event;
}

/** Keeps navigation/fetch breadcrumbs for the projects module but without bodies. */
export function scrubSensitiveBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  const data = breadcrumb.data as { url?: string; to?: string; from?: string } | undefined;
  if (data && (isSensitiveUrl(data.url) || isSensitiveUrl(data.to) || isSensitiveUrl(data.from))) {
    return { ...breadcrumb, data: { url: data.url?.split("?")[0], to: data.to?.split("?")[0], from: data.from?.split("?")[0] } };
  }
  return breadcrumb;
}

/**
 * Error to report from a server action without its message: database errors carry the
 * query's parameters (e-mails, names, values). Keeps the class and the stack frames.
 */
export function redactedError(scope: string, action: string, error: unknown): Error {
  const errorType = error instanceof Error ? error.constructor.name : typeof error;
  const report = new Error(`[${scope}] ${action} failed (${errorType})`);
  if (error instanceof Error && error.stack) {
    report.stack = `${report.message}\n${error.stack.split("\n").slice(1).join("\n")}`;
  }
  return report;
}
