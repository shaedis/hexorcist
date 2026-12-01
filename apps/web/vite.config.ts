// Load environment variables from .env
import "./server/load-env.js";

import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";
import { handleSeance } from "./server/seance-handler.js";
import { RateLimiter } from "./server/rate-limit.js";

const limiter = new RateLimiter(10, 60_000);

/** Dev/preview middleware exposing POST /api/seance. */
function seanceApi(): Plugin {
  const install = (server: { middlewares: { use: (path: string, fn: never) => void } }) => {
    server.middlewares.use("/api/seance", (async (req: IncomingMessage, res: ServerResponse) => {
      if (req.method !== "POST") {
        res.statusCode = 405;
        res.end();
        return;
      }
      // Per-client limit. In Lambda, use API Gateway throttling instead.
      // Behind a local reverse proxy every request comes from loopback; trust the proxy's
      // X-Forwarded-For only then (the proxy must overwrite it, not append).
      const peer = req.socket.remoteAddress ?? "unknown";
      const forwarded = req.headers["x-forwarded-for"];
      const isLoopback = peer === "127.0.0.1" || peer === "::1" || peer === "::ffff:127.0.0.1";
      const client = isLoopback && typeof forwarded === "string" ? forwarded.split(",")[0]!.trim().slice(0, 64) : peer;
      if (!limiter.allow(client)) {
        res.statusCode = 429;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "Too many requests. Try again in a minute." }));
        return;
      }
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 2000) {
          res.statusCode = 413;
          res.end();
          return;
        }
      }
      let url: unknown;
      try {
        url = (JSON.parse(raw) as { url?: unknown }).url;
      } catch {
        url = undefined;
      }
      const out = await handleSeance(url);
      res.statusCode = out.status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(out.body));
    }) as never);
  };
  return {
    name: "hexorcist-seance-api",
    configureServer: install,
    configurePreviewServer: install,
  };
}

export default defineConfig({
  plugins: [react(), seanceApi()],
});
