import React, { useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Play,
  ShieldCheck,
} from "lucide-react";
import { VutechLogo } from "./VutechLogo";

interface AuthGateScreenProps {
  isSigningIn: boolean;
  authError: string | null;
  isGeminiConnected: boolean;
  activeModel: string;
  showGoogleSignIn: boolean;
  onLocalSignIn: (profile: { displayName: string; email?: string }) => void;
  onGoogleSignIn: () => Promise<void>;
  onOpenGeminiKeyModal: () => void;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  isSigningIn,
  authError,
  isGeminiConnected,
  activeModel,
  showGoogleSignIn,
  onLocalSignIn,
  onGoogleSignIn,
  onOpenGeminiKeyModal,
}) => {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const handleLocalSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLocalError(null);
    onLocalSignIn({
      displayName: displayName.trim(),
      email: email.trim(),
    });
  };

  const handleSignInClick = async () => {
    setLocalError(null);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : "Đăng nhập Google bị hủy hoặc trình duyệt chặn cửa sổ bật lên."
      );
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
        <div className="bg-[#1E3A8A] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-5">
          <VutechLogo className="w-16 h-16 shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight">
              TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH - VUTECH
            </h1>
            <p className="text-sm text-amber-300 font-semibold mt-1">
              AI AGENT CHUYỂN ĐỔI SỐ HỌC LIỆU · SOẠN HỌC LIỆU ĐA ĐỊNH DẠNG CHUẨN PLO/CLO
            </p>
            <p className="text-xs text-blue-100 mt-1.5 italic">
              “Giữ vững truyền thống – Đổi mới sáng tạo – Làm chủ công nghệ – Vươn tới tương lai”
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <h2 className="font-display text-base font-bold text-slate-900">
              Bước 1: Đăng nhập phiên làm việc Giảng viên
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Thầy/Cô nhập họ tên (có thể để trống để vào nhanh) và nhấn{" "}
              <strong>Vào hệ thống</strong> để sử dụng ngay 6 AI Agents soạn bài giảng chuẩn PLO/CLO.
            </p>
          </div>

          {displayError && (
            <div
              role="alert"
              className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 leading-relaxed"
            >
              {displayError}
            </div>
          )}

          <form onSubmit={handleLocalSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="lecturer-name-input"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Họ và tên Giảng viên
                </label>
                <input
                  id="lecturer-name-input"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="VD: TS. Nguyễn Văn A"
                  autoFocus
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/30 focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label
                  htmlFor="lecturer-email-input"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Email hoặc Khoa / Bộ môn <span className="font-normal text-slate-400">(tùy chọn)</span>
                </label>
                <input
                  id="lecturer-email-input"
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="VD: giangvien@vutech.edu.vn"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/30 focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#1E3A8A] hover:bg-blue-900 text-white rounded-xl shadow-xs text-sm font-semibold transition-colors"
              >
                <Play className="w-4 h-4 shrink-0" />
                <span>Vào hệ thống soạn bài giảng</span>
              </button>

              <button
                type="button"
                onClick={onOpenGeminiKeyModal}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition-colors"
              >
                {isGeminiConnected ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>Đã kết nối Gemini ({activeModel})</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>Cấu hình sẵn Gemini API Key</span>
                  </>
                )}
              </button>

              {showGoogleSignIn && (
                <button
                  type="button"
                  onClick={() => void handleSignInClick()}
                  disabled={isSigningIn}
                  className="inline-flex items-center justify-center gap-2.5 px-4 py-3 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl shadow-xs text-xs font-semibold text-slate-700 transition-colors disabled:opacity-60"
                >
                  {isSigningIn ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#1E3A8A]" />
                  ) : (
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  )}
                  <span>
                    {isSigningIn ? "Đang xác thực..." : "Đăng nhập Google"}
                  </span>
                </button>
              )}
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 text-xs text-slate-600">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="font-bold text-[#1E3A8A] mb-1">1. Tài nguyên 3 Tầng</div>
              Nạp PLO, Mẫu VUTECH & Đề cương môn học làm cơ sở tri thức bền vững.
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="font-bold text-[#1E3A8A] mb-1">2. 6 AI Agents & Đa đầu ra</div>
              Xuất .docx, .pptx, .pdf (trang ảnh JPG), .mp3 và video 3C (.mp4).
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="font-bold text-[#1E3A8A] mb-1">3. Hỏi · Đọc · Kiểm · Sửa</div>
              Tích chọn học liệu để AI phản biện, kiểm tra và nâng cấp phiên bản.
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#1E3A8A]" />
              <span>Dữ liệu học liệu lưu cục bộ an toàn trên trình duyệt của giảng viên.</span>
            </div>
            <div>
              Mọi đóng góp gửi tới: <strong>Lê Văn Vinh</strong> · Điện thoại:{" "}
              <strong>0915.968.366</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
