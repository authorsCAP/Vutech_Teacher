import React, { useRef } from "react";
import { CheckCircle2, Download, KeyRound, LogOut, Upload } from "lucide-react";
import type { GoogleLecturerUser } from "../types/vutech";
import { isTestDeploymentSite } from "../utils/envBadge";
import { VutechLogo } from "./VutechLogo";

interface TopBarProps {
  currentUser: GoogleLecturerUser;
  isGeminiConnected: boolean;
  activeModel: string;
  availableModels: string[];
  onSignOut: () => void;
  onOpenAuthModal: () => void;
  onSelectModel: (model: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentUser,
  isGeminiConnected,
  activeModel,
  availableModels,
  onSignOut,
  onOpenAuthModal,
  onSelectModel,
  onExportBackup,
  onImportBackup,
}) => {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const isTestSite = isTestDeploymentSite();

  return (
    <header className="shrink-0 bg-[#1E3A8A] text-white border-b border-blue-950/80 px-3 sm:px-5 py-2.5 shadow-xs">
      <div className="w-full flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
        {/* Brand */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          <VutechLogo className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 shadow-xs" />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-white flex items-center gap-2 min-w-0 leading-tight">
              <span className="truncate hidden md:inline">
                ĐH CÔNG NGHỆ KỸ THUẬT VINH - VUTECH · AI CHUYỂN ĐỔI SỐ HỌC LIỆU
              </span>
              <span className="truncate md:hidden">
                VUTECH · AI Học liệu số
              </span>
              {isTestSite && (
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-amber-400 text-slate-950 rounded shrink-0">
                  TEST · dev
                </span>
              )}
            </h1>
            <p className="text-[11px] sm:text-xs text-blue-100/90 truncate mt-0.5 hidden sm:block">
              Hệ thống 6 AI Agents soạn học liệu đa định dạng chuẩn PLO/CLO · vutech.edu.vn
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap sm:flex-nowrap justify-end">
          <button
            type="button"
            onClick={onExportBackup}
            title="Sao lưu toàn bộ PLO, Mẫu, Học phần và Học liệu ra tệp .json"
            className="h-8 sm:h-9 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium text-blue-50 bg-blue-900/60 hover:bg-blue-800 border border-blue-700/80 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Sao lưu</span>
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            title="Khôi phục dữ liệu từ tệp sao lưu .json"
            className="h-8 sm:h-9 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium text-blue-50 bg-blue-900/60 hover:bg-blue-800 border border-blue-700/80 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Khôi phục</span>
          </button>

          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportBackup(file);
              e.target.value = "";
            }}
          />

          {isGeminiConnected && availableModels.length > 0 && (
            <select
              value={activeModel}
              onChange={(e) => onSelectModel(e.target.value)}
              aria-label="Mô hình Gemini đang hoạt động"
              title={`Mô hình đang dùng: ${activeModel}`}
              className="h-8 sm:h-9 max-w-[140px] sm:max-w-[175px] px-2 text-xs font-mono text-slate-900 bg-white border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              {availableModels.map((modelId) => (
                <option key={modelId} value={modelId}>
                  {modelId}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={onOpenAuthModal}
            title={
              isGeminiConnected
                ? `Đã kết nối Gemini Key (${activeModel})`
                : "Kết nối Gemini API Key cá nhân"
            }
            className={`h-8 sm:h-9 inline-flex items-center gap-1.5 px-2.5 sm:px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              isGeminiConnected
                ? "bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100"
                : "bg-amber-400 text-slate-950 hover:bg-amber-300 shadow-xs"
            }`}
          >
            {isGeminiConnected ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="hidden sm:inline">API Key</span>
              </>
            ) : (
              <>
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                <span>Kết nối Key</span>
              </>
            )}
          </button>

          {/* Lecturer Profile Pill */}
          <div className="h-8 sm:h-9 inline-flex items-center gap-2 pl-1.5 pr-1 bg-blue-950/70 border border-blue-700/80 rounded-lg shrink-0">
            {currentUser.photoURL ? (
              <img
                src={currentUser.photoURL}
                alt={currentUser.displayName}
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-full object-cover border border-blue-300 shrink-0"
              />
            ) : (
              <div className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center shrink-0">
                {(currentUser.displayName || currentUser.email || "G").charAt(0).toUpperCase()}
              </div>
            )}
            <div className="hidden 2xl:block text-left leading-tight max-w-[140px]">
              <div className="text-[11px] font-semibold text-white truncate">
                {currentUser.displayName}
              </div>
              <div className="text-[10px] text-blue-200 truncate">
                {currentUser.email}
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title={`Đăng xuất (${currentUser.displayName})`}
              aria-label="Đăng xuất phiên giảng viên"
              className="p-1.5 text-blue-200 hover:text-white hover:bg-blue-800 rounded-md transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
