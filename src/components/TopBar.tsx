import React, { useRef } from "react";
import {
  CheckCircle2,
  Download,
  GraduationCap,
  KeyRound,
  LogOut,
  Sparkles,
  Upload,
} from "lucide-react";
import type { GoogleLecturerUser } from "../types/vutech";
import { isTestDeploymentSite } from "../utils/envBadge";
import { VutechLogo } from "./VutechLogo";

export type AppWorkspaceMode = "agents" | "obe";

interface TopBarProps {
  currentUser: GoogleLecturerUser;
  workspaceMode: AppWorkspaceMode;
  isGeminiConnected: boolean;
  activeModel: string;
  availableModels: string[];
  onChangeWorkspaceMode: (mode: AppWorkspaceMode) => void;
  onSignOut: () => void;
  onOpenAuthModal: () => void;
  onSelectModel: (model: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentUser,
  workspaceMode,
  isGeminiConnected,
  activeModel,
  availableModels,
  onChangeWorkspaceMode,
  onSignOut,
  onOpenAuthModal,
  onSelectModel,
  onExportBackup,
  onImportBackup,
}) => {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const isTestSite = isTestDeploymentSite();

  return (
    <header className="shrink-0 bg-[#1E3A8A] text-white border-b border-blue-950 px-4 sm:px-6 py-2.5">
      <div className="max-w-[1680px] mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <VutechLogo className="w-10 h-10 shrink-0 shadow-xs" />
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-bold tracking-tight text-white truncate flex items-center gap-2">
              <span className="truncate">
                TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH - VUTECH | AI AGENT CHUYỂN ĐỔI SỐ HỌC LIỆU
              </span>
              {isTestSite && (
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-amber-400 text-slate-950 rounded shrink-0">
                  TEST · dev
                </span>
              )}
            </h1>
            <p className="text-xs text-blue-100 truncate">
              Hệ thống AI Agents soạn học liệu số đa định dạng chuẩn PLO/CLO · vutech.edu.vn
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Chuyển đổi không gian làm việc: 6 AI Agents <-> Xây dựng bài giảng OBE */}
          <div className="inline-flex items-center p-0.5 bg-blue-950/75 border border-blue-700 rounded-lg">
            <button
              type="button"
              onClick={() => onChangeWorkspaceMode("agents")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                workspaceMode === "agents"
                  ? "bg-white text-[#1E3A8A]"
                  : "text-blue-100 hover:text-white"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>6 AI Agents</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeWorkspaceMode("obe")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                workspaceMode === "obe"
                  ? "bg-amber-400 text-slate-950"
                  : "text-blue-100 hover:text-white"
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Xây dựng bài giảng OBE</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onExportBackup}
            title="Sao lưu toàn bộ PLO, Mẫu, Học phần và Học liệu ra tệp .json"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-blue-50 bg-blue-900/60 hover:bg-blue-800 border border-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Sao lưu</span>
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            title="Khôi phục dữ liệu từ tệp sao lưu .json"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-blue-50 bg-blue-900/60 hover:bg-blue-800 border border-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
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
              className="max-w-[170px] px-2 py-1.5 text-xs font-mono text-slate-900 bg-white border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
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
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              isGeminiConnected
                ? "bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100"
                : "bg-amber-400 text-slate-950 hover:bg-amber-300"
            }`}
          >
            {isGeminiConnected ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>Gemini ({activeModel})</span>
              </>
            ) : (
              <>
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                <span>Kết nối Gemini Key</span>
              </>
            )}
          </button>

          {/* Phiên làm việc Giảng viên */}
          <div className="inline-flex items-center gap-2 pl-2 pr-1.5 py-1 bg-blue-950/70 border border-blue-700/80 rounded-lg">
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
            <div className="hidden xl:block text-left leading-tight max-w-[160px]">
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
              title={`Đăng xuất (${currentUser.email})`}
              aria-label="Đăng xuất phiên làm việc"
              className="p-1 text-blue-200 hover:text-white hover:bg-blue-800 rounded transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
