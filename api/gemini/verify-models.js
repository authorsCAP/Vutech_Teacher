import { verifyGeminiModels } from "../../lib/geminiProxy.js";

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const result = await verifyGeminiModels(body?.apiKey);
  return Response.json(result.body, { status: result.status });
}
