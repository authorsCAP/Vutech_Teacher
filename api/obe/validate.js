import { isSameOriginRequest } from "../../lib/geminiProxy.js";
import { runServerObeValidation } from "../../lib/obeServerValidate.js";

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  const result = runServerObeValidation(body);
  return Response.json(result.body, { status: result.status });
}
