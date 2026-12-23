/**
 * Proxy nhẹ kết nối Anthropic Claude API cho tính năng Thiết kế / Làm đẹp Slide (Tùy chọn).
 * - Khóa API Key (`sk-ant-...`) do Giảng viên tự nhập và chỉ lưu cục bộ trên trình duyệt (`localStorage`).
 * - Máy chủ TUYỆT ĐỐI KHÔNG lưu lại Claude API Key vào CSDL hay log.
 * - Hoạt động giống hệt trên Vercel Hobby Free (`api/claude/slides.js`) lẫn Docker / Server Trường (`server.ts`).
 */

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const ALLOWED_CLAUDE_MODELS = new Set([
  "claude-haiku-4-5-20251001",
  "claude-sonnet-4-6",
  "claude-sonnet-4-5-20250929",
  "claude-3-5-haiku-latest",
  "claude-3-5-sonnet-latest",
]);

function normalizeClaudeModel(raw) {
  const clean = String(raw || "").trim();
  if (ALLOWED_CLAUDE_MODELS.has(clean)) return clean;
  if (/^claude-[a-z0-9.-]{4,50}$/i.test(clean)) return clean;
  return "claude-haiku-4-5-20251001";
}

export function isValidClaudeApiKeyFormat(rawKey) {
  const key = String(rawKey || "").trim();
  return key.startsWith("sk-ant-") && key.length >= 24 && key.length <= 260;
}

async function callAnthropicMessages({
  apiKey,
  model,
  system,
  prompt,
  maxTokens = 4096,
  timeoutMs = 85_000,
}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        ...(system ? { system } : {}),
        messages: [{ role: "user", content: prompt }],
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        data?.error?.message ||
        `Lỗi từ Anthropic Claude API (HTTP ${res.status}).`;
      return { ok: false, status: res.status, error: msg };
    }

    const text = Array.isArray(data?.content)
      ? data.content
          .filter((b) => b?.type === "text" && typeof b.text === "string")
          .map((b) => b.text)
          .join("")
          .trim()
      : "";

    return {
      ok: true,
      status: 200,
      text,
      usedModel: data?.model || model,
      usage: data?.usage || null,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return {
        ok: false,
        status: 504,
        error: "Hết thời gian chờ phản hồi từ Claude API.",
      };
    }
    return {
      ok: false,
      status: 502,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function handleClaudeSlideRequest(body) {
  const apiKey = String(body?.apiKey || "").trim();
  const action = String(body?.action || "generate").trim().toLowerCase();
  const model = normalizeClaudeModel(body?.model);

  if (!isValidClaudeApiKeyFormat(apiKey)) {
    return {
      status: 400,
      body: {
        error:
          "Claude API Key không đúng định dạng (khóa hợp lệ bắt đầu bằng sk-ant-...).",
      },
    };
  }

  if (action === "verify") {
    const check = await callAnthropicMessages({
      apiKey,
      model,
      prompt: "Reply with OK only.",
      maxTokens: 8,
      timeoutMs: 20_000,
    });
    if (!check.ok) {
      return {
        status: check.status >= 400 ? check.status : 400,
        body: { ok: false, error: check.error },
      };
    }
    return {
      status: 200,
      body: { ok: true, usedModel: check.usedModel },
    };
  }

  const prompt = String(body?.prompt || "").trim();
  const system = String(body?.system || "").trim();
  const maxTokens = Math.max(
    512,
    Math.min(8192, Number(body?.maxTokens) || 4096)
  );

  if (!prompt || prompt.length > 36_000) {
    return {
      status: 400,
      body: { error: "Nội dung yêu cầu Claude không hợp lệ hoặc quá dài." },
    };
  }

  const gen = await callAnthropicMessages({
    apiKey,
    model,
    system,
    prompt,
    maxTokens,
  });

  if (!gen.ok || !gen.text) {
    return {
      status: gen.status >= 400 ? gen.status : 500,
      body: { error: gen.error || "Claude không trả về nội dung." },
    };
  }

  return {
    status: 200,
    body: {
      ok: true,
      text: gen.text,
      usedModel: gen.usedModel,
      usage: gen.usage,
    },
  };
}
