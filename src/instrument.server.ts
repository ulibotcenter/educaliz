import * as Sentry from "@sentry/tanstackstart-react";
import { createPrivacySentryOptions, readDsn } from "./lib/sentry-privacy.ts";

/**
 * Server Sentry init. Loaded at process start in dev (`node --import`) and by
 * the Sentry Vite plugin when the Nitro server boots. An empty `SENTRY_DSN`
 * leaves the SDK disabled and does not throw.
 *
 * The `.ts` import extension is required so Node can preload this file.
 */
export function initServerSentry(): void {
  const dsn = readDsn(process.env["SENTRY_DSN"]);
  if (!dsn || Sentry.isInitialized()) return;

  const environment = process.env["VERCEL_ENV"] || process.env.NODE_ENV;
  Sentry.init({
    ...createPrivacySentryOptions(dsn),
    ...(environment ? { environment } : {}),
  });
}

initServerSentry();
