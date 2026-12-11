import type { ErrorEvent, Event, SpanJSON, StreamedSpanJSON, TransactionEvent } from "@sentry/core";

/** Performance traces: 10% of transactions. Errors stay at the SDK default (100%). */
export const SENTRY_TRACES_SAMPLE_RATE = 0.1;

const SENSITIVE_KEY =
  /(authorization|proxy-authorization|cookie|set-cookie|x-api-key|x-auth|x-csrf|x-xsrf|password|passwd|secret|token|session|credential|api[-_]?key)/i;

const USER_OR_IP_KEY =
  /(^user(\.|$)|username|e-?mail|ip_address|remote_addr|x-forwarded-for|x-real-ip|true-client-ip|cf-connecting-ip|fastly-client-ip|^forwarded$|client_ip)/i;

const BODY_KEY =
  /(^data$|^body$|request[_-]?body|response[_-]?body|http\.request\.body|http\.response\.body)/i;

const DB_PARAMETER_KEY = /db\.(query\.parameter|statement\.parameters|operation\.parameter)/i;

const URL_ATTRIBUTE_KEYS = new Set(["url", "url.full", "http.url", "http.target", "http.route"]);

/**
 * Blank or missing DSNs disable Sentry. Callers must skip `Sentry.init` in that case
 * so the SDK never warns or throws.
 */
export function readDsn(value: string | undefined | null): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function createPrivacySentryOptions(dsn: string) {
  return {
    dsn,
    sendDefaultPii: false as const,
    tracesSampleRate: SENTRY_TRACES_SAMPLE_RATE,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [] as Array<
        "incomingRequest" | "outgoingRequest" | "incomingResponse" | "outgoingResponse"
      >,
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      graphQL: { document: false, variables: false },
      queues: false,
    },
    beforeSend(event: ErrorEvent) {
      return scrubSentryEvent(event);
    },
    beforeSendTransaction(event: TransactionEvent) {
      return scrubSentryEvent(event);
    },
    beforeSendSpan(span: StreamedSpanJSON) {
      return scrubSentrySpan(span);
    },
  };
}

export function scrubSentryEvent<T extends Event>(event: T): T {
  delete event.user;

  const contexts = asRecord(event.contexts);
  if (contexts) {
    delete contexts.user;
    delete contexts.profile;
  }

  if (event.tags) {
    stripMatchingKeys(event.tags, (key) => USER_OR_IP_KEY.test(key) || SENSITIVE_KEY.test(key));
  }

  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    delete event.request.query_string;
    if (typeof event.request.url === "string") {
      event.request.url = stripUrlSecrets(event.request.url);
    }
    stripMatchingKeys(event.request.headers, isSensitiveHeader);
    stripMatchingKeys(
      event.request.env,
      (key) => SENSITIVE_KEY.test(key) || USER_OR_IP_KEY.test(key),
    );
  }

  if (event.extra) {
    scrubLooseRecord(event.extra);
  }

  if (event.breadcrumbs) {
    for (const crumb of event.breadcrumbs) {
      const data = asRecord(crumb.data);
      if (!data) continue;
      scrubLooseRecord(data);
      if (typeof data.url === "string") data.url = stripUrlSecrets(data.url);
    }
  }

  if (event.spans) {
    for (const span of event.spans) scrubLegacySpan(span);
  }

  return event;
}

export function scrubSentrySpan<T extends StreamedSpanJSON>(span: T): T {
  scrubAttributeBag(span.attributes);
  return span;
}

function scrubLegacySpan(span: SpanJSON): void {
  scrubAttributeBag(span.data);
}

function scrubLooseRecord(record: Record<string, unknown>): void {
  stripMatchingKeys(
    record,
    (key) => SENSITIVE_KEY.test(key) || USER_OR_IP_KEY.test(key) || BODY_KEY.test(key),
  );
  const headers = asRecord(record.headers);
  if (headers) stripMatchingKeys(headers, isSensitiveHeader);
  const request = asRecord(record.request);
  if (request) {
    delete request.cookies;
    delete request.data;
    delete request.body;
    delete request.query_string;
    if (typeof request.url === "string") request.url = stripUrlSecrets(request.url);
    stripMatchingKeys(asRecord(request.headers), isSensitiveHeader);
  }
}

function scrubAttributeBag(bag: object | undefined): void {
  if (!bag) return;
  const record = bag as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (
      SENSITIVE_KEY.test(key) ||
      USER_OR_IP_KEY.test(key) ||
      BODY_KEY.test(key) ||
      DB_PARAMETER_KEY.test(key)
    ) {
      delete record[key];
      continue;
    }
    if (!URL_ATTRIBUTE_KEYS.has(key)) continue;
    const value = record[key];
    if (typeof value === "string") {
      record[key] = stripUrlSecrets(value);
      continue;
    }
    const wrapped = asRecord(value);
    if (wrapped && typeof wrapped.value === "string") {
      wrapped.value = stripUrlSecrets(wrapped.value);
    }
  }
}

function isSensitiveHeader(name: string): boolean {
  return SENSITIVE_KEY.test(name) || USER_OR_IP_KEY.test(name);
}

function stripMatchingKeys(record: object | undefined, drop: (key: string) => boolean): void {
  if (!record) return;
  const bag = record as Record<string, unknown>;
  for (const key of Object.keys(bag)) {
    if (drop(key)) delete bag[key];
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

/** Drop query strings and fragments. They can carry auth codes or student identifiers. */
export function stripUrlSecrets(value: string): string {
  const hash = value.indexOf("#");
  const withoutHash = hash === -1 ? value : value.slice(0, hash);
  const query = withoutHash.indexOf("?");
  return query === -1 ? withoutHash : withoutHash.slice(0, query);
}
