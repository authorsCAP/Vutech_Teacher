import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  LogOut,
  X,
} from "lucide-react";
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
  const [showKey, setShowKey] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [isValidating, setIsValidating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activeModel, setActiveModel] = useState("");
  const [availableModels, setAvailableModels] = useState<string[]>([]);

  useEffect(() => {
    if (isOpen) {
      const savedKey = getStoredPersonalApiKey();
      setApiKeyInput(savedKey);
      setActiveModel(getStoredActiveModel());
      setAvailableModels(getStoredAvailableModels());
      setShowKey(false);
      // Mở sẵn hướng dẫn nếu giảng viên chưa lưu API Key
      setShowGuide(!isValidApiKeyFormat(savedKey));
      setErrorMessage(null);
      setStatusMessage(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isValidating) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isValidating, onClose]);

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
      setShowGuide(false);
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
    setShowGuide(true);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vutech-auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isValidating) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-slide-up">
        <div className="px-5 py-4 bg-[#EDF2FA] border-b border-blue-200/80 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-white border border-blue-200/80 text-[#1E3A8A] inline-flex items-center justify-center shrink-0 shadow-2xs">
              <KeyRound className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="vutech-auth-modal-title"
                className="font-display text-base font-semibold text-slate-900 truncate"
              >
                Kết nối Gemini API Key cá nhân
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Lưu cục bộ trình duyệt · Kết nối trực tiếp Google Gemini
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleVerifyAndSave(e)}
          className="p-5 space-y-4 overflow-y-auto"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="vutech-personal-key-input"
                className="text-sm font-semibold text-slate-800"
              >
                Mã Gemini API Key cá nhân
              </label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#1E3A8A] hover:underline"
              >
                <span>Mở Google AI Studio</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="relative">
              <input
                id="vutech-personal-key-input"
                type={showKey ? "text" : "password"}
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Dán mã API Key (bắt đầu bằng AIza...) tại đây"
                autoComplete="off"
                className="w-full h-11 pl-3.5 pr-11 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-blue-500/20"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? "Ẩn mã API Key" : "Hiện mã API Key"}
                title={showKey ? "Ẩn mã API Key" : "Hiện mã API Key"}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-md"
              >
                {showKey ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            <p className="text-sm text-slate-500 leading-relaxed">
              Mã khóa lưu cục bộ trên trình duyệt (<code className="font-mono">localStorage</code>) và kết nối trực tiếp Google Gemini API.
            </p>
          </div>

          {/* HƯỚNG DẪN 4 BƯỚC LẤY API KEY MIỄN PHÍ CHO NGƯỜI MỚI */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-blue-100/60 transition-colors"
            >
              <span className="inline-flex items-center gap-2 text-xs font-bold text-[#1E3A8A]">
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span>Chưa có mã? Xem hướng dẫn lấy API Key miễn phí (4 bước · ~1 phút)</span>
              </span>
              {showGuide ? (
                <ChevronUp className="w-4 h-4 text-[#1E3A8A] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#1E3A8A] shrink-0" />
              )}
            </button>

            {showGuide && (
              <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 text-xs text-slate-700 border-t border-blue-200/70">
                <ol className="space-y-2">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#1E3A8A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <div className="leading-relaxed">
                      Mở trang lấy khóa chính thức của Google:{" "}
                      <a
                        href="https://aistudio.google.com/apikey"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] underline"
                      >
                        <span>aistudio.google.com/apikey</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </li>

                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#1E3A8A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <div className="leading-relaxed">
                      Đăng nhập bằng <strong>Gmail cá nhân (<code className="font-mono">@gmail.com</code>)</strong>.{" "}
                      <span className="text-slate-500">
                        (Nên dùng Gmail cá nhân vì email cơ quan/trường học <code className="font-mono">.edu.vn</code> thường bị Google tắt gói miễn phí).
                      </span>{" "}
                      Nếu hiện bảng điều khoản lần đầu, tích đồng ý rồi bấm <strong>Continue</strong>.
                    </div>
                  </li>

                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#1E3A8A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <div className="leading-relaxed">
                      Bấm nút <strong>Create API key</strong> (Tạo khóa API) → chọn{" "}
                      <strong>Create API key in new project</strong>. Hoàn toàn{" "}
                      <strong>miễn phí</strong>, không cần nhập thẻ ngân hàng hay bật Billing.
                    </div>
                  </li>

                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#1E3A8A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      4
                    </span>
                    <div className="leading-relaxed">
                      Bấm biểu tượng <strong>Copy</strong> (Sao chép) đoạn mã bắt đầu bằng{" "}
                      <code className="font-mono font-semibold text-slate-900">AIza...</code>, quay lại hộp thoại này, <strong>dán vào ô nhập phía trên</strong> rồi bấm{" "}
                      <strong>Xác thực &amp; Lưu</strong>.
                    </div>
                  </li>
                </ol>

                <div className="p-2 bg-white/85 border border-blue-200/80 rounded-lg text-[11px] text-slate-600 leading-relaxed">
                  <strong>Mẹo:</strong> Thầy/Cô chỉ cần lấy và dán <strong>1 lần duy nhất</strong> trên máy tính của mình — trình duyệt sẽ tự ghi nhớ cho các lần soạn bài tiếp theo.
                </div>
              </div>
            )}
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

          <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
            <div>
              {hasSavedKey && (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  disabled={isValidating}
                  className="h-10 inline-flex items-center gap-1.5 px-3.5 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Xóa Key</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={isValidating}
                className="h-10 inline-flex items-center gap-2 px-5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors"
              >
                {isValidating && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isValidating ? "Đang xác thực..." : "Xác thực & Lưu"}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
