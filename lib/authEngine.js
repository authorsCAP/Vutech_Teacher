import crypto from "node:crypto";
import {
  ensureDatabaseSchema,
  getDatabaseUrl,
  getDbPool,
  isDatabaseConfigured,
  normalizeUserEmail,
} from "./vutechDb.js";

/**
 * Hệ thống Xác thực Tài khoản Giảng viên không phụ thuộc bên thứ 3 (Zero Vendor Lock-in):
 * - Băm mật khẩu bằng Node.js `crypto.scryptSync` + salt ngẫu nhiên 16 byte, đối chiếu timingSafeEqual.
 * - Phiên đăng nhập lưu trong HttpOnly Cookie ký HMAC-SHA256 (`vutech_session`), gắn với `password_updated_at`
 *   nên đổi mật khẩu sẽ lập tức vô hiệu hóa các phiên cũ trên máy khác.
 * - Hoạt động giống hệt 100% trên Vercel + Neon Postgres Free lẫn Docker / Server nội bộ VUTECH.
 */

export const SESSION_COOKIE_NAME = "vutech_session";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 ngày
const LOGIN_RATE_LIMIT_MAX = 10;
const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 phút
const ALLOWED_ROLES = new Set(["admin", "lecturer", "reviewer", "student"]);
const SELF_REGISTER_ROLES = new Set(["lecturer", "reviewer", "student"]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** @type {Map<string, number[]>} */
const failedLoginBuckets = new Map();

function pruneBucket(key, now = Date.now()) {
  const arr = failedLoginBuckets.get(key) || [];
  const kept = arr.filter((ts) => now - ts < LOGIN_RATE_LIMIT_WINDOW_MS);
  if (kept.length === 0) failedLoginBuckets.delete(key);
  else failedLoginBuckets.set(key, kept);
  return kept;
}

export function checkLoginRateLimit(email, clientKey = "") {
  const now = Date.now();
  const keys = [email ? `email:${email}` : "", clientKey ? `ip:${clientKey}` : ""].filter(
    Boolean
  );
  for (const key of keys) {
    const kept = pruneBucket(key, now);
    if (kept.length >= LOGIN_RATE_LIMIT_MAX) {
      const oldest = kept[0] || now;
      const retryAfterSec = Math.max(
        1,
        Math.ceil((LOGIN_RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000)
      );
      return { blocked: true, retryAfterSec };
    }
  }
  return { blocked: false, retryAfterSec: 0 };
}

export function recordFailedLogin(email, clientKey = "") {
  const now = Date.now();
  const keys = [email ? `email:${email}` : "", clientKey ? `ip:${clientKey}` : ""].filter(
    Boolean
  );
  for (const key of keys) {
    const kept = pruneBucket(key, now);
    kept.push(now);
    failedLoginBuckets.set(key, kept);
  }
}

export function clearLoginRateLimit(email, clientKey = "") {
  if (email) failedLoginBuckets.delete(`email:${email}`);
  if (clientKey) failedLoginBuckets.delete(`ip:${clientKey}`);
}

export function extractClientIp(requestLike) {
  try {
    if (!requestLike) return "";
    const raw =
      typeof requestLike.headers?.get === "function"
        ? requestLike.headers.get("x-forwarded-for") ||
          requestLike.headers.get("x-real-ip") ||
          ""
        : String(
            requestLike.headers?.["x-forwarded-for"] ||
              requestLike.headers?.["x-real-ip"] ||
              requestLike.ip ||
              ""
          );
    return raw.split(",")[0]?.trim().slice(0, 64) || "";
  } catch {
    return "";
  }
}

let fallbackDevSecret = "";

function getAuthSecret() {
  const configured = (
    process.env.AUTH_SECRET ||
    process.env.VUTECH_AUTH_SECRET ||
    ""
  ).trim();
  if (configured.length >= 16) return configured;

  const dbUrl = getDatabaseUrl();
  if (dbUrl) {
    // Khóa ký ổn định chung giữa mọi Serverless instance khi triển khai zero-config trên Vercel + Neon
    return crypto
      .createHmac("sha256", "vutech-teacher-session-derivation-v1")
      .update(dbUrl)
      .digest("hex");
  }

  if (!fallbackDevSecret) {
    fallbackDevSecret = crypto.randomBytes(32).toString("hex");
  }
  return fallbackDevSecret;
}

export function isValidEmail(raw) {
  const clean = normalizeUserEmail(raw);
  return Boolean(clean && EMAIL_REGEX.test(clean));
}

export function hashPassword(password) {
  const plain = String(password || "");
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `scrypt$16384$8$1$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  const plain = String(password || "");
  const raw = String(storedHash || "");
  const parts = raw.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, , , , salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const actualBuf = crypto.scryptSync(plain, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function createSessionToken(payload) {
  const nowSec = Math.floor(Date.now() / 1000);
  const bodyObj = {
    email: normalizeUserEmail(payload.email),
    uid: String(payload.uid || ""),
    pwdVer: Number(payload.pwdVer || 0),
    iat: nowSec,
    exp: nowSec + SESSION_MAX_AGE_SEC,
  };
  const encodedBody = Buffer.from(JSON.stringify(bodyObj), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encodedBody)
    .digest("base64url");
  return `${encodedBody}.${sig}`;
}

export function verifySessionToken(token) {
  const raw = String(token || "").trim();
  const dotIdx = raw.indexOf(".");
  if (dotIdx <= 0) return null;
  const encodedBody = raw.slice(0, dotIdx);
  const providedSig = raw.slice(dotIdx + 1);
  if (!encodedBody || !providedSig) return null;

  try {
    const expectedSig = crypto
      .createHmac("sha256", getAuthSecret())
      .update(encodedBody)
      .digest("base64url");
    const bufA = Buffer.from(providedSig, "utf8");
    const bufB = Buffer.from(expectedSig, "utf8");
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(encodedBody, "base64url").toString("utf8"));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed?.email || typeof parsed.exp !== "number" || parsed.exp <= nowSec) {
      return null;
    }
    return {
      email: normalizeUserEmail(parsed.email),
      uid: String(parsed.uid || ""),
      pwdVer: Number(parsed.pwdVer || 0),
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

/**
 * @param {string} cookieHeader
 * @returns {Record<string, string>}
 */
export function parseCookieHeader(cookieHeader) {
  /** @type {Record<string, string>} */
  const out = {};
  const raw = String(cookieHeader || "");
  if (!raw) return out;
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function buildSessionCookie(token, isSecure = false) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
  ];
  if (isSecure) attrs.push("Secure");
  return attrs.join("; ");
}

export function buildClearSessionCookie(isSecure = false) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isSecure) attrs.push("Secure");
  return attrs.join("; ");
}

export function isHttpsRequest(requestLike) {
  try {
    if (!requestLike) return false;
    // Web Fetch Request (Vercel)
    if (typeof requestLike.headers?.get === "function") {
      const proto = requestLike.headers.get("x-forwarded-proto") || "";
      if (proto.toLowerCase().includes("https")) return true;
      return String(requestLike.url || "").startsWith("https://");
    }
    // Express Request
    const proto = String(requestLike.headers?.["x-forwarded-proto"] || "");
    if (proto.toLowerCase().includes("https")) return true;
    return Boolean(requestLike.secure);
  } catch {
    return false;
  }
}

function rowToUserProfile(row) {
  const role = ALLOWED_ROLES.has(row.role) ? row.role : "lecturer";
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.display_name,
    role,
    orgUnit: row.org_unit || "VUTECH",
    photoURL: row.photo_url || null,
  };
}

export async function getAuthenticatedLecturer(cookieHeader) {
  if (!isDatabaseConfigured()) {
    return {
      status: 200,
      body: {
        configured: false,
        authenticated: false,
        authMode: "local_only",
        user: null,
      },
    };
  }

  const cookies = parseCookieHeader(cookieHeader);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) {
    return {
      status: 200,
      body: {
        configured: true,
        authenticated: false,
        authMode: "postgresql",
        user: null,
      },
    };
  }

  const verified = verifySessionToken(rawToken);
  if (!verified) {
    return {
      status: 200,
      body: {
        configured: true,
        authenticated: false,
        authMode: "postgresql",
        user: null,
      },
    };
  }

  const pool = getDbPool();
  if (!pool) {
    return {
      status: 200,
      body: {
        configured: false,
        authenticated: false,
        authMode: "local_only",
        user: null,
      },
    };
  }

  try {
    await ensureDatabaseSchema(pool);
    const res = await pool.query(
      "SELECT email, uid, display_name, role, org_unit, photo_url, password_hash, password_updated_at FROM users WHERE email = $1",
      [verified.email]
    );
    if (res.rows.length === 0) {
      return {
        status: 200,
        body: {
          configured: true,
          authenticated: false,
          authMode: "postgresql",
          user: null,
        },
      };
    }
    const row = res.rows[0];
    const currentPwdVer = Number(row.password_updated_at || 0);
    if (!row.password_hash || currentPwdVer !== verified.pwdVer) {
      return {
        status: 200,
        body: {
          configured: true,
          authenticated: false,
          authMode: "postgresql",
          user: null,
        },
      };
    }

    return {
      status: 200,
      body: {
        configured: true,
        authenticated: true,
        authMode: "postgresql",
        user: rowToUserProfile(row),
      },
    };
  } catch (err) {
    return {
      status: 500,
      body: {
        configured: true,
        authenticated: false,
        authMode: "postgresql",
        user: null,
        error: err instanceof Error ? err.message : String(err),
      },
    };
  }
}

export async function registerLecturerAccount(body, isSecure = false) {
  if (!isDatabaseConfigured()) {
    return {
      status: 503,
      body: {
        configured: false,
        error: "Máy chủ chưa cấu hình CSDL PostgreSQL — vui lòng dùng chế độ cục bộ.",
      },
    };
  }

  const email = normalizeUserEmail(body?.email);
  const password = String(body?.password || "");
  const displayName = String(body?.displayName || "").trim();
  const orgUnit = String(body?.orgUnit || "").trim() || "Khoa Công nghệ Thông tin";
  const requestedRole = String(body?.role || "lecturer").trim().toLowerCase();
  const role = SELF_REGISTER_ROLES.has(requestedRole) ? requestedRole : "lecturer";

  if (!isValidEmail(email)) {
    return {
      status: 400,
      body: { error: "Email không hợp lệ. Vui lòng nhập đúng định dạng (VD: ten@vutech.edu.vn)." },
    };
  }
  if (displayName.length < 2) {
    return {
      status: 400,
      body: { error: "Vui lòng nhập Họ và tên Giảng viên (tối thiểu 2 ký tự)." },
    };
  }
  if (password.length < 6 || password.length > 128) {
    return {
      status: 400,
      body: { error: "Mật khẩu phải có từ 6 đến 128 ký tự." },
    };
  }

  const pool = getDbPool();
  const now = Date.now();
  try {
    await ensureDatabaseSchema(pool);
    const existing = await pool.query(
      "SELECT email, uid, password_hash, role, photo_url FROM users WHERE email = $1",
      [email]
    );

    const passwordHash = hashPassword(password);
    let userProfile;
    let claimedLegacy = false;

    if (existing.rows.length > 0) {
      const row = existing.rows[0];
      if (row.password_hash) {
        return {
          status: 409,
          body: {
            error:
              "Email này đã có tài khoản đăng ký. Vui lòng chuyển sang tab Đăng nhập.",
          },
        };
      }
      // Giữ nguyên 100% dữ liệu bài giảng cũ của email này và gắn mật khẩu mới bảo vệ
      claimedLegacy = true;
      const keepRole = ALLOWED_ROLES.has(row.role) ? row.role : role;
      const updated = await pool.query(
        `UPDATE users
         SET display_name = $2,
             org_unit = $3,
             role = $4,
             password_hash = $5,
             password_updated_at = $6,
             updated_at = $6
         WHERE email = $1
         RETURNING email, uid, display_name, role, org_unit, photo_url`,
        [email, displayName, orgUnit, keepRole, passwordHash, now]
      );
      userProfile = rowToUserProfile(updated.rows[0]);
    } else {
      const uid = `usr_${crypto.randomBytes(8).toString("hex")}`;
      const inserted = await pool.query(
        `INSERT INTO users (email, uid, display_name, role, org_unit, photo_url, password_hash, password_updated_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, NULL, $6, $7, $7, $7)
         RETURNING email, uid, display_name, role, org_unit, photo_url`,
        [email, uid, displayName, role, orgUnit, passwordHash, now]
      );
      userProfile = rowToUserProfile(inserted.rows[0]);
    }

    const token = createSessionToken({
      email: userProfile.email,
      uid: userProfile.uid,
      pwdVer: now,
    });

    return {
      status: 201,
      cookie: buildSessionCookie(token, isSecure),
      body: {
        ok: true,
        claimedLegacy,
        user: userProfile,
      },
    };
  } catch (err) {
    return {
      status: 500,
      body: { error: err instanceof Error ? err.message : String(err) },
    };
  }
}

export async function loginLecturerAccount(body, isSecure = false, clientKey = "") {
  if (!isDatabaseConfigured()) {
    return {
      status: 503,
      body: {
        configured: false,
        error: "Máy chủ chưa cấu hình CSDL PostgreSQL — vui lòng dùng chế độ cục bộ.",
      },
    };
  }

  const email = normalizeUserEmail(body?.email);
  const password = String(body?.password || "");

  if (!isValidEmail(email) || !password) {
    return {
      status: 400,
      body: { error: "Vui lòng nhập đầy đủ Email và Mật khẩu." },
    };
  }

  const limitCheck = checkLoginRateLimit(email, clientKey);
  if (limitCheck.blocked) {
    const waitMin = Math.max(1, Math.ceil(limitCheck.retryAfterSec / 60));
    return {
      status: 429,
      body: {
        error: `Tài khoản tạm khóa bảo vệ do nhập sai mật khẩu quá nhiều lần. Vui lòng thử lại sau khoảng ${waitMin} phút hoặc liên hệ quản trị viên để đặt lại mật khẩu.`,
      },
    };
  }

  const pool = getDbPool();
  try {
    await ensureDatabaseSchema(pool);
    const res = await pool.query(
      "SELECT email, uid, display_name, role, org_unit, photo_url, password_hash, password_updated_at FROM users WHERE email = $1",
      [email]
    );
    if (res.rows.length === 0) {
      recordFailedLogin(email, clientKey);
      return {
        status: 401,
        body: { error: "Email hoặc mật khẩu chưa chính xác." },
      };
    }

    const row = res.rows[0];
    if (!row.password_hash) {
      return {
        status: 409,
        body: {
          needsPasswordSetup: true,
          error:
            "Email này đã có dữ liệu từ bản trước nhưng chưa đặt mật khẩu. Vui lòng chuyển sang tab Đăng ký để đặt mật khẩu bảo vệ (giữ nguyên 100% dữ liệu cũ).",
        },
      };
    }

    if (!verifyPassword(password, row.password_hash)) {
      recordFailedLogin(email, clientKey);
      return {
        status: 401,
        body: { error: "Email hoặc mật khẩu chưa chính xác." },
      };
    }

    clearLoginRateLimit(email, clientKey);
    const userProfile = rowToUserProfile(row);
    const token = createSessionToken({
      email: userProfile.email,
      uid: userProfile.uid,
      pwdVer: Number(row.password_updated_at || 0),
    });

    return {
      status: 200,
      cookie: buildSessionCookie(token, isSecure),
      body: {
        ok: true,
        user: userProfile,
      },
    };
  } catch (err) {
    return {
      status: 500,
      body: { error: err instanceof Error ? err.message : String(err) },
    };
  }
}

/**
 * Đặt lại mật khẩu khẩn cấp bởi Quản trị viên qua CLI (`npm run db:reset-password`).
 * Tự động vô hiệu hóa các phiên đăng nhập cũ và giữ nguyên 100% dữ liệu bài giảng của giảng viên.
 */
export async function resetLecturerPasswordAdmin(rawEmail, newPassword) {
  const email = normalizeUserEmail(rawEmail);
  const pwd = String(newPassword || "");
  if (!isValidEmail(email)) {
    return { ok: false, error: "Email không hợp lệ." };
  }
  if (pwd.length < 6 || pwd.length > 128) {
    return { ok: false, error: "Mật khẩu mới phải có từ 6 đến 128 ký tự." };
  }
  const pool = getDbPool();
  if (!pool) {
    return { ok: false, error: "Chưa cấu hình DATABASE_URL." };
  }
  await ensureDatabaseSchema(pool);
  const existing = await pool.query(
    "SELECT email, display_name FROM users WHERE email = $1",
    [email]
  );
  if (existing.rows.length === 0) {
    return { ok: false, error: `Không tìm thấy tài khoản "${email}" trong CSDL.` };
  }
  const now = Date.now();
  const nextHash = hashPassword(pwd);
  await pool.query(
    "UPDATE users SET password_hash = $2, password_updated_at = $3, updated_at = $3 WHERE email = $1",
    [email, nextHash, now]
  );
  clearLoginRateLimit(email);
  return {
    ok: true,
    email,
    displayName: existing.rows[0].display_name,
  };
}

export async function changeLecturerPassword(cookieHeader, body, isSecure = false) {
  const session = await getAuthenticatedLecturer(cookieHeader);
  if (!session.body.configured) {
    return {
      status: 503,
      body: { error: "Chức năng đổi mật khẩu yêu cầu kết nối CSDL PostgreSQL." },
    };
  }
  if (!session.body.authenticated || !session.body.user) {
    return {
      status: 401,
      body: { error: "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại." },
    };
  }

  const currentPassword = String(body?.currentPassword || "");
  const newPassword = String(body?.newPassword || "");
  if (!currentPassword) {
    return { status: 400, body: { error: "Vui lòng nhập mật khẩu hiện tại." } };
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return {
      status: 400,
      body: { error: "Mật khẩu mới phải có từ 6 đến 128 ký tự." },
    };
  }

  const pool = getDbPool();
  const now = Date.now();
  try {
    const res = await pool.query(
      "SELECT password_hash FROM users WHERE email = $1",
      [session.body.user.email]
    );
    if (res.rows.length === 0 || !verifyPassword(currentPassword, res.rows[0].password_hash)) {
      return {
        status: 401,
        body: { error: "Mật khẩu hiện tại chưa chính xác." },
      };
    }

    const nextHash = hashPassword(newPassword);
    await pool.query(
      "UPDATE users SET password_hash = $2, password_updated_at = $3, updated_at = $3 WHERE email = $1",
      [session.body.user.email, nextHash, now]
    );

    const token = createSessionToken({
      email: session.body.user.email,
      uid: session.body.user.uid,
      pwdVer: now,
    });

    return {
      status: 200,
      cookie: buildSessionCookie(token, isSecure),
      body: { ok: true, message: "Đã cập nhật mật khẩu thành công." },
    };
  } catch (err) {
    return {
      status: 500,
      body: { error: err instanceof Error ? err.message : String(err) },
    };
  }
}

export function logoutLecturerSession(isSecure = false) {
  return {
    status: 200,
    cookie: buildClearSessionCookie(isSecure),
    body: { ok: true },
  };
}

/**
 * Bảo vệ endpoint `/api/db/workspace`:
 * Khi PostgreSQL đã cấu hình, BẮT BUỘC xác thực phiên từ HttpOnly Cookie
 * và luôn lấy email từ phiên đã ký (tuyệt đối không tin email gửi tự do từ client).
 */
export async function requireWorkspaceSession(cookieHeader) {
  if (!isDatabaseConfigured()) {
    return { ok: true, configured: false, user: null };
  }
  const session = await getAuthenticatedLecturer(cookieHeader);
  if (!session.body.authenticated || !session.body.user) {
    return {
      ok: false,
      configured: true,
      status: 401,
      body: {
        configured: true,
        connected: true,
        authRequired: true,
        error: "Vui lòng đăng nhập tài khoản Giảng viên để truy cập dữ liệu riêng của Thầy/Cô.",
      },
    };
  }
  return {
    ok: true,
    configured: true,
    user: session.body.user,
  };
}
