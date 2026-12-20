import React, { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, KeyRound, Loader2, LogOut, X } from "lucide-react";
import {
  clearPersonalGeminiSession,
  getStoredActiveModel,
  getStoredAvailableModels,
  getStoredPersonalApiKey,
  isValidApiKeyFormat,
  setStoredActiveModel,
  verifyAndDiscoverModels,
} from "../services/geminiService";

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnected: (activeModel: string, availableModels: string[]) => void;
  onDisconnected: () => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  onConnected,
  onDisconnected,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activeModel, setActiveModel] = useState("");
  const [availableModels, setAvailableModels] = useState<string[]>([]);

  useEffect(() => {
    if (isOpen) {
      setApiKeyInput(getStoredPersonalApiKey());
      setActiveModel(getStoredActiveModel());
      setAvailableModels(getStoredAvailableModels());
      setErrorMessage(null);
      setStatusMessage(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleVerifyAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isValidating) return;

    const trimmed = apiKeyInput.trim();
    if (!isValidApiKeyFormat(trimmed)) {
      setErrorMessage(
        "Dán mã API Key cá nhân (bắt đầu bằng AIza... hoặc AQ....) lấy từ Google AI Studio (tối thiểu 20 ký tự)."
      );
      return;
    }

    setIsValidating(true);
    setErrorMessage(null);
    setStatusMessage(
      "Trợ lý VUTECH đang kết nối trực tiếp Google Gemini REST API và kiểm thử mô hình phản hồi 200 OK..."
    );

    try {
      const result = await verifyAndDiscoverModels(trimmed);
      setActiveModel(result.activeModel);
      setAvailableModels(result.availableModels);
      setStatusMessage(
        `Xác thực thành công! Mô hình đang hoạt động: ${result.activeModel}`
      );
      onConnected(result.activeModel, result.availableModels);
    } catch (err) {
      setStatusMessage(null);
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsValidating(false);
    }
  };

  const handleDisconnect = () => {
    clearPersonalGeminiSession();
    setApiKeyInput("");
    setActiveModel("");
    setAvailableModels([]);
    setErrorMessage(null);
    setStatusMessage("Đã đăng xuất và xóa mã API Key cá nhân khỏi trình duyệt.");
    onDisconnected();
  };

  const handleSelectModel = (model: string) => {
    setStoredActiveModel(model);
    setActiveModel(model);
    onConnected(model, availableModels);
  };

  const hasSavedKey = isValidApiKeyFormat(getStoredPersonalApiKey());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vutech-auth-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="px-5 py-4 bg-[#1E3A8A] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <KeyRound className="w-4 h-4 text-amber-300 shrink-0" />
            <h2
              id="vutech-auth-modal-title"
              className="font-display text-base font-semibold truncate"
            >
              Kết nối Gemini API Key Cá nhân
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-1 text-blue-100 hover:text-white rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleVerifyAndSave(e)} className="p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="vutech-personal-key-input"
                className="text-xs font-semibold text-slate-800"
              >
                Mã Gemini API Key cá nhân của Giảng viên
              </label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A] hover:underline"
              >
                <span>Lấy mã miễn phí</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <input
              id="vutech-personal-key-input"
              type="password"
              value={apiKeyInput}
              onChange={(e) => {
                setApiKeyInput(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Dán mã API Key cá nhân (bắt đầu bằng AIza... hoặc AQ....) lấy từ Google AI Studio"
              autoComplete="off"
              className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
            />
            <p className="text-xs text-slate-500 leading-relaxed">
              Mã khóa được lưu cục bộ trong trình duyệt của Thầy/Cô (<code className="font-mono">localStorage</code>) và kết nối trực tiếp tới Google Gemini API (tự động dùng máy chủ dự phòng nếu mạng nội bộ chặn). Chỉ nhập khóa cá nhân trên thiết bị tin cậy.
            </p>
          </div>

          {availableModels.length > 0 && activeModel && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">
                  Mô hình Gemini khả dụng
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Đang hoạt động</span>
                </span>
              </div>
              <select
                value={activeModel}
                onChange={(e) => handleSelectModel(e.target.value)}
                aria-label="Chọn mô hình Gemini"
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              >
                {availableModels.map((modelId) => (
                  <option key={modelId} value={modelId}>
                    {modelId}
                  </option>
                ))}
              </select>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 leading-relaxed space-y-2 break-words"
            >
              <div className="whitespace-pre-wrap">{errorMessage}</div>
              {(errorMessage.toLowerCase().includes("free tier") ||
                errorMessage.toLowerCase().includes("billing")) && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-md text-amber-950 space-y-1">
                  <div className="font-semibold">
                    Cách xử lý hoàn toàn miễn phí (không cần bật Billing / thẻ thanh toán):
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                    <li>
                      Mở{" "}
                      <a
                        href="https://aistudio.google.com/apikey"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-semibold"
                      >
                        aistudio.google.com/apikey
                      </a>{" "}
                      bằng <strong>Gmail cá nhân (@gmail.com)</strong> (tài khoản tổ chức/trường học như <code className="font-mono">.edu.vn</code> thường bị Google tắt Free Tier).
                    </li>
                    <li>
                      Bấm <strong>Create API key</strong> → chọn{" "}
                      <strong>Create API key in new project</strong> (không chọn Project Firebase/Cloud cũ).
                    </li>
                    <li>
                      Thầy/Cô vẫn đăng nhập ứng dụng bằng email <code className="font-mono">@vutech.edu.vn</code> bình thường và dán API Key từ Gmail cá nhân đó vào đây.
                    </li>
                  </ul>
                </div>
              )}
            </div>
          )}

          {statusMessage && !errorMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 leading-relaxed">
              {statusMessage}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
            <div>
              {hasSavedKey && (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  disabled={isValidating}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Xóa Key khỏi trình duyệt</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={isValidating}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-50 rounded-lg transition-colors"
              >
                {isValidating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isValidating ? "Đang xác thực..." : "Xác thực & Lưu"}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
