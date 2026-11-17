import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HauntedHouse } from "./components/HauntedHouse.js";
import { BORING, SPOOKY } from "./copy.js";
import { summarizeRooms } from "./house.js";
import { sampleReport } from "./sample.js";

const noop = () => {};

function render(boringCopy: boolean, selected: "hook" | "mcp" = "hook") {
  const rooms = summarizeRooms(sampleReport().report.findings);
  return renderToStaticMarkup(
    <HauntedHouse rooms={rooms} selected={selected} onSelect={noop} copy={boringCopy ? BORING : SPOOKY} />,
  );
}

describe("HauntedHouse markup", () => {
  const html = render(false);

  it("renders one real button per room with aria-pressed", () => {
    expect(html.match(/<button /g)).toHaveLength(6);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(5);
    expect(html).toContain('type="button"');
  });

  it("states ghost count and highest severity as text, not only as artwork", () => {
    expect(html).toContain("The Hook Cellar");
    expect(html).toMatch(/\d+ ghosts?/);
    expect(html).toContain("Strongest ghost: critical");
  });

  it("hides the decorative artwork from assistive technology", () => {
    const svgs = html.match(/<svg /g) ?? [];
    const hidden = html.match(/<svg [^>]*aria-hidden="true"/g) ?? [];
    expect(svgs.length).toBeGreaterThan(0);
    expect(hidden).toHaveLength(svgs.length);
  });

  it("marks the selected room", () => {
    const mcp = render(false, "mcp");
    const pressed = mcp.split("<button ").find((b) => b.includes('aria-pressed="true"')) ?? "";
    expect(pressed).toContain("The MCP Conservatory");
  });

  it("uses a non-colour border cue that differs between severities", () => {
    expect(html).toContain("border-style:double");
    expect(html).toContain("border-style:dashed");
  });

  it("uses plain wording with the boring copy", () => {
    const plain = render(true);
    const visible = plain.replace(/<[^>]*>/g, " ");
    expect(visible).toContain("Highest severity: critical");
    expect(visible).not.toMatch(/ghost/i);
  });
});
