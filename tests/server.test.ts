import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { brotliCompressSync, deflateSync, gzipSync } from "node:zlib";
import { openAIRequestToNormalized } from "../src/adapters/openaiCompatible";
import { config } from "../src/config";
import { parseModelTierOverride, startServer } from "../src/server";
import { HttpError, readJsonBody } from "../src/server/http";

describe("Server API Endpoints & Provider Specific Routing", () => {
  test("parseModelTierOverride parses provider prefixes and preserves nested model IDs", () => {
    expect(parseModelTierOverride(undefined)).toEqual({
      cleanModel: undefined,
    });

    expect(parseModelTierOverride("model-router-auto")).toEqual({
      cleanModel: undefined,
    });

    expect(parseModelTierOverride("groq")).toEqual({
      tier: "groq",
      cleanModel: undefined,
    });

    expect(parseModelTierOverride("groq/qwen/qwen3.8-27b")).toEqual({
      tier: "groq",
      cleanModel: "qwen/qwen3.8-27b",
    });

    expect(parseModelTierOverride("openrouter/anthropic/claude-sonnet-4")).toEqual({
      tier: "openrouter",
      cleanModel: "anthropic/claude-sonnet-4",
    });

    expect(parseModelTierOverride("local")).toEqual({
      tier: "local",
      cleanModel: undefined,
    });

    expect(parseModelTierOverride("local/qwen2.5-coder:7b")).toEqual({
      tier: "local",
      cleanModel: "qwen2.5-coder:7b",
    });

    expect(parseModelTierOverride("qwen-3.8-27b")).toEqual({
      tier: undefined,
      cleanModel: "qwen-3.8-27b",
    });
  });

  test("openAIRequestToNormalized sets clean override model or undefined when not provided", () => {
    const normalizedWithOverride = openAIRequestToNormalized(
      { messages: [{ role: "user", content: "hi" }] },
      "anthropic/claude-sonnet-4",
    );
    expect(normalizedWithOverride.model).toBe("anthropic/claude-sonnet-4");

    const normalizedWithoutOverride = openAIRequestToNormalized(
      { messages: [{ role: "user", content: "hi" }] },
      undefined,
    );
    expect(normalizedWithoutOverride.model).toBeUndefined();
  });
  const server = startServer(0);
  const baseUrl = `http://localhost:${server.port}`;

  test("GET /v1/models returns available models list with configuration state", async () => {
    const res = await fetch(`${baseUrl}/v1/models`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.object).toBe("list");
    expect(Array.isArray(json.data)).toBe(true);

    const modelIds = json.data.map((m: any) => m.id);
    expect(modelIds).toContain("model-router-auto");
    expect(modelIds).toContain("groq");
    expect(modelIds).toContain("cerebras");
    expect(modelIds).not.toContain("mistral");
    expect(modelIds).not.toContain("mistral-large-latest");

    const autoModel = json.data.find((m: any) => m.id === "model-router-auto");
    expect(autoModel.configured).toBe(true);
  });

  test("GET /status includes cache statistics", async () => {
    const res = await fetch(`${baseUrl}/status`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(json.tiers).toBeDefined();
    expect(json.cache).toMatchObject({
      entries: expect.any(Number),
      maxEntries: expect.any(Number),
      ttlMs: expect.any(Number),
    });
  });

  test("GET /v1/providers returns providers list with details", async () => {
    const res = await fetch(`${baseUrl}/v1/providers`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.object).toBe("list");
    expect(Array.isArray(json.data)).toBe(true);

    const providerIds = json.data.map((p: any) => p.id);
    expect(providerIds).toContain("groq");
    expect(providerIds).toContain("gemini");
    expect(providerIds).toContain("cerebras");

    const groqProvider = json.data.find((p: any) => p.id === "groq");
    expect(groqProvider.name).toBe("groq");
    expect(groqProvider).toHaveProperty("configured");
    expect(groqProvider).toHaveProperty("limits");
    expect(groqProvider).toHaveProperty("status");
  });

  test("POST /v1/providers/:provider/chat/completions returns error for unknown provider", async () => {
    const res = await fetch(`${baseUrl}/v1/providers/invalid-provider/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error.message).toContain("Unknown provider");
  });

  test("POST /v1/providers/:provider/messages returns error for unknown provider", async () => {
    const res = await fetch(`${baseUrl}/v1/providers/invalid-provider/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("Unknown provider");
  });

  test("POST /v1/providers/:provider/chat/completions routes to specific provider (e.g. unconfigured provider error)", async () => {
    const res = await fetch(`${baseUrl}/v1/providers/huggingface/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    // Since huggingface is unconfigured (or fails in test env without API key), it should return 502 (all tiers exhausted)
    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.error.type).toBe("all_tiers_exhausted");
  });

  test("x-router-provider header forces routing to specified provider", async () => {
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-router-provider": "huggingface",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.error.type).toBe("all_tiers_exhausted");
  });

  test("forceTier via endpoint bypasses deterministic policies", async () => {
    // Repeated prompt would normally trigger cache (deterministic policy), but forceTier skips deterministic policies
    const res = await fetch(`${baseUrl}/v1/providers/huggingface/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "deterministic test prompt" }],
      }),
    });
    expect(res.status).toBe(502);
  });

  test("responses carry a request id", async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  test("known paths return 405 with Allow and a format-specific error", async () => {
    const anthropic = await fetch(`${baseUrl}/v1/messages`, { method: "GET" });
    expect(anthropic.status).toBe(405);
    expect(anthropic.headers.get("allow")).toBe("POST");
    expect(await anthropic.json()).toEqual({ error: "method not allowed" });

    const openai = await fetch(`${baseUrl}/v1/models`, { method: "POST" });
    expect(openai.status).toBe(405);
    expect(openai.headers.get("allow")).toBe("GET");
    expect(await openai.json()).toEqual({
      error: { message: "method not allowed", type: "invalid_request_error" },
    });
  });

  test("invalid JSON keeps the existing per-protocol envelopes", async () => {
    const anthropic = await fetch(`${baseUrl}/v1/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });
    expect(anthropic.status).toBe(400);
    expect(await anthropic.json()).toEqual({ error: "invalid JSON body" });

    const openai = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });
    expect(openai.status).toBe(400);
    expect(await openai.json()).toEqual({
      error: { message: "Invalid JSON body", type: "invalid_request_error" },
    });
  });

  test("oversized bodies return 413 in the endpoint envelope", async () => {
    const original = config.maxRequestBodySize;
    config.maxRequestBodySize = 32;
    try {
      const res = await fetch(`${baseUrl}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: "x".repeat(100) }] }),
      });
      expect(res.status).toBe(413);
      expect(await res.json()).toEqual({
        error: { message: "request body too large", type: "invalid_request_error" },
      });

      const anthropic = await fetch(`${baseUrl}/v1/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: "x".repeat(100) }] }),
      });
      expect(anthropic.status).toBe(413);
      expect(await anthropic.json()).toEqual({ error: "request body too large" });
    } finally {
      config.maxRequestBodySize = original;
    }
  });
});

describe("HTTP body decoding", () => {
  const originalLimit = config.maxRequestBodySize;

  afterAll(() => {
    config.maxRequestBodySize = originalLimit;
  });

  function makeRequest(body: Uint8Array, encoding?: string): Request {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (encoding) headers["Content-Encoding"] = encoding;
    return new Request("http://localhost/v1/messages", {
      method: "POST",
      headers,
      body: body as BodyInit,
    });
  }

  test("accepts gzip, deflate and br payloads", async () => {
    config.maxRequestBodySize = 1_024;
    const payload = { ok: true, value: "hello" };
    const json = Buffer.from(JSON.stringify(payload));

    for (const [encoding, compressed] of [
      ["gzip", gzipSync(json)],
      ["deflate", deflateSync(json)],
      ["br", brotliCompressSync(json)],
    ] as const) {
      const decoded = await readJsonBody(makeRequest(compressed, encoding), "anthropic");
      expect(decoded).toEqual(payload);
    }
  });

  test("rejects decompressed bodies that exceed the cap", async () => {
    config.maxRequestBodySize = 256;
    const compressed = gzipSync(Buffer.from(JSON.stringify({ data: "x".repeat(100_000) })));
    expect(compressed.byteLength).toBeLessThan(config.maxRequestBodySize);

    let error: unknown;
    try {
      await readJsonBody(makeRequest(compressed, "gzip"), "anthropic");
    } catch (err) {
      error = err;
    }

    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(413);
  });

  test("rejects unknown content encodings", async () => {
    config.maxRequestBodySize = 1_024;
    let error: unknown;
    try {
      await readJsonBody(makeRequest(Buffer.from("{}"), "zip"), "anthropic");
    } catch (err) {
      error = err;
    }

    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(400);
  });
});

describe("CORS middleware", () => {
  const originalOrigin = config.corsOrigin;
  let server: ReturnType<typeof startServer>;
  let baseUrl: string;

  beforeAll(() => {
    config.corsOrigin = "https://example.com";
    server = startServer(0);
    baseUrl = `http://localhost:${server.port}`;
  });

  afterAll(() => {
    config.corsOrigin = originalOrigin;
    server.stop();
  });

  test("adds CORS headers to regular responses", async () => {
    const res = await fetch(`${baseUrl}/health`, {
      headers: { Origin: "https://example.com" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe("https://example.com");
    expect(res.headers.get("vary")).toBe("Origin");
  });

  test("answers preflight requests for known paths", async () => {
    const res = await fetch(`${baseUrl}/v1/messages`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://example.com",
        "Access-Control-Request-Method": "POST",
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
    expect(res.headers.get("access-control-allow-origin")).toBe("https://example.com");
  });
});
