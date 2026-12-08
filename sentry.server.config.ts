// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { scrubSensitiveBreadcrumb, scrubSensitiveEvent } from "./lib/sentry-scrub";

Sentry.init({
  dsn: "https://0cbbd5015e0155e0a5caf5c1727a848c@o4511218344853504.ingest.us.sentry.io/4511218346950656",

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1,

  // Enable logs to be sent to Sentry
  enableLogs: true,

  // Off: IPs, cookies (Clerk session token) and request bodies must not reach Sentry.
  // lib/sentry-scrub.ts also strips them from every event, as a second line of defense.
  sendDefaultPii: false,

  // Personal and financial data (cadastros, projects) must stay out of events
  beforeSend: scrubSensitiveEvent,
  beforeSendTransaction: scrubSensitiveEvent,
  beforeBreadcrumb: scrubSensitiveBreadcrumb,
});
