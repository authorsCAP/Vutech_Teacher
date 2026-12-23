import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogIn,
  PencilLine,
  Play,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";
import type { GoogleLecturerUser, LecturerRole } from "../types/vutech";
import {
  loginWithServerAccount,
  registerWithServerAccount,
  type AuthBackendMode,
} from "../services/authService";
import { isTestDeploymentSite } from "../utils/envBadge";
import { VutechLogo } from "./VutechLogo";

interface AuthGateScreenProps {
  authMode: AuthBackendMode;
  isCheckingSession?: boolean;
  isGeminiConnected: boolean;
  activeModel: string;
  onServerAuthenticated: (
    user: GoogleLecturerUser,
    meta?: { claimedLegacy?: boolean; isNewAccount?: boolean }
  ) => void;
  onLocalSignIn: (profile: {
    displayName: string;
    email?: string;
    role?: LecturerRole;
    orgUnit?: string;
  }) => void;
  onOpenGeminiKeyModal: () => void;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  authMode,
  isCheckingSession = false,
  isGeminiConnected,
  activeModel,
  onServerAuthenticated,
  onLocalSignIn,
  onOpenGeminiKeyModal,
}) => {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [displayName, setDisplayName] = useState("");
  const [orgUnit, setOrgUnit] = useState("Khoa Công nghệ Thông tin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<LecturerRole>("lecturer");
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsPasswordSetup, setNeedsPasswordSetup] = useState(false);

  const isTestSite = isTestDeploymentSite();
  const isServerAuth = authMode === "postgresql";

  const switchTab = (nextTab: "login" | "register") => {
    setTab(nextTab);
    setErrorMsg(null);
    setNeedsPasswordSetup(false);
  };

  const handleServerSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setNeedsPasswordSetup(false);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setErrorMsg("Vui lòng nhập Email hợp lệ (VD: nguyenvana@vutech.edu.vn).");
      return;
    }

    if (tab === "register") {
      if (displayName.trim().length < 2) {
        setErrorMsg("Vui lòng nhập Họ và tên Giảng viên (tối thiểu 2 ký tự).");
        return;
      }
      if (password.length < 6) {
        setErrorMsg("Mật khẩu phải có tối thiểu 6 ký tự.");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg("Mật khẩu xác nhận chưa khớp.");
        return;
      }
    } else if (!password) {
      setErrorMsg("Vui lòng nhập mật khẩu.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (tab === "login") {
        const res = await loginWithServerAccount({ email: cleanEmail, password });
        if (!res.ok || !res.user) {
          setErrorMsg(res.error || "Email hoặc mật khẩu chưa chính xác.");
          setNeedsPasswordSetup(Boolean(res.needsPasswordSetup));
          return;
        }
        onServerAuthenticated(res.user);
      } else {
        const res = await registerWithServerAccount({
          displayName: displayName.trim(),
          orgUnit: orgUnit.trim(),
          email: cleanEmail,
          password,
          role,
        });
        if (!res.ok || !res.user) {
          setErrorMsg(res.error || "Đăng ký tài khoản không thành công.");
          return;
        }
        onServerAuthenticated(res.user, {
          claimedLegacy: res.claimedLegacy,
          isNewAccount: !res.claimedLegacy,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLocalSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setErrorMsg("Vui lòng nhập Email giảng viên để tách riêng dữ liệu lưu trên máy này.");
      return;
    }
    onLocalSignIn({
      displayName: displayName.trim() || cleanEmail.split("@")[0],
      email: cleanEmail,
      orgUnit: orgUnit.trim(),
      role,
    });
  };

  if (isCheckingSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm px-8 py-7 flex flex-col items-center gap-3 text-center max-w-sm w-full">
          <VutechLogo className="w-14 h-14" />
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1E3A8A]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Đang kiểm tra phiên đăng nhập Giảng viên...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-white border border-slate-200/90 rounded-2xl shadow-lg shadow-slate-900/5 overflow-hidden animate-slide-up">
        {/* Distinct Navy Brand Header */}
        <div className="bg-gradient-to-r from-[#162A5E] via-[#1C3578] to-[#1E3A8A] text-white border-b border-[#12224D] px-6 py-5 sm:px-8 sm:py-6 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
          <VutechLogo className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 drop-shadow-sm" />
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-white flex flex-wrap items-center gap-2 leading-snug">
              <span>Trường Đại học Công nghệ Kỹ thuật Vinh — VUTECH</span>
              {isTestSite && (
                <span className="px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide bg-blue-100/95 text-[#162A5E] rounded-md">
                  TEST · dev
                </span>
              )}
            </h1>
            <p className="text-sm text-blue-100 font-semibold mt-1">
              AI Agent Chuyển đổi số Học liệu · Soạn bài giảng chuẩn PLO/CLO
            </p>
            <p className="text-xs text-blue-200/85 mt-1 italic">
              “Giữ vững truyền thống – Đổi mới sáng tạo – Làm chủ công nghệ – Vươn tới tương lai”
            </p>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-6 sm:p-8 space-y-5">
          {/* DB Account Privacy Notice */}
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-start gap-2.5 ${
              isServerAuth
                ? "bg-emerald-50/75 border-emerald-200 text-emerald-950"
                : "bg-blue-50/75 border-blue-200 text-slate-800"
            }`}
          >
            {isServerAuth ? (
              <Database className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <Lock className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
            )}
            <div className="leading-relaxed">
              {isServerAuth ? (
                <>
                  <strong className="font-bold text-emerald-900">
                    Lưu trữ riêng tư theo tài khoản Giảng viên (PostgreSQL):
                  </strong>{" "}
                  Toàn bộ bộ PLO, Mẫu bài giảng, Học phần, Lịch dạy và Bài giảng đã tạo được bảo vệ bằng mật khẩu và đồng bộ tự động khi Thầy/Cô đăng nhập trên bất kỳ máy tính nào.
                </>
              ) : (
                <>
                  <strong className="font-bold text-[#1E3A8A]">
                    Chế độ cục bộ trình duyệt:
                  </strong>{" "}
                  Máy chủ hiện chưa cấu hình PostgreSQL — dữ liệu được lưu riêng theo Email giảng viên ngay trên trình duyệt này.
                </>
              )}
            </div>
          </div>

          {/* Tabs: Đăng nhập / Đăng ký (Server Auth Mode) */}
          {isServerAuth && (
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 border border-slate-200 rounded-xl">
              <button
                type="button"
                onClick={() => switchTab("login")}
                className={`h-9 inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                  tab === "login"
                    ? "bg-[#1E3A8A] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>Đăng nhập</span>
              </button>
              <button
                type="button"
                onClick={() => switchTab("register")}
                className={`h-9 inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                  tab === "register"
                    ? "bg-[#1E3A8A] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                }`}
              >
                <UserPlus className="w-4 h-4" />
                <span>Đăng ký tài khoản mới</span>
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>
              {needsPasswordSetup && (
                <button
                  type="button"
                  onClick={() => {
                    setTab("register");
                    setErrorMsg(null);
                    setNeedsPasswordSetup(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1E3A8A] hover:bg-[#1E40AF] text-white font-semibold rounded-lg text-xs"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Đặt mật khẩu cho email này ngay (giữ 100% bài cũ)</span>
                </button>
              )}
            </div>
          )}

          {isServerAuth ? (
            <form onSubmit={(e) => void handleServerSubmit(e)} className="space-y-4">
              {tab === "register" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="reg-name-input"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Họ và tên Giảng viên <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="reg-name-input"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="VD: TS. Nguyễn Văn A"
                      autoComplete="name"
                      className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-org-input"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Khoa / Bộ môn
                    </label>
                    <input
                      id="reg-org-input"
                      type="text"
                      value={orgUnit}
                      onChange={(e) => setOrgUnit(e.target.value)}
                      placeholder="VD: Khoa Điện - Điện tử"
                      className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                    />
                  </div>
                </div>
              )}

              <div className={`grid grid-cols-1 ${tab === "register" ? "sm:grid-cols-2" : ""} gap-3.5`}>
                <div>
                  <label
                    htmlFor="auth-email-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email tài khoản <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="auth-email-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="VD: nguyenvana@vutech.edu.vn"
                    autoComplete="email"
                    autoFocus
                    className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                  />
                </div>

                {tab === "register" && (
                  <div>
                    <label
                      htmlFor="reg-role-select"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Vai trò làm việc
                    </label>
                    <select
                      id="reg-role-select"
                      value={role}
                      onChange={(e) => setRole(e.target.value as LecturerRole)}
                      className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                    >
                      <option value="lecturer">Giảng viên</option>
                      <option value="reviewer">Người duyệt (Khoa / Bộ môn)</option>
                      <option value="student">Sinh viên (Tham khảo)</option>
                    </select>
                  </div>
                )}
              </div>

              <div className={`grid grid-cols-1 ${tab === "register" ? "sm:grid-cols-2" : ""} gap-3.5`}>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="auth-password-input"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Mật khẩu <span className="text-red-500">*</span>
                    </label>
                    {tab === "login" && (
                      <button
                        type="button"
                        onClick={() => setShowForgotHelp((v) => !v)}
                        className="text-[11px] font-semibold text-[#1E3A8A] hover:underline"
                      >
                        Quên mật khẩu?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password-input"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        tab === "register"
                          ? "Tối thiểu 6 ký tự"
                          : "Nhập mật khẩu tài khoản"
                      }
                      autoComplete={
                        tab === "register" ? "new-password" : "current-password"
                      }
                      className="w-full h-10 pl-3 pr-10 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {tab === "login" && showForgotHelp && (
                    <div className="mt-2 p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-[11px] text-slate-700 leading-relaxed">
                      <strong className="text-[#1E3A8A]">Khôi phục mật khẩu nhanh:</strong>{" "}
                      Thầy/Cô liên hệ quản trị kỹ thuật (<strong>Lê Văn Vinh · 0915.968.366</strong>) đọc Email tài khoản để được đặt lại mật khẩu mới trong 5 giây — toàn bộ giáo án, mẫu và lịch dạy đã lưu được giữ nguyên 100%.
                    </div>
                  )}
                </div>

                {tab === "register" && (
                  <div>
                    <label
                      htmlFor="reg-confirm-input"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Nhập lại mật khẩu <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="reg-confirm-input"
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại giống mật khẩu trên"
                      autoComplete="new-password"
                      className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 inline-flex items-center justify-center gap-2 px-5 bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-55 text-white rounded-lg shadow-2xs text-sm font-semibold transition-colors"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : tab === "login" ? (
                    <LogIn className="w-4 h-4 shrink-0" />
                  ) : (
                    <UserPlus className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {isSubmitting
                      ? "Đang xác thực..."
                      : tab === "login"
                        ? "Đăng nhập vào kho học liệu"
                        : "Tạo tài khoản & Bắt đầu"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onOpenGeminiKeyModal}
                  className={`h-10 inline-flex items-center justify-center gap-2 px-4 text-sm font-medium rounded-lg border transition-colors ${
                    isGeminiConnected
                      ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100/80 border-emerald-200"
                      : "text-slate-700 bg-white hover:bg-slate-50 border-slate-300"
                  }`}
                >
                  {isGeminiConnected ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Đã kết nối Gemini ({activeModel})</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                      <span>Kết nối Gemini API Key</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* Fallback offline/local-only mode when DATABASE_URL is not configured */
            <form onSubmit={handleLocalSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label
                    htmlFor="local-name-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Họ và tên Giảng viên
                  </label>
                  <input
                    id="local-name-input"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="VD: TS. Nguyễn Văn A"
                    autoFocus
                    className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="local-email-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email Giảng viên <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="local-email-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="VD: nguyenvana@vutech.edu.vn"
                    className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="local-role-select"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Vai trò làm việc
                  </label>
                  <select
                    id="local-role-select"
                    value={role}
                    onChange={(e) => setRole(e.target.value as LecturerRole)}
                    className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                  >
                    <option value="lecturer">Giảng viên</option>
                    <option value="reviewer">Người duyệt (Khoa / BM)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
                <button
                  type="submit"
                  className="h-10 inline-flex items-center justify-center gap-2 px-5 bg-[#1E3A8A] hover:bg-[#1E40AF] text-white rounded-lg shadow-2xs text-sm font-semibold transition-colors"
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>Vào hệ thống (Chế độ cục bộ)</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenGeminiKeyModal}
                  className={`h-10 inline-flex items-center justify-center gap-2 px-4 text-sm font-medium rounded-lg border transition-colors ${
                    isGeminiConnected
                      ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100/80 border-emerald-200"
                      : "text-slate-700 bg-white hover:bg-slate-50 border-slate-300"
                  }`}
                >
                  <KeyRound className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                  <span>
                    {isGeminiConnected
                      ? `Đã kết nối Gemini (${activeModel})`
                      : "Kết nối Gemini API Key"}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Feature Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-4 border-t border-slate-100 text-xs text-slate-600">
            <div className="flex items-start gap-2">
              <Layers className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-800">Lưu riêng 3 Tầng:</strong> PLO, Mẫu .docx, Học phần &amp; Lịch dạy không mất khi đổi máy.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-800">6 Agents &amp; AI Check:</strong> Tự kiểm 12 luật + Rubric 28đ, chỉ 5–6 lượt API/bài.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <PencilLine className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-800">Bảo vệ riêng tư:</strong> API Key lưu tại máy GV; bài giảng khóa theo tài khoản.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              Hỗ trợ kỹ thuật: <strong className="text-slate-700">Lê Văn Vinh</strong> · 0915.968.366
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
