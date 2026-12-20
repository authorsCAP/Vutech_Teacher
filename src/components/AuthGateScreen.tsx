import React, { useState } from "react";
import { CheckCircle2, KeyRound, Play, ShieldCheck } from "lucide-react";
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
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
        <div className="bg-[#1E3A8A] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-5">
          <VutechLogo className="w-16 h-16 shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight flex flex-wrap items-center gap-2">
              <span>TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH - VUTECH</span>
              {isTestSite && (
                <span className="px-2 py-0.5 text-xs font-bold uppercase tracking-wider bg-amber-400 text-slate-950 rounded">
                  TEST · dev
                </span>
              )}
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
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/30 focus:border-[#1E3A8A]"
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
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/30 focus:border-[#1E3A8A]"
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
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/30 focus:border-[#1E3A8A]"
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
