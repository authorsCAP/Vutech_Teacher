import React, { useRef } from "react";
import {
  CheckCircle2,
  Database,
  Download,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  PanelLeft,
  PanelRight,
  RefreshCw,
  Upload,
} from "lucide-react";
import type { DbSyncState, GoogleLecturerUser } from "../types/vutech";
import { isTestDeploymentSite } from "../utils/envBadge";
import { VutechLogo } from "./VutechLogo";

interface TopBarProps {
  currentUser: GoogleLecturerUser;
  dbSyncState: DbSyncState;
  isGeminiConnected: boolean;
  activeModel: string;
  availableModels: string[];
  isLeftPanelOpen: boolean;
  isRightPanelOpen: boolean;
  onToggleLeftPanel: () => void;
  onToggleRightPanel: () => void;
  onSyncDbNow: () => void;
  onSignOut: () => void;
  canChangePassword?: boolean;
  onOpenChangePassword?: () => void;
  onOpenAuthModal: () => void;
  onSelectModel: (model: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentUser,
  dbSyncState,
  isGeminiConnected,
  activeModel,
  availableModels,
  isLeftPanelOpen,
  isRightPanelOpen,
  onToggleLeftPanel,
  onToggleRightPanel,
  onSyncDbNow,
  onSignOut,
  canChangePassword = false,
  onOpenChangePassword,
  onOpenAuthModal,
  onSelectModel,
  onExportBackup,
  onImportBackup,
}) => {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const isTestSite = isTestDeploymentSite();
  const isRemoteDbActive =
    dbSyncState.provider === "postgresql" && dbSyncState.connected;
  const lastSavedText = dbSyncState.lastSavedAt
    ? new Date(dbSyncState.lastSavedAt).toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
  const dbTooltip = dbSyncState.error
    ? `Lỗi đồng bộ CSDL: ${dbSyncState.error} (đã lưu an toàn cục bộ)`
    : isRemoteDbActive
      ? `${dbSyncState.label}${lastSavedText ? ` · Đồng bộ lúc ${lastSavedText}` : ""} — Nhấn để đồng bộ ngay`
      : `${dbSyncState.label}${lastSavedText ? ` · Đã lưu lúc ${lastSavedText}` : ""} — Cấu hình DATABASE_URL trên Vercel hoặc Server trường để đồng bộ đa thiết bị`;

  return (
    <header className="shrink-0 bg-gradient-to-r from-[#162A5E] via-[#1C3578] to-[#1E3A8A] text-white border-b border-[#12224D] px-3 sm:px-5 py-3 shadow-sm z-40">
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
                ? "bg-white/15 border-white/25 text-white hover:bg-white/25"
                : "bg-white/5 border-white/15 text-blue-200 hover:text-white hover:bg-white/15"
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <VutechLogo className="w-9 h-9 shrink-0 drop-shadow-xs" />

          <div className="min-w-0 flex-1">
            <h1 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2 min-w-0 leading-snug">
              <span className="truncate hidden md:inline">
                VUTECH · AI Chuyển đổi số Học liệu
              </span>
              <span className="truncate md:hidden">VUTECH · AI Học liệu</span>
              {isTestSite && (
                <span className="px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide bg-blue-100/95 text-[#162A5E] rounded-md shrink-0">
                  TEST · dev
                </span>
              )}
            </h1>
            <p className="text-xs text-blue-100/85 truncate hidden sm:block mt-1 leading-normal">
              Trường Đại học Công nghệ Kỹ thuật Vinh · Chuẩn đầu ra PLO/CLO
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap justify-end">
          {/* DB Sync Status Pill */}
          <button
            type="button"
            onClick={onSyncDbNow}
            disabled={dbSyncState.syncing}
            title={dbTooltip}
            className={`h-9 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              dbSyncState.error
                ? "bg-amber-500/20 border-amber-300/50 text-amber-100 hover:bg-amber-500/30"
                : isRemoteDbActive
                  ? "bg-emerald-500/20 border-emerald-300/45 text-emerald-100 hover:bg-emerald-500/30"
                  : "bg-white/10 border-white/15 text-blue-100 hover:bg-white/20"
            }`}
          >
            {dbSyncState.syncing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Database className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden md:inline">
              {dbSyncState.syncing
                ? "Đang lưu DB..."
                : isRemoteDbActive
                  ? "CSDL Server"
                  : "CSDL Cục bộ"}
            </span>
            {!dbSyncState.syncing && (
              <RefreshCw className="w-3 h-3 opacity-75 hidden xl:inline shrink-0" />
            )}
          </button>

          {/* Backup / Restore group */}
          <div className="inline-flex items-center rounded-lg bg-white/10 border border-white/15 p-0.5">
            <button
              type="button"
              onClick={onExportBackup}
              title="Sao lưu toàn bộ dữ liệu ra tệp .json"
              className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium text-blue-50 hover:bg-white/15 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Sao lưu</span>
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              title="Khôi phục dữ liệu từ tệp .json"
              className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium text-blue-50 hover:bg-white/15 rounded-md transition-colors whitespace-nowrap"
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
              className="h-9 max-w-[140px] sm:max-w-[180px] px-2.5 text-xs font-mono text-slate-900 bg-white/95 border border-white/30 hover:bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200 transition-colors"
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
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                : "bg-white text-[#162A5E] hover:bg-blue-50 shadow-xs"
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
          <div className="h-9 inline-flex items-center gap-2 pl-1.5 pr-1 bg-white/10 border border-white/15 rounded-lg shrink-0">
            {currentUser.photoURL ? (
              <img
                src={currentUser.photoURL}
                alt={currentUser.displayName}
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-full object-cover border border-white/40 shrink-0"
              />
            ) : (
              <div className="w-6 h-6 rounded-full bg-blue-100 text-[#162A5E] font-bold text-xs flex items-center justify-center shrink-0">
                {(currentUser.displayName || currentUser.email || "G")
                  .charAt(0)
                  .toUpperCase()}
              </div>
            )}
            <div className="hidden 2xl:block text-left leading-tight max-w-[140px]">
              <div className="text-xs font-semibold text-white truncate">
                {currentUser.displayName}
              </div>
              <div className="text-[11px] text-blue-100/80 truncate">
                {currentUser.email}
              </div>
            </div>
            {canChangePassword && onOpenChangePassword && (
              <button
                type="button"
                onClick={onOpenChangePassword}
                title="Đổi mật khẩu tài khoản"
                aria-label="Đổi mật khẩu tài khoản"
                className="p-1.5 text-blue-100 hover:text-white hover:bg-white/15 rounded-md transition-colors shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              title={`Đăng xuất (${currentUser.displayName})`}
              aria-label="Đăng xuất phiên giảng viên"
              className="p-1.5 text-blue-100 hover:text-white hover:bg-white/15 rounded-md transition-colors shrink-0"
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
                ? "Thu gọn cột Quản lý Phiên bản"
                : "Mở cột Quản lý Phiên bản"
            }
            aria-label={
              isRightPanelOpen
                ? "Thu gọn cột Quản lý Phiên bản"
                : "Mở cột Quản lý Phiên bản"
            }
            className={`hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors shrink-0 ${
              isRightPanelOpen
                ? "bg-white/15 border-white/25 text-white hover:bg-white/25"
                : "bg-white/5 border-white/15 text-blue-200 hover:text-white hover:bg-white/15"
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
