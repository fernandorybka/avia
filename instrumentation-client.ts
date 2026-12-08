// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { scrubSensitiveBreadcrumb, scrubSensitiveEvent } from "./lib/sentry-scrub";

Sentry.init({
  dsn: "https://0cbbd5015e0155e0a5caf5c1727a848c@o4511218344853504.ingest.us.sentry.io/4511218346950656",

  // Add optional integrations for additional features
  // Explicit (these are the defaults today): replays must never show decrypted values on screen
  integrations: [Sentry.replayIntegration({ maskAllText: true, maskAllInputs: true, blockAllMedia: true })],

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1,
  // Enable logs to be sent to Sentry
  enableLogs: true,

  // Define how likely Replay events are sampled.
  // This sets the sample rate to be 10%. You may want this to be 100% while
  // in development and sample at a lower rate in production
  replaysSessionSampleRate: 0.1,

  // Define how likely Replay events are sampled when an error occurs.
  replaysOnErrorSampleRate: 1.0,

  // Off: IPs, cookies (Clerk session token) and request bodies must not reach Sentry.
  // lib/sentry-scrub.ts also strips them from every event, as a second line of defense.
  sendDefaultPii: false,

  beforeSend: scrubSensitiveEvent,
  beforeSendTransaction: scrubSensitiveEvent,
  beforeBreadcrumb: scrubSensitiveBreadcrumb,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
