import React, { useRef } from "react";
import {
  CheckCircle2,
  Download,
  KeyRound,
  LogOut,
  PanelLeft,
  PanelRight,
  Upload,
} from "lucide-react";
import type { GoogleLecturerUser } from "../types/vutech";
import { isTestDeploymentSite } from "../utils/envBadge";
import { VutechLogo } from "./VutechLogo";

interface TopBarProps {
  currentUser: GoogleLecturerUser;
  isGeminiConnected: boolean;
  activeModel: string;
  availableModels: string[];
  isLeftPanelOpen: boolean;
  isRightPanelOpen: boolean;
  onToggleLeftPanel: () => void;
  onToggleRightPanel: () => void;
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
  isLeftPanelOpen,
  isRightPanelOpen,
  onToggleLeftPanel,
  onToggleRightPanel,
  onSignOut,
  onOpenAuthModal,
  onSelectModel,
  onExportBackup,
  onImportBackup,
}) => {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const isTestSite = isTestDeploymentSite();

  return (
    <header className="shrink-0 bg-gradient-to-r from-[#172E6E] via-[#1E3A8A] to-[#1D4ED8] text-white border-b border-blue-950/60 px-3 sm:px-4 py-2 shadow-sm z-40">
      <div className="w-full flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-3">
        {/* Brand + Left Panel Toggle */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggleLeftPanel}
            title={isLeftPanelOpen ? "Thu gọn cột Tài nguyên 3 tầng" : "Mở cột Tài nguyên 3 tầng"}
            aria-label={isLeftPanelOpen ? "Thu gọn cột Tài nguyên" : "Mở cột Tài nguyên"}
            className={`hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors shrink-0 ${
              isLeftPanelOpen
                ? "bg-white/15 border-white/25 text-white hover:bg-white/20"
                : "bg-blue-950/40 border-white/15 text-blue-200 hover:text-white hover:bg-white/15"
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <VutechLogo className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 drop-shadow-xs" />

          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[13.5px] sm:text-[15px] font-bold tracking-tight text-white flex items-center gap-2 min-w-0 leading-tight">
              <span className="truncate hidden md:inline">
                VUTECH · AI AGENT CHUYỂN ĐỔI SỐ HỌC LIỆU
              </span>
              <span className="truncate md:hidden">VUTECH · AI Học liệu số</span>
              {isTestSite && (
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-amber-400 text-slate-950 rounded-md shrink-0 shadow-xs">
                  TEST · dev
                </span>
              )}
            </h1>
            <p className="text-[11px] text-blue-100/85 truncate hidden sm:block">
              Trường ĐH Công nghệ Kỹ thuật Vinh · Chuẩn đầu ra PLO/CLO
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap sm:flex-nowrap justify-end">
          <div className="inline-flex items-center rounded-lg bg-white/10 border border-white/15 p-0.5">
            <button
              type="button"
              onClick={onExportBackup}
              title="Sao lưu toàn bộ dữ liệu ra tệp .json"
              className="h-7 sm:h-8 inline-flex items-center gap-1.5 px-2 sm:px-2.5 text-xs font-medium text-blue-50 hover:bg-white/15 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Sao lưu</span>
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              title="Khôi phục dữ liệu từ tệp .json"
              className="h-7 sm:h-8 inline-flex items-center gap-1.5 px-2 sm:px-2.5 text-xs font-medium text-blue-50 hover:bg-white/15 rounded-md transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Khôi phục</span>
            </button>
          </div>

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
              title={`Mô hình AI đang dùng: ${activeModel}`}
              className="h-8 sm:h-9 max-w-[135px] sm:max-w-[175px] px-2.5 text-xs font-mono text-slate-900 bg-white border border-blue-200 rounded-lg shadow-2xs focus:outline-none focus:ring-2 focus:ring-amber-400"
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
                ? `Đã kết nối Gemini API Key (${activeModel})`
                : "Kết nối Gemini API Key cá nhân"
            }
            className={`h-8 sm:h-9 inline-flex items-center gap-1.5 px-2.5 sm:px-3 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
              isGeminiConnected
                ? "bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100 shadow-2xs"
                : "bg-amber-400 text-slate-950 hover:bg-amber-300 shadow-sm"
            }`}
          >
            {isGeminiConnected ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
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
          <div className="h-8 sm:h-9 inline-flex items-center gap-2 pl-1.5 pr-1 bg-blue-950/55 border border-white/15 rounded-lg shrink-0">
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
            <div className="hidden 2xl:block text-left leading-tight max-w-[135px]">
              <div className="text-[11px] font-semibold text-white truncate">
                {currentUser.displayName}
              </div>
              <div className="text-[10px] text-blue-200/85 truncate">
                {currentUser.email}
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title={`Đăng xuất (${currentUser.displayName})`}
              aria-label="Đăng xuất phiên giảng viên"
              className="p-1.5 text-blue-200 hover:text-white hover:bg-white/15 rounded-md transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Right Panel Toggle */}
          <button
            type="button"
            onClick={onToggleRightPanel}
            title={isRightPanelOpen ? "Thu gọn cột Học liệu & Xuất bản" : "Mở cột Học liệu & Xuất bản"}
            aria-label={isRightPanelOpen ? "Thu gọn cột Học liệu" : "Mở cột Học liệu"}
            className={`hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors shrink-0 ${
              isRightPanelOpen
                ? "bg-white/15 border-white/25 text-white hover:bg-white/20"
                : "bg-blue-950/40 border-white/15 text-blue-200 hover:text-white hover:bg-white/15"
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
