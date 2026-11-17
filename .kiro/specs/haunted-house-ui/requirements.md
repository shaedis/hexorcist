# Requirements — haunted-house-ui

## Goal
Render a scan report as a haunted house: one room per kind of file, one ghost per finding,
with a "boring mode" that shows the same facts as a plain report.

## Requirements
1. Six fixed rooms, always shown, in a stable order: hooks, steering, AGENTS.md, Power manifest,
   specs, MCP config. A room with no findings says so.
2. Each room shows its ghost count and its highest severity **as text**. Colour, shape and
   emoji are never the only carrier of meaning.
3. Rooms are real buttons (keyboard and screen-reader operable) with `aria-pressed`. Selecting a
   room lists its findings below the house using the same finding list as boring mode.
4. Ghost artwork is original inline SVG, decorative (`aria-hidden`), recorded in docs/CREDITS.md.
5. Animation is subtle and disabled under `prefers-reduced-motion`.
6. Boring mode hides the house and shows the plain grouped report. It keeps every fact.
7. A "Try the sample" action builds a report by running the real scanner in the browser on
   embedded inert files, so the house can be demoed without network access.
8. WCAG AA contrast for text and focus indicators.

## Out of scope
- Scanning a local workspace from the browser (needs a file API).
- Fancy animation (cut list item).
