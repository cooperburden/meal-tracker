import { timingSafeEqual } from "node:crypto";
import { TOOLS, ToolInputError } from "@/lib/mcp/tools";

// MCP server (Streamable HTTP transport, stateless, JSON responses) so Claude
// can log meals by chat. Add it in Claude as a custom connector with the URL
//   https://<your-site>/api/mcp/<MCP_SECRET>
// The secret in the path is the only credential, so treat the URL like a
// password. If MCP_SECRET isn't set, the endpoint doesn't exist.

export const maxDuration = 30;

const SUPPORTED_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const SERVER_INFO = { name: "meal-tracker", title: "Meal Tracker", version: "1.0.0" };
const INSTRUCTIONS =
  "Logs Cooper and Tia's restaurant meals to their meal tracker map. To log a meal: search_restaurant, make " +
  "sure the location is the one the user means, then log_meal. Never guess a location: if more than one could " +
  "match, or a chain was named without an area, ask the user which one and list the addresses. If the " +
  "restaurant isn't on Google Maps, search the web for its address, confirm it with the user, then log it by " +
  "restaurant_name + address. Ask who ate, who paid (when both ate) and what each person had if the user " +
  "didn't say.";

type JsonRpcId = string | number | null;
interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  method: string;
  params?: Record<string, unknown>;
}

function secretMatches(given: string): boolean {
  const expected = process.env.MCP_SECRET;
  if (!expected || expected.length < 16) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const result = (id: JsonRpcId, value: unknown) => ({ jsonrpc: "2.0", id, result: value });
const error = (id: JsonRpcId, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });

async function handle(message: JsonRpcRequest) {
  const id = message.id ?? null;
  switch (message.method) {
    case "initialize": {
      const requested = message.params?.protocolVersion;
      const protocolVersion =
        typeof requested === "string" && SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
          ? requested
          : SUPPORTED_PROTOCOL_VERSIONS[0];
      return result(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return result(id, {});
    case "tools/list":
      return result(id, {
        tools: TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({
          name,
          title,
          description,
          inputSchema,
          annotations,
        })),
      });
    case "tools/call": {
      const name = message.params?.name;
      const tool = TOOLS.find((t) => t.name === name);
      if (!tool) return error(id, -32602, `Unknown tool: ${String(name)}`);
      const args = (message.params?.arguments ?? {}) as Record<string, unknown>;
      try {
        const output = await tool.run(args);
        return result(id, {
          content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
          structuredContent: output,
          isError: false,
        });
      } catch (err) {
        // Input problems go back to Claude so it can fix the call; anything
        // else is logged and reported generically.
        const text =
          err instanceof ToolInputError ? err.message : "Something went wrong on the server. Try again.";
        if (!(err instanceof ToolInputError)) console.error(`MCP tool ${tool.name} failed`, err);
        return result(id, { content: [{ type: "text", text }], isError: true });
      }
    }
    default:
      return error(id, -32601, `Method not found: ${message.method}`);
  }
}

export async function POST(request: Request, ctx: RouteContext<"/api/mcp/[secret]">) {
  const { secret } = await ctx.params;
  if (!secretMatches(secret)) return new Response("Not found", { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(error(null, -32700, "Parse error"), { status: 400 });
  }

  const messages = (Array.isArray(body) ? body : [body]) as JsonRpcRequest[];
  if (messages.some((m) => !m || typeof m !== "object" || typeof m.method !== "string")) {
    // Not requests (e.g. stray responses from the client): nothing to answer.
    return new Response(null, { status: 202 });
  }

  // Notifications (no id) get no reply.
  const requests = messages.filter((m) => m.id !== undefined && m.id !== null);
  if (requests.length === 0) return new Response(null, { status: 202 });

  const replies = await Promise.all(requests.map(handle));
  return Response.json(Array.isArray(body) ? replies : replies[0]);
}

// Stateless server: no server-to-client stream and no sessions to end.
export async function GET(_request: Request, ctx: RouteContext<"/api/mcp/[secret]">) {
  const { secret } = await ctx.params;
  if (!secretMatches(secret)) return new Response("Not found", { status: 404 });
  return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
}

export const DELETE = GET;
