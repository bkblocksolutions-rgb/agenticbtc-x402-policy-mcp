#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const API_URL = (process.env.AGENTICBTC_API_URL || "https://agenticbtc.io").replace(/\/$/, "");
const API_KEY = process.env.AGENTICBTC_API_KEY || "";

async function apiCall(path, body) {
  if (!API_KEY) throw new Error("AGENTICBTC_API_KEY is required");

  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": API_KEY,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`AgenticBTC returned non-JSON (HTTP ${response.status})`);
  }

  return { status: response.status, data };
}

function toolResult(status, data) {
  return {
    content: [{
      type: "text",
      text: JSON.stringify({ success: status === 200, ...data }, null, 2),
    }],
    isError: status !== 200,
  };
}

const challengeSchema = z.record(z.string(), z.any()).describe("Raw x402 v2 challenge JSON");

const server = new McpServer({
  name: "agenticbtc-x402-policy-no-funds",
  version: "0.1.0",
});

server.tool(
  "inspect_x402_challenge",
  "Normalize a supplied x402 v2 challenge without fetching the seller URL or taking an execution action",
  {
    challenge: challengeSchema,
    route_url: z.string().url().describe("Exact HTTPS seller route associated with the challenge"),
  },
  async ({ challenge, route_url }) => {
    const result = await apiCall("/api/v1/x402/v2/inspect", {
      challenge,
      routeUrl: route_url,
    });
    return toolResult(result.status, result.data);
  },
);

server.tool(
  "check_x402_policy",
  "Apply strict Base USDC buyer policy to a supplied x402 v2 challenge and write a no-funds decision receipt",
  {
    challenge: challengeSchema,
    route_url: z.string().url().describe("Exact HTTPS seller route associated with the challenge"),
    seller_id: z.string().min(1).describe("Stable seller or tool identifier"),
    allowed_route_urls: z.array(z.string().url()).min(1).describe("Exact HTTPS routes allowed by policy"),
    allowed_pay_to: z.array(z.string()).min(1).describe("Allowed Base EVM seller addresses"),
    allowed_seller_ids: z.array(z.string()).min(1).describe("Allowed seller or tool identifiers"),
    max_payment_atomic: z.union([z.string(), z.number().int().positive()]).describe("Maximum USDC amount in 6-decimal atomic units"),
  },
  async (input) => {
    const result = await apiCall("/api/v1/x402/v2/policy-check", {
      challenge: input.challenge,
      routeUrl: input.route_url,
      sellerId: input.seller_id,
      policy: {
        allowedRouteUrls: input.allowed_route_urls,
        allowedPayTo: input.allowed_pay_to,
        allowedSellerIds: input.allowed_seller_ids,
        maxPaymentAtomic: String(input.max_payment_atomic),
      },
    });
    return toolResult(result.status, result.data);
  },
);

await server.connect(new StdioServerTransport());
