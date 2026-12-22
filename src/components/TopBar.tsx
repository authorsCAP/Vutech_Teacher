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
    <header className="shrink-0 bg-white/95 backdrop-blur-md text-slate-900 border-t-[3px] border-t-[#1E3A8A] border-b border-slate-200 px-3 sm:px-5 py-2.5 z-40">
      <div className="w-full flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 sm:gap-4">
        {/* Brand + Left Panel Toggle */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggleLeftPanel}
            title={
              isLeftPanelOpen
                ? "Thu gọn cột Tài nguyên 3 tầng"
                : "Mở cột Tài nguyên 3 tầng"
            }
            aria-label={
              isLeftPanelOpen ? "Thu gọn cột Tài nguyên" : "Mở cột Tài nguyên"
            }
            className={`hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors shrink-0 ${
              isLeftPanelOpen
                ? "bg-blue-50/70 border-blue-200 text-[#1E3A8A] hover:bg-blue-100/70"
                : "bg-white border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50"
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <VutechLogo className="w-9 h-9 shrink-0" />

          <div className="min-w-0 flex-1">
            <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2 min-w-0 leading-tight">
              <span className="truncate hidden md:inline">
                VUTECH · AI Chuyển đổi số Học liệu
              </span>
              <span className="truncate md:hidden">VUTECH · AI Học liệu</span>
              {isTestSite && (
                <span className="px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide bg-amber-50 text-amber-800 border border-amber-300 rounded-md shrink-0">
                  TEST · dev
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-500 truncate hidden sm:block">
              Trường Đại học Công nghệ Kỹ thuật Vinh · Chuẩn đầu ra PLO/CLO
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap justify-end">
          {/* Backup / Restore group */}
          <div className="inline-flex items-center rounded-lg bg-slate-100/80 border border-slate-200 p-0.5">
            <button
              type="button"
              onClick={onExportBackup}
              title="Sao lưu toàn bộ dữ liệu ra tệp .json"
              className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-white rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Sao lưu</span>
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              title="Khôi phục dữ liệu từ tệp .json"
              className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-white rounded-md transition-colors whitespace-nowrap"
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

          {/* Model Selector */}
          {isGeminiConnected && availableModels.length > 0 && (
            <select
              value={activeModel}
              onChange={(e) => onSelectModel(e.target.value)}
              aria-label="Mô hình Gemini đang hoạt động"
              title={`Mô hình AI đang dùng: ${activeModel}`}
              className="h-9 max-w-[140px] sm:max-w-[180px] px-2.5 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:border-[#1E3A8A] transition-colors"
            >
              {availableModels.map((modelId) => (
                <option key={modelId} value={modelId}>
                  {modelId}
                </option>
              ))}
            </select>
          )}

          {/* API Key Status / CTA */}
          <button
            type="button"
            onClick={onOpenAuthModal}
            title={
              isGeminiConnected
                ? `Đã kết nối Gemini API Key (${activeModel})`
                : "Kết nối Gemini API Key cá nhân"
            }
            className={`h-9 inline-flex items-center gap-1.5 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              isGeminiConnected
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100/80"
                : "bg-[#1E3A8A] text-white hover:bg-[#1E40AF] shadow-2xs"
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
                <span>Kết nối API Key</span>
              </>
            )}
          </button>

          {/* Lecturer Profile Pill */}
          <div className="h-9 inline-flex items-center gap-2 pl-1.5 pr-1 bg-slate-50 border border-slate-200 rounded-lg shrink-0">
            {currentUser.photoURL ? (
              <img
                src={currentUser.photoURL}
                alt={currentUser.displayName}
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-6 h-6 rounded-full bg-[#1E3A8A] text-white font-semibold text-xs flex items-center justify-center shrink-0">
                {(currentUser.displayName || currentUser.email || "G")
                  .charAt(0)
                  .toUpperCase()}
              </div>
            )}
            <div className="hidden 2xl:block text-left leading-tight max-w-[140px]">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {currentUser.displayName}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {currentUser.email}
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title={`Đăng xuất (${currentUser.displayName})`}
              aria-label="Đăng xuất phiên giảng viên"
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-md transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Right Panel Toggle */}
          <button
            type="button"
            onClick={onToggleRightPanel}
            title={
              isRightPanelOpen
                ? "Thu gọn cột Học liệu & Xuất bản"
                : "Mở cột Học liệu & Xuất bản"
            }
            aria-label={
              isRightPanelOpen ? "Thu gọn cột Học liệu" : "Mở cột Học liệu"
            }
            className={`hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors shrink-0 ${
              isRightPanelOpen
                ? "bg-blue-50/70 border-blue-200 text-[#1E3A8A] hover:bg-blue-100/70"
                : "bg-white border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50"
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
