import { isSameOriginRequest } from "../../lib/geminiProxy.js";
import { loadWorkspaceFromDb, saveWorkspaceToDb } from "../../lib/vutechDb.js";

export async function GET(request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const url = new URL(request.url);
  const email = url.searchParams.get("email") || "";
  const result = await loadWorkspaceFromDb(email);
  return Response.json(result.body, { status: result.status });
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  const result = await saveWorkspaceToDb(body);
  return Response.json(result.body, { status: result.status });
}
