import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const requests = [];
let api;
let client;
let transport;

before(async () => {
  api = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => { raw += chunk; });
    request.on("end", () => {
      requests.push({
        method: request.method,
        url: request.url,
        apiKey: request.headers["x-api-key"],
        body: JSON.parse(raw),
      });
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ decision: "allowed", settlementAttempted: false, fundsMoved: false }));
    });
  });
  await new Promise((resolve) => api.listen(0, "127.0.0.1", resolve));

  transport = new StdioClientTransport({
    command: process.execPath,
    args: [new URL("../src/server.js", import.meta.url).pathname],
    env: {
      ...process.env,
      AGENTICBTC_API_URL: `http://127.0.0.1:${api.address().port}`,
      AGENTICBTC_API_KEY: "test-key",
    },
  });
  client = new Client({ name: "contract-test", version: "1.0.0" });
  await client.connect(transport);
});

after(async () => {
  await client?.close();
  await new Promise((resolve) => api?.close(resolve));
});

test("exposes exactly the two no-funds tools", async () => {
  const result = await client.listTools();
  assert.deepEqual(result.tools.map((tool) => tool.name).sort(), [
    "check_x402_policy",
    "inspect_x402_challenge",
  ]);
});

test("rejects a broad payment tool as unknown without an API request", async () => {
  const requestCount = requests.length;
  const result = await client.callTool({
    name: "send_payment",
    arguments: { amount: "1" },
  });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /not found/i);
  assert.equal(requests.length, requestCount);
});

test("inspection can only call the inspection endpoint", async () => {
  const result = await client.callTool({
    name: "inspect_x402_challenge",
    arguments: {
      challenge: { x402Version: 2 },
      route_url: "https://agenttoll.dev/paid/mcp/approval-pack",
    },
  });
  assert.equal(result.isError, false);
  assert.equal(requests.at(-1).url, "/api/v1/x402/v2/inspect");
  assert.equal(requests.at(-1).apiKey, "test-key");
});

test("policy check can only call the no-funds policy endpoint", async () => {
  const result = await client.callTool({
    name: "check_x402_policy",
    arguments: {
      challenge: { x402Version: 2 },
      route_url: "https://agenttoll.dev/paid/mcp/approval-pack",
      seller_id: "agenttoll:mcp_approval_pack",
      allowed_route_urls: ["https://agenttoll.dev/paid/mcp/approval-pack"],
      allowed_pay_to: ["0x62a0D3d9DF0dE8804983009949c714EaeAFd87F1"],
      allowed_seller_ids: ["agenttoll:mcp_approval_pack"],
      max_payment_atomic: "50000",
    },
  });
  assert.equal(result.isError, false);
  assert.equal(requests.at(-1).url, "/api/v1/x402/v2/policy-check");
  assert.equal(requests.at(-1).body.policy.maxPaymentAtomic, "50000");
});
