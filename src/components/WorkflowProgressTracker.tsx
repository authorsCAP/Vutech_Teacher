import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Loader2,
  Sparkles,
  Square,
  Trash2,
  XCircle,
} from "lucide-react";
import type { PipelineLogEntry } from "../types/vutech";
import {
  computeMacroWorkflowStages,
  computeWorkflowProgressPercent,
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
  onStopActiveTask?: () => void;
}

export const WorkflowProgressTracker: React.FC<WorkflowProgressTrackerProps> = ({
  hasPlo,
  hasTemplate,
  courseCount,
  agentSteps,
  pendingGate,
  selectedMaterial,
  isPreparingAi = false,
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
  onStopActiveTask,
}) => {
  const isBusy =
    isPreparingAi ||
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

  // Tự mở nhật ký tiến trình ngay khi AI bắt đầu làm việc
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
    isPreparingAi,
    isPipelineRunning,
    isRepairingQuality,
    isCheckingQuality,
    isRefining,
    isExportBusy,
    activeActivityLabel,
  });

  const progressPct = computeWorkflowProgressPercent(stages);
  const allDone = stages.every((s) => s.status === "done");
  const hasWarning = stages.some((s) => s.status === "warning");
  const latestLog = pipelineLogs[pipelineLogs.length - 1] || null;
  const hasError = !isBusy && latestLog?.status === "error";

  const activeStage =
    stages.find((st) => st.status === "active") ||
    stages.find((st) => st.status === "waiting") ||
    stages.find((st) => st.status === "warning") ||
    stages.find((st) => st.status === "pending") ||
    stages[stages.length - 1];

  const displayDuration = isBusy
    ? formatDurationClock(elapsedSec)
    : pipelineFinishedDurationSec !== null
      ? formatDurationClock(pipelineFinishedDurationSec)
      : null;

  // Chủ đề màu riêng biệt cho KHU VỰC THEO DÕI TIẾN TRÌNH (phân biệt rõ với nền trắng & nền xám xung quanh)
  let containerTone =
    "bg-gradient-to-r from-[#EEF2FF] via-[#F0F7FF] to-[#ECFEFF] border-indigo-200/90";
  let headerBadgeTone = "bg-[#312E81] text-white";
  let headerBadgeText = "THEO DÕI TIẾN TRÌNH";
  let progressBarTone = "bg-indigo-600";

  if (isBusy) {
    containerTone =
      "bg-gradient-to-r from-[#DBEAFE] via-[#E8F1FF] to-[#E0F2FE] border-[#2563EB] ring-2 ring-blue-300/60 shadow-sm";
    headerBadgeTone = "bg-[#1D4ED8] text-white";
    headerBadgeText = "ĐANG XỬ LÝ AI";
    progressBarTone = "bg-[#1D4ED8]";
  } else if (hasError) {
    containerTone =
      "bg-gradient-to-r from-red-50 via-rose-50/90 to-red-50 border-red-300";
    headerBadgeTone = "bg-red-700 text-white";
    headerBadgeText = "CẦN XỬ LÝ LỖI";
    progressBarTone = "bg-red-600";
  } else if (pendingGate) {
    containerTone =
      "bg-gradient-to-r from-amber-50 via-[#FFFBEB] to-orange-50/80 border-amber-400 ring-2 ring-amber-200/70 shadow-sm";
    headerBadgeTone = "bg-amber-600 text-white";
    headerBadgeText = "CHỜ DUYỆT CỔNG 1";
    progressBarTone = "bg-amber-500";
  } else if (allDone && selectedMaterial) {
    containerTone =
      "bg-gradient-to-r from-teal-50/95 via-emerald-50/90 to-cyan-50/85 border-teal-300";
    headerBadgeTone = "bg-teal-700 text-white";
    headerBadgeText = "HOÀN TẤT · ĐẠT CHUẨN";
    progressBarTone = "bg-teal-600";
  } else if (hasWarning) {
    containerTone =
      "bg-gradient-to-r from-amber-50/95 via-orange-50/75 to-amber-50 border-amber-300";
    headerBadgeTone = "bg-amber-700 text-white";
    headerBadgeText = "CẦN KIỂM TRA LẠI";
    progressBarTone = "bg-amber-500";
  }

  const idleGuidanceText = (() => {
    if (isBusy) {
      return activeActivityLabel || latestLog?.message || "Đang xử lý tác vụ AI...";
    }
    if (hasError && latestLog) {
      return latestLog.message;
    }
    if (pendingGate) {
      return `Đang dừng tại Cổng 1 cho bài "${pendingGate.lessonTitle}" — Thầy/Cô rà soát bảng ánh xạ bên dưới và bấm "Duyệt khung & Xuất học liệu".`;
    }
    if (allDone && selectedMaterial) {
      return `Đã hoàn tất 5/5 bước cho "${selectedMaterial.lessonTitle}" — Thầy/Cô có thể xem Báo cáo AI Check, tải .docx/.pptx hoặc bấm "AI Check lại (1 API)" bên dưới.`;
    }
    if (hasWarning && selectedMaterial) {
      return `Bài "${selectedMaterial.lessonTitle}" có mục chưa đạt chuẩn — Xem ngay khung Báo cáo AI Check màu vàng bên dưới để tự sửa 1 vòng.`;
    }
    if (!hasPlo || !hasTemplate || courseCount === 0) {
      const missing = [
        !hasPlo ? "Chuẩn đầu ra PLO (Tầng 1)" : null,
        !hasTemplate ? "Mẫu bài giảng (Tầng 1)" : null,
        courseCount === 0 ? "Học phần / Đề cương (Tầng 2)" : null,
      ]
        .filter(Boolean)
        .join(", ");
      return `Đang ở Bước 1/5 — Vui lòng nạp ${missing} ở cột bên trái.`;
    }
    return `Đã xong Tầng 1 & Tầng 2 — Chọn tên bài giảng ở Tầng 3 (cột trái) và bấm "Chạy 6 AI Agents" để sang Bước 2/5.`;
  })();

  return (
    <div
      aria-label="Khu vực Theo dõi Tiến trình Làm việc"
      className={`rounded-xl border-2 p-3 space-y-2.5 transition-all ${containerTone}`}
    >
      {/* DÒNG 1: TIÊU ĐỀ KHU VỰC THEO DÕI TIẾN TRÌNH + BƯỚC HIỆN TẠI + CHỈ SỐ */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold tracking-wide shrink-0 ${headerBadgeTone}`}
          >
            {isBusy ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Compass className="w-3 h-3" />
            )}
            <span>{headerBadgeText}</span>
          </span>
          <span className="text-xs font-bold text-slate-900 truncate">
            Bước {activeStage.stepNumber}/5 · {activeStage.label}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/90 border border-slate-300/80 text-[11px] font-bold text-slate-700 tabular-nums shrink-0">
            {progressPct}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {isBusy && onStopActiveTask && (
            <button
              type="button"
              onClick={onStopActiveTask}
              title="Dừng ngay tác vụ AI đang chạy"
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white border border-rose-700 text-[11px] font-bold shadow-2xs transition-colors"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              <span>Dừng ngay</span>
            </button>
          )}
          {displayDuration && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/95 border border-slate-300/80 text-[11px] font-semibold text-slate-800 tabular-nums">
              <Clock className="w-3 h-3 text-indigo-700" />
              <span>{displayDuration}</span>
            </span>
          )}
          {sessionApiCalls > 0 && (
            <span
              title="Số lượt gọi Gemini API trong phiên làm việc hiện tại"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/95 border border-indigo-200 text-[11px] font-semibold text-[#1E3A8A] tabular-nums"
            >
              <Sparkles className="w-3 h-3 text-indigo-600" />
              <span>{sessionApiCalls} lượt API</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowLogPanel((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold transition-colors ${
              showLogPanel
                ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                : "bg-white/95 hover:bg-white text-slate-800 border-slate-300"
            }`}
          >
            <Activity className="w-3 h-3" />
            <span>Nhật ký ({pipelineLogs.length})</span>
            {showLogPanel ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>
          {!isBusy && pipelineLogs.length > 0 && onClearLogs && (
            <button
              type="button"
              onClick={onClearLogs}
              title="Xóa nhật ký phiên cũ"
              aria-label="Xóa nhật ký phiên cũ"
              className="p-1 text-slate-500 hover:text-slate-800 bg-white/80 rounded border border-slate-200 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* THANH PHẦN TRĂM LIÊN TỤC */}
      <div className="h-1.5 w-full bg-white/80 rounded-full overflow-hidden border border-slate-200/70">
        <div
          className={`h-full rounded-full transition-all duration-300 ${progressBarTone}`}
          style={{ width: `${Math.max(8, progressPct)}%` }}
        />
      </div>

      {/* DÒNG 2: 5 BƯỚC TIẾN TRÌNH NỔI BẬT (BƯỚC ĐANG LÀM TÔ ĐẬM MÀU RIÊNG) */}
      <div
        aria-label="Tiến trình 5 giai đoạn làm việc"
        className="grid grid-cols-2 sm:grid-cols-5 gap-1.5"
      >
        {stages.map((st) => {
          let pillClass = "bg-white/70 border-indigo-200/60 text-slate-500";
          let badgeClass = "bg-slate-200 text-slate-600";
          if (st.status === "done") {
            pillClass = "bg-white border-emerald-300 text-emerald-950 shadow-2xs";
            badgeClass = "bg-emerald-600 text-white";
          } else if (st.status === "active") {
            pillClass =
              "bg-[#1E3A8A] border-[#1E3A8A] text-white shadow-sm ring-2 ring-blue-300/70";
            badgeClass = "bg-white text-[#1E3A8A]";
          } else if (st.status === "waiting") {
            pillClass =
              "bg-amber-600 border-amber-700 text-white shadow-sm ring-2 ring-amber-300/70";
            badgeClass = "bg-white text-amber-700";
          } else if (st.status === "warning") {
            pillClass = "bg-amber-100 border-amber-400 text-amber-950 shadow-2xs";
            badgeClass = "bg-amber-600 text-white";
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
                  <Check className="w-3 h-3 stroke-[2.8]" />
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
                <div
                  className={`text-[10px] truncate ${
                    st.status === "active" || st.status === "waiting"
                      ? "text-white/90"
                      : "opacity-80"
                  }`}
                >
                  {st.shortHint}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* DÒNG 3: THANH TRẠNG THÁI HIỆN TẠI (LUÔN HIỂN THỊ ĐỂ GIẢNG VIÊN BIẾT RÕ ĐANG Ở ĐÂU) */}
      <div
        className={`rounded-lg px-3 py-2 border text-xs flex items-start gap-2 ${
          isBusy
            ? "bg-white border-blue-300 text-[#1E3A8A]"
            : hasError
              ? "bg-white border-red-300 text-red-800"
              : pendingGate
                ? "bg-white border-amber-300 text-amber-950"
                : allDone && selectedMaterial
                  ? "bg-white/95 border-teal-200 text-teal-950"
                  : "bg-white/90 border-indigo-200/80 text-slate-800"
        }`}
      >
        {isBusy ? (
          <Loader2 className="w-4 h-4 text-[#1D4ED8] animate-spin shrink-0 mt-0.5" />
        ) : hasError ? (
          <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
        ) : pendingGate || hasWarning ? (
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        ) : allDone && selectedMaterial ? (
          <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
        ) : (
          <Activity className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0 flex-1 leading-relaxed">
          <strong className="font-bold">
            {isBusy
              ? "Đang thực hiện: "
              : hasError
                ? "Lỗi gần nhất: "
                : "Trạng thái hiện tại: "}
          </strong>
          <span className={isBusy ? "font-semibold" : ""}>{idleGuidanceText}</span>
        </div>
      </div>

      {/* DÒNG 4: NHẬT KÝ TỪNG BƯỚC CHI TIẾT (TỰ MỞ KHI CHẠY, CÓ THỂ MỞ/ĐÓNG BẤT KỲ LÚC NÀO) */}
      {showLogPanel && (
        <div
          ref={logContainerRef}
          className="rounded-lg border border-indigo-200/80 bg-[#0F172A] text-slate-100 px-3 py-2.5 max-h-44 overflow-y-auto space-y-1.5"
        >
          {pipelineLogs.length === 0 ? (
            <div className="text-[11px] text-slate-300">
              Chưa có nhật ký chạy AI trong phiên này. Khi Thầy/Cô nạp PLO, trích xuất Đề cương, chạy 6 AI Agents hoặc bấm “AI Check lại”, mọi bước thực thi sẽ hiển thị trực tiếp tại đây theo thời gian thực.
            </div>
          ) : (
            pipelineLogs.map((entry) => {
              let tagTone = "bg-slate-800 text-slate-200 border-slate-700";
              let icon = <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
              if (entry.status === "running") {
                tagTone = "bg-blue-900/90 text-blue-100 border-blue-500/60";
                icon = <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />;
              } else if (entry.status === "warning") {
                tagTone = "bg-amber-900/80 text-amber-100 border-amber-500/60";
                icon = <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
              } else if (entry.status === "error") {
                tagTone = "bg-red-900/80 text-red-100 border-red-500/60";
                icon = <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
              } else if (entry.status === "info") {
                tagTone = "bg-sky-900/80 text-sky-100 border-sky-500/60";
                icon = <Activity className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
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
                  <span className="text-slate-100 flex-1 min-w-0 break-words">
                    {entry.message}
                  </span>
                  {entry.apiTag && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 tabular-nums ${
                        entry.apiTag === "0 API"
                          ? "bg-emerald-900/80 text-emerald-200 border border-emerald-500/50"
                          : "bg-indigo-900/80 text-indigo-100 border border-indigo-400/50"
                      }`}
                    >
                      {entry.apiTag}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
