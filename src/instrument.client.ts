import * as Sentry from "@sentry/tanstackstart-react";
import { createPrivacySentryOptions, readDsn } from "@/lib/sentry-privacy";

/**
 * Browser Sentry init. Session Replay is intentionally omitted: this app may be
 * used by children. An empty `VITE_SENTRY_DSN` leaves the SDK disabled.
 */
export function initClientSentry(): void {
  const dsn = readClientDsn();
  if (!dsn || Sentry.isInitialized()) return;

  Sentry.init({
    ...createPrivacySentryOptions(dsn),
    environment: import.meta.env.MODE,
  });
}

function readClientDsn(): string | undefined {
  const env = import.meta.env;
  if (!env || typeof env.VITE_SENTRY_DSN !== "string") return undefined;
  return readDsn(env.VITE_SENTRY_DSN);
}
