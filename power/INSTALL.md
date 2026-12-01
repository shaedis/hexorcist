# Installing the Hexorcist Power

**Status: the MCP server package `@hexorcist/mcp-server@0.1.0` is not published to npm yet.** The Power's
`mcp.json` runs `npx -y @hexorcist/mcp-server@0.1.0`, so as shipped the server does not start. Until the package
is published, the Power needs a local build.

Publishing is a deliberate later step (it is hard to undo). It waits until the judge work is settled and the
project is ready for outside users.

## Run it from a local build

```bash
git clone <repository URL> hexorcist   # the repository must be public for others to clone it
cd hexorcist
pnpm install
pnpm build
```

Then register the built server with Kiro in place of the `npx` entry. Use the absolute path of your checkout:

```json
{
  "mcpServers": {
    "hexorcist": {
      "command": "node",
      "args": ["/absolute/path/to/hexorcist/packages/mcp-server/dist/server.js"]
    }
  }
}
```

Check it from the same checkout: `pnpm --filter @hexorcist/mcp-server start` should wait for a client on stdio.

## Why not point the Power at a local path

A path inside the Power's own `mcp.json` would work on one machine and break for everyone else who installs it.
So the shipped file keeps the pinned package name, and this note says what is missing.

## When the package is published

Nothing else changes: the pinned `mcp.json` starts working, and this file can be removed.
