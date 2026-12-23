import { isSameOriginRequest } from "../../lib/geminiProxy.js";
import { handleClaudeSlideRequest } from "../../lib/claudeProxy.js";

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  const result = await handleClaudeSlideRequest(body);
  return Response.json(result.body, { status: result.status });
}
