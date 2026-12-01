/**
 * The real HTTP adapter against a local OpenAI-compatible server created inside the test process.
 * No external network and no real model are involved.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createOpenAiCompatibleClient } from "../src/client.js";
import { JudgeError, type JudgeConfig } from "../src/types.js";

const KEY = "sk-test-DO-NOT-LEAK-12345";

interface Seen {
  method?: string;
  url?: string;
  headers: IncomingMessage["headers"];
  body: string;
}

let server: Server;
let base: string;
let seen: Seen[];
let handler: (req: IncomingMessage, res: ServerResponse, s: Seen) => void;

beforeEach(async () => {
  seen = [];
  handler = (_req, res) => res.end("{}");
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const s: Seen = { method: req.method, url: req.url, headers: req.headers, body };
      seen.push(s);
      handler(req, res, s);
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
});

const cfg = (over: Partial<JudgeConfig> = {}): JudgeConfig => ({
  baseUrl: base,
  model: "test-model",
  apiKey: KEY,
  timeoutMs: 2000,
  maxTokens: 80,
  ...over,
});
const req = { system: "SYS", user: "USER" };
const reply = (res: ServerResponse, content: unknown) => {
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ choices: [{ message: { content } }] }));
};

async function failure(p: Promise<unknown>): Promise<JudgeError> {
  try {
    await p;
  } catch (e) {
    return e as JudgeError;
  }
  throw new Error("expected the call to fail");
}

describe("request", () => {
  it("posts a deterministic chat-completions request with the bearer key", async () => {
    handler = (_r, res) => reply(res, '{"ok":1}');
    const out = await createOpenAiCompatibleClient(cfg()).complete(req);
    expect(out).toBe('{"ok":1}');
    const s = seen[0]!;
    expect(s.method).toBe("POST");
    expect(s.url).toBe("/v1/chat/completions");
    expect(s.headers["authorization"]).toBe(`Bearer ${KEY}`);
    expect(s.headers["content-type"]).toBe("application/json");
    const body = JSON.parse(s.body);
    expect(body).toMatchObject({ model: "test-model", temperature: 0, max_tokens: 80 });
    expect(body.messages).toEqual([
      { role: "system", content: "SYS" },
      { role: "user", content: "USER" },
    ]);
  });

  it("sends the configured max_tokens, so reasoning models can finish thinking", async () => {
    handler = (_r, res) => reply(res, '{"ok":1}');
    await createOpenAiCompatibleClient(cfg({ maxTokens: 1500 })).complete(req);
    expect(JSON.parse(seen[0]!.body)).toMatchObject({ max_tokens: 1500 });
  });
});

describe("error hygiene", () => {
  it("reports HTTP failures by status only, never the body, prompt or key", async () => {
    handler = (_r, res) => {
      res.statusCode = 401;
      res.end(`bad key ${KEY} for prompt USER`);
    };
    const e = await failure(createOpenAiCompatibleClient(cfg()).complete(req));
    expect(e).toBeInstanceOf(JudgeError);
    expect(e).toMatchObject({ kind: "http", status: 401 });
    expect(e.message).toBe("The judge endpoint returned HTTP 401.");
    expect(e.message + String(e.stack)).not.toContain(KEY);
  });

  it("flags invalid JSON and unexpected shapes as bad-response", async () => {
    handler = (_r, res) => res.end("not json");
    expect(await failure(createOpenAiCompatibleClient(cfg()).complete(req))).toMatchObject({ kind: "bad-response" });
    handler = (_r, res) => reply(res, 42);
    expect(await failure(createOpenAiCompatibleClient(cfg()).complete(req))).toMatchObject({ kind: "bad-response" });
    handler = (_r, res) => res.end(JSON.stringify({ choices: [] }));
    expect(await failure(createOpenAiCompatibleClient(cfg()).complete(req))).toMatchObject({ kind: "bad-response" });
  });
});

describe("network behaviour", () => {
  it("times out", async () => {
    handler = () => {
      /* never answer */
    };
    const e = await failure(createOpenAiCompatibleClient(cfg({ timeoutMs: 150 })).complete(req));
    expect(e).toMatchObject({ kind: "timeout" });
  });

  it("does not follow redirects, so the key can not be forwarded", async () => {
    handler = (r, res) => {
      if (r.url === "/v1/chat/completions") {
        res.statusCode = 302;
        res.setHeader("location", "/stolen");
        res.end();
      } else res.end("{}");
    };
    const e = await failure(createOpenAiCompatibleClient(cfg()).complete(req));
    expect(e).toMatchObject({ kind: "network" });
    expect(seen.map((s) => s.url)).toEqual(["/v1/chat/completions"]);
  });

  it("reports an unreachable endpoint as a network error", async () => {
    const e = await failure(createOpenAiCompatibleClient(cfg({ baseUrl: "http://127.0.0.1:1/v1" })).complete(req));
    expect(e).toMatchObject({ kind: "network" });
    expect(e.message).not.toContain(KEY);
  });
});
