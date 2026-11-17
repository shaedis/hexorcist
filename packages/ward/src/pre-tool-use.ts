#!/usr/bin/env node
/**
 * Ward PreToolUse entry point. Kiro runs this as a command hook and pipes the event JSON to stdin.
 * Exit 0 allows the call. Exit 2 blocks it and the stderr text is returned to the model.
 * (docs/kiro-hook-payload.md)
 */
import { homedir } from "node:os";
import { evaluateRaw } from "./guard.js";

const MAX_BYTES = 16 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

function readStdin(): Promise<{ text?: string; overflow: boolean }> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let done = false;
    const finish = (r: { text?: string; overflow: boolean }) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(r);
    };
    const timer = setTimeout(() => finish({ overflow: false }), TIMEOUT_MS);
    process.stdin.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BYTES) finish({ overflow: true });
      else chunks.push(c);
    });
    process.stdin.on("end", () => finish({ text: Buffer.concat(chunks).toString("utf8"), overflow: false }));
    process.stdin.on("error", () => finish({ overflow: false }));
  });
}

const input = await readStdin();
const result = evaluateRaw(input.text, {
  home: homedir(),
  strict: process.env["HEXORCIST_WARD_STRICT"] === "1",
  overflow: input.overflow,
});
if (result.stderr) process.stderr.write(result.stderr + "\n");
process.exit(result.code);
