import React, { useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Layers,
  PencilLine,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { LecturerRole } from "../types/vutech";
import { isTestDeploymentSite } from "../utils/envBadge";
import { VutechLogo } from "./VutechLogo";

interface AuthGateScreenProps {
  isGeminiConnected: boolean;
  activeModel: string;
  onLocalSignIn: (profile: {
    displayName: string;
    email?: string;
    role?: LecturerRole;
  }) => void;
  onOpenGeminiKeyModal: () => void;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  isGeminiConnected,
  activeModel,
  onLocalSignIn,
  onOpenGeminiKeyModal,
}) => {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<LecturerRole>("lecturer");
  const isTestSite = isTestDeploymentSite();

  const handleLocalSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onLocalSignIn({
      displayName: displayName.trim(),
      email: email.trim(),
      role,
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-white border border-slate-200/90 rounded-2xl shadow-lg shadow-slate-900/5 overflow-hidden animate-slide-up">
        {/* Distinct Navy Brand Header (matches TopBar) */}
        <div className="bg-gradient-to-r from-[#162A5E] via-[#1C3578] to-[#1E3A8A] text-white border-b border-[#12224D] px-6 py-6 sm:px-8 sm:py-7 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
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
        <div className="p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Bắt đầu phiên làm việc Giảng viên
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Nhập họ tên (hoặc để trống để vào nhanh) rồi nhấn{" "}
              <strong className="font-semibold text-slate-900">Vào hệ thống</strong> để sử dụng ngay 6 AI Agents soạn học liệu đa định dạng.
            </p>
          </div>

          <form onSubmit={handleLocalSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="lecturer-name-input"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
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
                  className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="lecturer-email-input"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Email / Khoa{" "}
                  <span className="font-normal text-slate-400">(tùy chọn)</span>
                </label>
                <input
                  id="lecturer-email-input"
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="VD: giangvien@vutech.edu.vn"
                  className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="lecturer-role-select"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Vai trò làm việc
                </label>
                <select
                  id="lecturer-role-select"
                  value={role}
                  onChange={(e) => setRole(e.target.value as LecturerRole)}
                  className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A] transition-colors"
                >
                  <option value="lecturer">Giảng viên</option>
                  <option value="reviewer">Người duyệt (Khoa/BM)</option>
                  <option value="admin">Quản trị đào tạo</option>
                  <option value="student">Sinh viên (Chỉ xem)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
              <button
                type="submit"
                className="h-10 inline-flex items-center justify-center gap-2 px-5 bg-[#1E3A8A] hover:bg-[#1E40AF] text-white rounded-lg shadow-2xs text-sm font-semibold transition-colors"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>Vào hệ thống soạn bài giảng</span>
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
                    <KeyRound className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>Cấu hình sẵn Gemini API Key</span>
                  </>
                )}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-5 border-t border-slate-200 text-xs text-slate-600">
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                <Layers className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                <span>Tài nguyên 3 Tầng</span>
              </div>
              <p className="leading-relaxed">
                Nạp PLO, khóa 100% mẫu DOCX gốc, Đề cương &amp; Lịch trình tự trừ ngày lễ.
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                <Sparkles className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                <span>6 AI Agents</span>
              </div>
              <p className="leading-relaxed">
                Xuất .docx đúng mẫu, Slide .pptx, PDF/JPG, Audio .mp3 và Video 3C .mp4.
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                <PencilLine className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                <span>Kiểm · Sửa · V.1</span>
              </div>
              <p className="leading-relaxed">
                Kiểm định AI, sửa theo đoạn, so sánh Diff và đóng băng bản duyệt bất biến.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Dữ liệu lưu cục bộ an toàn trên trình duyệt của giảng viên.</span>
            </div>
            <div>
              Đóng góp ý kiến: <strong className="font-semibold text-slate-700">Lê Văn Vinh</strong> ·{" "}
              <strong className="font-semibold text-slate-700">0915.968.366</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
