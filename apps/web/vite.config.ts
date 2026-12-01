// Load environment variables from .env
import "./server/load-env.js";

import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";
import { handleSeance } from "./server/seance-handler.js";
import { clientKey, trustProxyFromEnv } from "./server/rate-limit.js";


/** Dev/preview middleware exposing POST /api/seance. */
function seanceApi(): Plugin {
  const install = (server: { middlewares: { use: (path: string, fn: never) => void } }) => {
    server.middlewares.use("/api/seance", (async (req: IncomingMessage, res: ServerResponse) => {
      if (req.method !== "POST") {
        res.statusCode = 405;
        res.end();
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
      const client = clientKey(req.socket.remoteAddress, req.headers["x-forwarded-for"], trustProxyFromEnv());
      const out = await handleSeance(url, client);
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
