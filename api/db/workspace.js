import { isSameOriginRequest } from "../../lib/geminiProxy.js";
import { requireWorkspaceSession } from "../../lib/authEngine.js";
import { loadWorkspaceFromDb, saveWorkspaceToDb } from "../../lib/vutechDb.js";

export async function GET(request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const cookieHeader = request.headers.get("cookie") || "";
  const auth = await requireWorkspaceSession(cookieHeader);
  if (!auth.ok) {
    return Response.json(auth.body, { status: auth.status });
  }
  if (!auth.configured) {
    return Response.json({
      configured: false,
      connected: false,
      exists: false,
      data: null,
    });
  }
  // Luôn lấy đúng email từ phiên đã xác thực ở Server (không tin query client)
  const result = await loadWorkspaceFromDb(auth.user.email);
  return Response.json(result.body, { status: result.status });
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const cookieHeader = request.headers.get("cookie") || "";
  const auth = await requireWorkspaceSession(cookieHeader);
  if (!auth.ok) {
    return Response.json(auth.body, { status: auth.status });
  }
  if (!auth.configured) {
    return Response.json({
      configured: false,
      connected: false,
      saved: false,
    });
  }
  const body = await request.json().catch(() => ({}));
  // Ép ghi dữ liệu vào đúng tài khoản đang đăng nhập
  const result = await saveWorkspaceToDb({
    user: auth.user,
    data: body?.data,
  });
  return Response.json(result.body, { status: result.status });
}
