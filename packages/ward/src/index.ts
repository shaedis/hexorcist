import { fileURLToPath } from "node:url";

export * from "./guard.js";
export * from "./install.js";

/** Absolute path of the compiled PreToolUse guard script. */
export const guardScriptPath: string = fileURLToPath(new URL("./pre-tool-use.js", import.meta.url));
