import { synthesizeGeminiTts } from "../../lib/geminiProxy.js";

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const result = await synthesizeGeminiTts(body);
  return Response.json(result.body, { status: result.status });
}
