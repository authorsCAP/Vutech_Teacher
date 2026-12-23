import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { ClaudeSlideModel } from "../types/vutech";
import {
  CLAUDE_SLIDE_MODELS,
  clearClaudeApiKeyConfig,
  getStoredClaudeApiKey,
  getStoredClaudeModel,
  saveClaudeApiKeyConfig,
  verifyClaudeApiKey,
} from "../services/claudeSlideService";

interface ClaudeKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnected: (model: ClaudeSlideModel) => void;
  onDisconnected: () => void;
}

export const ClaudeKeyModal: React.FC<ClaudeKeyModalProps> = ({
  isOpen,
  onClose,
  onConnected,
  onDisconnected,
}) => {
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState<ClaudeSlideModel>("claude-haiku-4-5-20251001");
  const [showKey, setShowKey] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasExistingKey, setHasExistingKey] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const savedKey = getStoredClaudeApiKey();
    setApiKey(savedKey);
    setHasExistingKey(Boolean(savedKey));
    setModel(getStoredClaudeModel());
    setErrorMsg(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleVerifyAndSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = apiKey.trim();
    if (!trimmed.startsWith("sk-ant-")) {
      setErrorMsg("Claude API Key hợp lệ phải bắt đầu bằng sk-ant-...");
      return;
    }

    setIsVerifying(true);
    try {
      const check = await verifyClaudeApiKey(trimmed, model);
      if (!check.ok) {
        setErrorMsg(check.error || "Không xác thực được Claude API Key.");
        return;
      }
      saveClaudeApiKeyConfig(trimmed, model);
      setHasExistingKey(true);
      onConnected(model);
      onClose();
    } finally {
      setIsVerifying(false);
    }
  };

  const handleDisconnect = () => {
    clearClaudeApiKeyConfig();
    setApiKey("");
    setHasExistingKey(false);
    setErrorMsg(null);
    onDisconnected();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Kết nối Claude API Key (Tùy chọn làm đẹp Slide)"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#3B1E66] via-[#4C2882] to-[#5B21B6] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-5 h-5 text-violet-200 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-sm sm:text-base font-bold truncate">
                Kết nối Claude API Key (Tùy chọn thiết kế Slide đẹp)
              </h3>
              <p className="text-[11px] text-violet-100/90 truncate">
                Chuyên vẽ sơ đồ SVG kỹ thuật, bảng biểu học thuật &amp; biểu đồ sắc nét
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại Claude Key"
            className="p-1 text-violet-100 hover:text-white hover:bg-white/15 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleVerifyAndSave(e)} className="p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 leading-relaxed">
              {errorMsg}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="claude-key-input"
                className="text-xs font-semibold text-slate-700"
              >
                Mã Claude API Key cá nhân (Anthropic)
              </label>
              <a
                href="https://console.anthropic.com/settings/keys"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 hover:underline"
              >
                <span>Lấy khóa tại Anthropic Console</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="relative">
              <input
                id="claude-key-input"
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Dán mã khóa bắt đầu bằng sk-ant-api03-..."
                autoComplete="off"
                className="w-full h-10 pl-3 pr-10 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-600"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? "Ẩn khóa" : "Hiện khóa"}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700">
              Chọn mô hình Claude cho Slide (tiết kiệm token):
            </div>
            <div className="space-y-1.5">
              {CLAUDE_SLIDE_MODELS.map((opt) => {
                const selected = model === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                      selected
                        ? "bg-violet-50 border-violet-400 ring-1 ring-violet-300/60"
                        : "bg-slate-50/70 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="claude-slide-model"
                      checked={selected}
                      onChange={() => setModel(opt.id)}
                      className="mt-0.5 accent-violet-700"
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="flex items-center gap-2 font-bold text-slate-900">
                        <span>{opt.label}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-violet-100 text-violet-800">
                          {opt.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                        {opt.hint}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 leading-relaxed">
            <strong className="text-slate-800">Bảo mật &amp; Tiết kiệm:</strong> Khóa chỉ lưu cục bộ trên trình duyệt của Thầy/Cô (<code>localStorage</code>), không lưu lên CSDL Server. Khi dùng Claude, hệ thống tự nén bài giảng xuống ~800 từ và hỗ trợ nút <strong>“Claude làm đẹp riêng 1 Slide”</strong> để tiết kiệm ~80% token.
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            {hasExistingKey ? (
              <button
                type="button"
                onClick={handleDisconnect}
                className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Gỡ Claude Key</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isVerifying}
                className="h-9 px-3.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={isVerifying || !apiKey.trim()}
                className="h-9 inline-flex items-center gap-1.5 px-4 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 disabled:opacity-50 rounded-lg"
              >
                {isVerifying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : hasExistingKey ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <KeyRound className="w-3.5 h-3.5" />
                )}
                <span>{isVerifying ? "Đang xác thực..." : "Xác thực & Lưu"}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
