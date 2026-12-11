import assert from "node:assert/strict";
import test from "node:test";
import type { ErrorEvent, StreamedSpanJSON } from "@sentry/core";
import { readDsn, scrubSentryEvent, scrubSentrySpan, stripUrlSecrets } from "./sentry-privacy.ts";

test("readDsn treats empty values as disabled", () => {
  assert.equal(readDsn(undefined), undefined);
  assert.equal(readDsn(null), undefined);
  assert.equal(readDsn(""), undefined);
  assert.equal(readDsn("   "), undefined);
  assert.equal(
    readDsn(" https://example.ingest.sentry.io/1 "),
    "https://example.ingest.sentry.io/1",
  );
});

test("stripUrlSecrets removes query and hash", () => {
  assert.equal(stripUrlSecrets("/play?token=abc#x"), "/play");
  assert.equal(
    stripUrlSecrets("https://app.example/login?code=secret"),
    "https://app.example/login",
  );
  assert.equal(stripUrlSecrets("/safe"), "/safe");
});

test("scrubSentryEvent strips user, cookies, auth headers, and request bodies", () => {
  const event = {
    message: "route failed",
    user: { id: "child-1", email: "kid@example.com", ip_address: "203.0.113.8" },
    tags: { email: "kid@example.com", route: "/play" },
    request: {
      url: "https://app.example/api/auth?code=secret",
      method: "POST",
      cookies: { session: "raw-session" },
      data: { answer: "42", name: "Ana" },
      query_string: "code=secret",
      headers: {
        Accept: "application/json",
        Authorization: "Bearer secret",
        Cookie: "session=raw-session",
        "X-Api-Key": "key",
        "X-Forwarded-For": "203.0.113.8",
      },
      env: { HTTP_COOKIE: "session=raw", REMOTE_ADDR: "203.0.113.8", NODE_ENV: "production" },
    },
    breadcrumbs: [
      {
        category: "fetch",
        data: {
          url: "https://app.example/save?token=abc",
          method: "POST",
          body: { score: 10 },
          headers: { authorization: "Bearer secret", accept: "application/json" },
        },
      },
    ],
    extra: { requestBody: { name: "Ana" }, note: "kept" },
    contexts: { user: { id: "child-1" }, os: { name: "Linux" } },
  } as unknown as ErrorEvent;

  const scrubbed = scrubSentryEvent(event);

  assert.equal(scrubbed.user, undefined);
  assert.equal(scrubbed.message, "route failed");
  assert.equal(scrubbed.tags?.route, "/play");
  assert.equal(scrubbed.tags?.email, undefined);
  assert.equal(scrubbed.request?.method, "POST");
  assert.equal(scrubbed.request?.url, "https://app.example/api/auth");
  assert.equal(scrubbed.request?.cookies, undefined);
  assert.equal(scrubbed.request?.data, undefined);
  assert.equal(scrubbed.request?.query_string, undefined);
  assert.equal(scrubbed.request?.headers?.Accept, "application/json");
  assert.equal(scrubbed.request?.headers?.Authorization, undefined);
  assert.equal(scrubbed.request?.headers?.Cookie, undefined);
  assert.equal(scrubbed.request?.headers?.["X-Api-Key"], undefined);
  assert.equal(scrubbed.request?.headers?.["X-Forwarded-For"], undefined);
  assert.equal(scrubbed.request?.env?.NODE_ENV, "production");
  assert.equal(scrubbed.request?.env?.HTTP_COOKIE, undefined);
  assert.equal(scrubbed.request?.env?.REMOTE_ADDR, undefined);
  assert.equal(scrubbed.breadcrumbs?.[0]?.data?.url, "https://app.example/save");
  assert.equal(scrubbed.breadcrumbs?.[0]?.data?.body, undefined);
  assert.equal(scrubbed.breadcrumbs?.[0]?.data?.method, "POST");
  const crumbHeaders = scrubbed.breadcrumbs?.[0]?.data?.headers as Record<string, string>;
  assert.equal(crumbHeaders.authorization, undefined);
  assert.equal(crumbHeaders.accept, "application/json");
  assert.equal(scrubbed.extra?.requestBody, undefined);
  assert.equal(scrubbed.extra?.note, "kept");
  assert.equal(scrubbed.contexts?.user, undefined);
  assert.deepEqual(scrubbed.contexts?.os, { name: "Linux" });
});

test("scrubSentrySpan strips bodies, cookies, db parameters, and query strings", () => {
  const span = {
    trace_id: "abc",
    span_id: "def",
    name: "POST /api/answer",
    start_timestamp: 1,
    status: "ok",
    is_segment: true,
    attributes: {
      "http.request.method": "POST",
      "http.request.body": '{"name":"Ana"}',
      "http.request.header.cookie": "session=raw",
      "http.request.header.accept": "application/json",
      "db.query.parameter.0": "ana",
      "db.query.text": "select 1",
      "url.full": "https://app.example/play?student=ana",
      "user.email": "kid@example.com",
    },
  } as StreamedSpanJSON;

  const scrubbed = scrubSentrySpan(span);
  assert.equal(scrubbed.attributes["http.request.method"], "POST");
  assert.equal(scrubbed.attributes["http.request.header.accept"], "application/json");
  assert.equal(scrubbed.attributes["db.query.text"], "select 1");
  assert.equal(scrubbed.attributes["url.full"], "https://app.example/play");
  assert.equal(scrubbed.attributes["http.request.body"], undefined);
  assert.equal(scrubbed.attributes["http.request.header.cookie"], undefined);
  assert.equal(scrubbed.attributes["db.query.parameter.0"], undefined);
  assert.equal(scrubbed.attributes["user.email"], undefined);
  assert.equal(scrubbed.name, "POST /api/answer");
});

test("server init with an empty DSN does not throw", async () => {
  process.env.SENTRY_DSN = "  ";
  const mod = await import("../instrument.server.ts");
  assert.doesNotThrow(() => mod.initServerSentry());
  assert.equal(mod.initServerSentry(), undefined);
});
