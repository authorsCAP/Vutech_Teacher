import React, { useRef } from "react";
import {
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  LogOut,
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
  onOpenTemplateModal: () => void;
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
  onOpenTemplateModal,
  onSignOut,
  onOpenAuthModal,
  onSelectModel,
  onExportBackup,
  onImportBackup,
}) => {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const isTestSite = isTestDeploymentSite();

  return (
    <header className="shrink-0 bg-[#1E3A8A] text-white border-b border-blue-950 px-4 sm:px-6 py-3">
      <div className="max-w-[1720px] mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <VutechLogo className="w-10 h-10 shrink-0 shadow-xs" />
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-bold tracking-tight text-white truncate flex items-center gap-2">
              <span className="truncate">
                VUTECH | AI Agent Chuyển đổi số Học liệu
              </span>
              {isTestSite && (
                <span className="px-2 py-0.5 text-xs font-bold uppercase tracking-wide bg-amber-400 text-slate-950 rounded shrink-0">
                  TEST · dev
                </span>
              )}
            </h1>
            <p className="text-xs text-blue-100/90 truncate">
              Trường Đại học Công nghệ Kỹ thuật Vinh · Chuẩn đầu ra PLO/CLO
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenTemplateModal}
            className="h-9 inline-flex items-center gap-1.5 px-3 text-[13px] font-semibold text-white bg-blue-800 hover:bg-blue-700 border border-blue-500/80 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4 text-amber-300 shrink-0" />
            <span>Mẫu &amp; Mô tả AI</span>
          </button>

          <button
            type="button"
            onClick={onExportBackup}
            title="Sao lưu toàn bộ dữ liệu ra tệp .json"
            className="h-9 inline-flex items-center gap-1.5 px-3 text-[13px] font-medium text-blue-50 bg-blue-900/70 hover:bg-blue-800 border border-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Sao lưu</span>
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            title="Khôi phục dữ liệu từ tệp .json"
            className="h-9 inline-flex items-center gap-1.5 px-3 text-[13px] font-medium text-blue-50 bg-blue-900/70 hover:bg-blue-800 border border-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Khôi phục</span>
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
              className="h-9 max-w-[185px] px-2.5 text-[13px] font-mono text-slate-900 bg-white border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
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
            className={`h-9 inline-flex items-center gap-1.5 px-3.5 text-[13px] font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              isGeminiConnected
                ? "bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100"
                : "bg-amber-400 text-slate-950 hover:bg-amber-300"
            }`}
          >
            {isGeminiConnected ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Gemini</span>
              </>
            ) : (
              <>
                <KeyRound className="w-4 h-4 shrink-0" />
                <span>Kết nối Gemini Key</span>
              </>
            )}
          </button>

          <div className="h-9 inline-flex items-center gap-2 pl-2 pr-1.5 bg-blue-950/75 border border-blue-700/80 rounded-lg">
            {currentUser.photoURL ? (
              <img
                src={currentUser.photoURL}
                alt={currentUser.displayName}
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-full object-cover border border-blue-300 shrink-0"
              />
            ) : (
              <div className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center shrink-0">
                {(currentUser.displayName || currentUser.email || "G")
                  .charAt(0)
                  .toUpperCase()}
              </div>
            )}
            <span className="hidden xl:inline text-[13px] font-medium text-white max-w-[140px] truncate">
              {currentUser.displayName}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              title={`Đăng xuất (${currentUser.email})`}
              aria-label="Đăng xuất"
              className="w-7 h-7 inline-flex items-center justify-center text-blue-200 hover:text-white hover:bg-blue-800 rounded-md transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
