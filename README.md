# AgenticBTC x402 Policy MCP — No-Funds Pilot

This standalone MCP server exposes exactly two tools:

- `inspect_x402_challenge`
- `check_x402_policy`

It delegates only to AgenticBTC's authenticated x402 inspection and policy-decision endpoints. The package contains no execution tools or external-service integrations.

## Run locally

```bash
npm install
AGENTICBTC_API_URL=https://agenticbtc.io \
AGENTICBTC_API_KEY=<sandbox-api-key> \
npm start
```

Example MCP configuration:

```json
{
  "mcpServers": {
    "agenticbtc-agenttoll-no-funds": {
      "command": "node",
      "args": ["/absolute/path/to/minimal-no-funds-mcp/src/server.js"],
      "env": {
        "AGENTICBTC_API_URL": "https://agenticbtc.io",
        "AGENTICBTC_API_KEY": "<sandbox-api-key>"
      }
    }
  }
}
```

Run `npm test` to verify the MCP registry and the only two reachable API paths.
