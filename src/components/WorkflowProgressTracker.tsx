import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import type { PipelineLogEntry } from "../types/vutech";
import {
  computeMacroWorkflowStages,
  type MacroStageInput,
} from "../utils/workflowProgress";

function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatLogTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(
    2,
    "0"
  )}:${String(d.getSeconds()).padStart(2, "0")}`;
}

interface WorkflowProgressTrackerProps extends MacroStageInput {
  pipelineStartedAt: number | null;
  pipelineFinishedDurationSec: number | null;
  sessionApiCalls: number;
  pipelineLogs: PipelineLogEntry[];
  onClearLogs?: () => void;
}

export const WorkflowProgressTracker: React.FC<WorkflowProgressTrackerProps> = ({
  hasPlo,
  hasTemplate,
  courseCount,
  agentSteps,
  pendingGate,
  selectedMaterial,
  isPipelineRunning,
  isRepairingQuality,
  isCheckingQuality,
  isRefining,
  isExportBusy,
  activeActivityLabel,
  pipelineStartedAt,
  pipelineFinishedDurationSec,
  sessionApiCalls,
  pipelineLogs,
  onClearLogs,
}) => {
  const isBusy =
    isPipelineRunning ||
    isRepairingQuality ||
    isCheckingQuality ||
    isRefining ||
    isExportBusy;

  const [elapsedSec, setElapsedSec] = useState(0);
  const [showLogPanel, setShowLogPanel] = useState(false);
  const logContainerRef = useRef<HTMLDivElement | null>(null);
  const prevBusyRef = useRef(false);

  useEffect(() => {
    if (!isBusy || !pipelineStartedAt) {
      return;
    }
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - pipelineStartedAt) / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [isBusy, pipelineStartedAt]);

  // Tự mở nhật ký khi bắt đầu chạy một tác vụ mới để giảng viên theo dõi ngay
  useEffect(() => {
    if (isBusy && !prevBusyRef.current) {
      setShowLogPanel(true);
    }
    prevBusyRef.current = isBusy;
  }, [isBusy]);

  // Cuộn mượt xuống dòng nhật ký mới nhất
  useEffect(() => {
    if (showLogPanel && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [pipelineLogs.length, showLogPanel]);

  const stages = computeMacroWorkflowStages({
    hasPlo,
    hasTemplate,
    courseCount,
    agentSteps,
    pendingGate,
    selectedMaterial,
    isPipelineRunning,
    isRepairingQuality,
    isCheckingQuality,
    isRefining,
    isExportBusy,
    activeActivityLabel,
  });

  const activeStage =
    stages.find((st) => st.status === "active") ||
    stages.find((st) => st.status === "waiting") ||
    stages.find((st) => st.status === "warning") ||
    stages[stages.length - 1];

  const latestLog = pipelineLogs[pipelineLogs.length - 1] || null;
  const displayDuration = isBusy
    ? formatDurationClock(elapsedSec)
    : pipelineFinishedDurationSec !== null
      ? formatDurationClock(pipelineFinishedDurationSec)
      : null;

  return (
    <div className="space-y-2.5">
      {/* 1. Thanh 5 Giai đoạn Quy trình Tổng thể */}
      <div
        aria-label="Tiến trình 5 giai đoạn làm việc"
        className="grid grid-cols-2 sm:grid-cols-5 gap-1.5"
      >
        {stages.map((st) => {
          let pillClass = "bg-slate-50 border-slate-200 text-slate-500";
          let badgeClass = "bg-slate-200 text-slate-600";
          if (st.status === "done") {
            pillClass = "bg-emerald-50/80 border-emerald-200 text-emerald-900";
            badgeClass = "bg-emerald-600 text-white";
          } else if (st.status === "active") {
            pillClass =
              "bg-blue-50 border-[#1E3A8A] text-[#1E3A8A] ring-1 ring-[#1E3A8A]/20 shadow-2xs";
            badgeClass = "bg-[#1E3A8A] text-white";
          } else if (st.status === "waiting" || st.status === "warning") {
            pillClass = "bg-amber-50 border-amber-300 text-amber-950";
            badgeClass = "bg-amber-500 text-white";
          }

          return (
            <div
              key={st.key}
              className={`px-2.5 py-1.5 rounded-lg border transition-all flex items-center gap-2 min-w-0 ${pillClass}`}
            >
              <span
                className={`w-5 h-5 rounded-full text-[11px] font-bold inline-flex items-center justify-center shrink-0 ${badgeClass}`}
              >
                {st.status === "done" ? (
                  <Check className="w-3 h-3 stroke-[2.6]" />
                ) : st.status === "active" ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : st.status === "waiting" || st.status === "warning" ? (
                  <AlertTriangle className="w-3 h-3" />
                ) : (
                  st.stepNumber
                )}
              </span>
              <div className="min-w-0 leading-tight">
                <div className="text-[11px] font-bold truncate">{st.label}</div>
                <div className="text-[10px] opacity-80 truncate">{st.shortHint}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Banner Trực tiếp "Đang ở bước nào" + Bộ đếm thời gian & API + Nhật ký tiến trình */}
      {(isBusy || pipelineLogs.length > 0) && (
        <div
          className={`rounded-xl border transition-colors overflow-hidden ${
            isBusy
              ? "bg-blue-50/90 border-blue-300"
              : latestLog?.status === "error"
                ? "bg-red-50/70 border-red-200"
                : pendingGate
                  ? "bg-amber-50/80 border-amber-200"
                  : "bg-slate-50 border-slate-200"
          }`}
        >
          <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {isBusy ? (
                <Loader2 className="w-4 h-4 text-[#1E3A8A] animate-spin shrink-0" />
              ) : latestLog?.status === "error" ? (
                <XCircle className="w-4 h-4 text-red-600 shrink-0" />
              ) : pendingGate ? (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <span className="font-bold text-slate-900">
                  {isBusy
                    ? `Đang ở Bước ${activeStage.stepNumber}/5 (${activeStage.label}): `
                    : pendingGate
                      ? "Đang dừng tại Cổng 1: "
                      : "Phiên làm việc gần nhất: "}
                </span>
                <span
                  className={`${
                    isBusy ? "text-[#1E3A8A] font-semibold" : "text-slate-700"
                  } break-words`}
                >
                  {isBusy
                    ? activeActivityLabel || latestLog?.message || "Đang xử lý tác vụ AI..."
                    : latestLog?.message || "Sẵn sàng thực hiện bước tiếp theo."}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {displayDuration && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 border border-slate-200 text-[11px] font-semibold text-slate-700 tabular-nums">
                  <Clock className="w-3 h-3 text-slate-500" />
                  <span>{displayDuration}</span>
                </span>
              )}
              {sessionApiCalls > 0 && (
                <span
                  title="Số lượt gọi Gemini API trong phiên làm việc hiện tại"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 border border-blue-200 text-[11px] font-semibold text-[#1E3A8A] tabular-nums"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{sessionApiCalls} lượt API</span>
                </span>
              )}
              {pipelineLogs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowLogPanel((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-semibold text-slate-700 transition-colors"
                >
                  <Activity className="w-3 h-3 text-[#1E3A8A]" />
                  <span>Nhật ký ({pipelineLogs.length})</span>
                  {showLogPanel ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              )}
              {!isBusy && pipelineLogs.length > 0 && onClearLogs && (
                <button
                  type="button"
                  onClick={onClearLogs}
                  title="Xóa nhật ký phiên cũ"
                  aria-label="Xóa nhật ký phiên cũ"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Dòng thời gian chi tiết từng bước */}
          {showLogPanel && pipelineLogs.length > 0 && (
            <div
              ref={logContainerRef}
              className="border-t border-slate-200/80 bg-white/95 px-3 py-2 max-h-40 overflow-y-auto space-y-1.5"
            >
              {pipelineLogs.map((entry) => {
                let tagTone = "bg-slate-100 text-slate-700 border-slate-200";
                let icon = <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />;
                if (entry.status === "running") {
                  tagTone = "bg-blue-50 text-[#1E3A8A] border-blue-200";
                  icon = <Loader2 className="w-3.5 h-3.5 text-[#1E3A8A] animate-spin shrink-0" />;
                } else if (entry.status === "warning") {
                  tagTone = "bg-amber-50 text-amber-900 border-amber-200";
                  icon = <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
                } else if (entry.status === "error") {
                  tagTone = "bg-red-50 text-red-800 border-red-200";
                  icon = <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />;
                } else if (entry.status === "info") {
                  tagTone = "bg-sky-50 text-sky-900 border-sky-200";
                  icon = <Activity className="w-3.5 h-3.5 text-sky-600 shrink-0" />;
                }

                return (
                  <div
                    key={entry.id}
                    className="flex items-start gap-2 text-[11px] leading-snug"
                  >
                    <span className="text-slate-400 font-mono tabular-nums shrink-0 mt-0.5">
                      {formatLogTime(entry.timestamp)}
                    </span>
                    <span className="mt-0.5">{icon}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${tagTone}`}
                    >
                      {entry.stepTag}
                    </span>
                    <span className="text-slate-800 flex-1 min-w-0 break-words">
                      {entry.message}
                    </span>
                    {entry.apiTag && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 tabular-nums ${
                          entry.apiTag === "0 API"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-blue-50 text-[#1E3A8A] border border-blue-200"
                        }`}
                      >
                        {entry.apiTag}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
