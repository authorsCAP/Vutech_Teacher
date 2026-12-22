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
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50/50 to-slate-100 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-white border border-slate-200/90 rounded-2xl shadow-xl shadow-slate-900/5 overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#172E6E] via-[#1E3A8A] to-[#1D4ED8] text-white p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
          <VutechLogo className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 drop-shadow-sm" />
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-bold tracking-tight flex flex-wrap items-center gap-2 leading-snug">
              <span>TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH - VUTECH</span>
              {isTestSite && (
                <span className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-amber-400 text-slate-950 rounded-md shadow-xs">
                  TEST · dev
                </span>
              )}
            </h1>
            <p className="text-xs sm:text-[13px] text-amber-300 font-semibold mt-1 tracking-wide">
              AI AGENT CHUYỂN ĐỔI SỐ HỌC LIỆU · SOẠN BÀI GIẢNG ĐA ĐỊNH DẠNG CHUẨN PLO/CLO
            </p>
            <p className="text-xs text-blue-100/90 mt-1.5 italic">
              “Giữ vững truyền thống – Đổi mới sáng tạo – Làm chủ công nghệ – Vươn tới tương lai”
            </p>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-5 sm:p-7 space-y-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-base font-bold text-slate-900">
              Bắt đầu phiên làm việc Giảng viên
            </h2>
            <p className="text-[13px] text-slate-600 leading-relaxed">
              Nhập họ tên (hoặc để trống để vào nhanh) rồi bấm{" "}
              <strong className="text-slate-800">Vào hệ thống</strong> để sử dụng ngay 6 AI Agents soạn bài giảng chuẩn mẫu VUTECH.
            </p>
          </div>

          <form onSubmit={handleLocalSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                  className="w-full h-10 px-3 text-[13px] text-slate-900 bg-white border border-slate-300 rounded-xl hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="lecturer-email-input"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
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
                  className="w-full h-10 px-3 text-[13px] text-slate-900 bg-white border border-slate-300 rounded-xl hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="lecturer-role-select"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Vai trò làm việc
                </label>
                <select
                  id="lecturer-role-select"
                  value={role}
                  onChange={(e) => setRole(e.target.value as LecturerRole)}
                  className="w-full h-10 px-3 text-[13px] text-slate-900 bg-white border border-slate-300 rounded-xl hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A] transition-colors"
                >
                  <option value="lecturer">Giảng viên</option>
                  <option value="reviewer">Người duyệt (Khoa/BM)</option>
                  <option value="admin">Quản trị đào tạo</option>
                  <option value="student">Sinh viên (Chỉ xem)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 pt-1">
              <button
                type="submit"
                className="h-11 inline-flex items-center justify-center gap-2 px-6 bg-[#1E3A8A] hover:bg-blue-900 text-white rounded-xl shadow-sm text-sm font-semibold transition-all"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>Vào hệ thống soạn bài giảng</span>
              </button>

              <button
                type="button"
                onClick={onOpenGeminiKeyModal}
                className={`h-11 inline-flex items-center justify-center gap-2 px-4 text-[13px] font-semibold rounded-xl border transition-colors ${
                  isGeminiConnected
                    ? "text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border-emerald-200"
                    : "text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border-blue-200"
                }`}
              >
                {isGeminiConnected ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Đã kết nối Gemini ({activeModel})</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span>Cấu hình sẵn Gemini API Key</span>
                  </>
                )}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-200/80 text-xs text-slate-600">
            <div className="p-3.5 bg-slate-50/90 border border-slate-200/80 rounded-xl space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#1E3A8A]">
                <Layers className="w-4 h-4 shrink-0" />
                <span>1. Tài nguyên 3 Tầng</span>
              </div>
              <p className="leading-relaxed">
                Nạp PLO, khóa 100% mẫu DOCX VUTECH, Đề cương &amp; Lịch trình tự trừ ngày lễ.
              </p>
            </div>
            <div className="p-3.5 bg-slate-50/90 border border-slate-200/80 rounded-xl space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#1E3A8A]">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>2. 6 AI Agents &amp; Đa định dạng</span>
              </div>
              <p className="leading-relaxed">
                Xuất .docx đúng mẫu gốc, Slide .pptx, PDF/JPG, Audio .mp3 và Video 3C .mp4.
              </p>
            </div>
            <div className="p-3.5 bg-slate-50/90 border border-slate-200/80 rounded-xl space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#1E3A8A]">
                <PencilLine className="w-4 h-4 shrink-0" />
                <span>3. Kiểm · Sửa &amp; Phiên bản</span>
              </div>
              <p className="leading-relaxed">
                Kiểm định AI, sửa theo đoạn, so sánh Diff và đóng băng bản duyệt V.1, V.2, V.3.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#1E3A8A] shrink-0" />
              <span>Dữ liệu học liệu lưu cục bộ an toàn trên trình duyệt.</span>
            </div>
            <div>
              Đóng góp ý kiến: <strong className="text-slate-700">Lê Văn Vinh</strong> ·{" "}
              <strong className="text-slate-700">0915.968.366</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
