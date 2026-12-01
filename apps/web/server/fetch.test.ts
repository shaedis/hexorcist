import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchRepoFiles } from "./fetch.js";
import { LIMITS } from "./github-url.js";

/** Mock GitHub: a tree listing plus raw file contents. No network. */
export function mockGithub(
  tree: { path: string; size: number }[],
  contents: Record<string, string | "FAIL">,
  opts: { truncated?: boolean } = {},
) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      calls.push(input);
      if (input.includes("/git/trees/")) {
        return new Response(
          JSON.stringify({ truncated: opts.truncated ?? false, tree: tree.map((t) => ({ ...t, type: "blob" })) }),
          { status: 200 },
        );
      }
      const path = decodeURIComponent(input.split("/contents/")[1]!.split("?")[0]!);
      const body = contents[path];
      if (body === undefined || body === "FAIL") return new Response("boom", { status: 500 });
      return new Response(body, { status: 200 });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

const target = { owner: "o", repo: "r", subpath: "" };

describe("byte-accurate size limit (R2)", () => {
  // "é" is 2 bytes in UTF-8 and 1 character.
  const justOverByBytes = "é".repeat(LIMITS.maxFileBytes / 2 + 1);
  const underByBytes = "é".repeat(LIMITS.maxFileBytes / 2 - 1);

  it("skips a file that is over the limit in bytes but under it in characters", async () => {
    expect(justOverByBytes.length).toBeLessThan(LIMITS.maxFileBytes);
    mockGithub([{ path: "POWER.md", size: 100 }], { "POWER.md": justOverByBytes });
    const out = await fetchRepoFiles(target);
    expect(out.files).toEqual([]);
    expect(out.unscanned).toContainEqual({ path: "POWER.md", reason: "oversized" });
  });

  it("keeps a multi-byte file that is under the limit in bytes", async () => {
    mockGithub([{ path: "POWER.md", size: 100 }], { "POWER.md": underByBytes });
    const out = await fetchRepoFiles(target);
    expect(out.files.map((f) => f.path)).toEqual(["POWER.md"]);
    expect(out.unscanned).toEqual([]);
  });
});
