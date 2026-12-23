import { isSameOriginRequest } from "../lib/geminiProxy.js";
import {
  changeLecturerPassword,
  extractClientIp,
  getAuthenticatedLecturer,
  isHttpsRequest,
  loginLecturerAccount,
  logoutLecturerSession,
  registerLecturerAccount,
} from "../lib/authEngine.js";

function jsonWithCookie(result) {
  const headers = { "Content-Type": "application/json; charset=utf-8" };
  if (result.cookie) {
    headers["Set-Cookie"] = result.cookie;
  }
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers,
  });
}

export async function GET(request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const cookieHeader = request.headers.get("cookie") || "";
  const result = await getAuthenticatedLecturer(cookieHeader);
  return Response.json(result.body, { status: result.status });
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const isSecure = isHttpsRequest(request);
  const cookieHeader = request.headers.get("cookie") || "";
  const body = await request.json().catch(() => ({}));
  const action = String(body?.action || "").trim().toLowerCase();

  if (action === "register") {
    return jsonWithCookie(await registerLecturerAccount(body, isSecure));
  }
  if (action === "login") {
    return jsonWithCookie(
      await loginLecturerAccount(body, isSecure, extractClientIp(request))
    );
  }
  if (action === "logout") {
    return jsonWithCookie(logoutLecturerSession(isSecure));
  }
  if (action === "change_password") {
    return jsonWithCookie(await changeLecturerPassword(cookieHeader, body, isSecure));
  }

  return Response.json(
    { error: "Tác vụ xác thực không hợp lệ." },
    { status: 400 }
  );
}
