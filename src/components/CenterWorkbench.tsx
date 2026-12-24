import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileImage,
  FileText,
  Film,
  GripHorizontal,
  KeyRound,
  Loader2,
  LogIn,
  MessageSquare,
  PencilLine,
  Play,
  Presentation,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import type {
  AgentStepState,
  ArtifactFormatKey,
  ClaudeSlideModel,
  DigitalMaterial,
  JpgPageAsset,
  MaterialActionMode,
  MaterialActionResult,
  OutputFormatKey,
  PacingSegment,
  PendingPipelineGate,
  PipelineLogEntry,
  PloCloMappingRow,
  PreviewFormatTab,
  SelectedOutputsConfig,
  SlideItem,
  SlideThemeKey,
  VutechTemplateData,
} from "../types/vutech";
import { getActiveTemplateDisplayName } from "../utils/lessonVersioning";
import {
  speakVietnameseText,
  stopVietnameseSpeech,
} from "../utils/mediaExporters";
import { stripTemplateMarkers } from "../utils/fileReader";
import { evaluateGate3Rules } from "../utils/qualityGateEngine";
import { QualityCheckReportCard } from "./QualityCheckReportCard";
import { SlideDeckPreview } from "./SlideDeckPreview";
import { VutechLogo } from "./VutechLogo";

interface CenterWorkbenchProps {
  isGeminiConnected: boolean;
  hasPlo?: boolean;
  hasTemplate?: boolean;
  courseCount?: number;
  agentSteps: AgentStepState[];
  isPipelineRunning: boolean;
  activeTemplate: VutechTemplateData | null;
  lastSyncNotice: string | null;
  selectedOutputs: SelectedOutputsConfig;
  pendingGate: PendingPipelineGate | null;
  selectedMaterial: DigitalMaterial | null;
  activePreviewTab: PreviewFormatTab;
  refinementPrompt: string;
  isRefining: boolean;
  isPreparingAi?: boolean;
  isCheckingQuality?: boolean;
  isRepairingQuality?: boolean;
  isGeneratingDossier?: boolean;
  isClaudeConnected?: boolean;
  claudeModel?: ClaudeSlideModel;
  isGeneratingClaudeSlides?: boolean;
  pipelineLogs?: PipelineLogEntry[];
  pipelineStartedAt?: number | null;
  pipelineFinishedDurationSec?: number | null;
  activeActivityLabel?: string | null;
  sessionApiCalls?: number;
  aiCheckAutoExpandSeq?: number;
  isGeneratingSlides: boolean;
  isAddingCustomSlide?: boolean;
  isRefiningSingleSlide?: boolean;
  isGeneratingVideo: boolean;
  isGeneratingPdfJpg: boolean;
  isGeneratingAudio: boolean;
  isRenderingMp4: boolean;
  materialActionResult: MaterialActionResult | null;
  isRunningMaterialAction: boolean;
  errorMessage: string | null;
  onToggleOutputFormat: (key: OutputFormatKey) => void;
  onClearPipelineLogs?: () => void;
  onStopActiveTask?: () => void;
  onOpenAuthModal: () => void;
  onFocusTier?: (tier: 1 | 2 | 3) => void;
  onQuickOpenReadView?: (mat: DigitalMaterial, format: ArtifactFormatKey) => void;
  onQuickOpenRefineModal?: (mat: DigitalMaterial, format: ArtifactFormatKey) => void;
  onQuickDownloadArtifact?: (mat: DigitalMaterial, format: ArtifactFormatKey) => void;
  onUpdateGateMappings: (mappings: PloCloMappingRow[]) => void;
  onUpdateGatePacing: (pacing: PacingSegment[]) => void;
  onApproveGate: () => void;
  onCancelGate: () => void;
  onPreviewTabChange: (tab: PreviewFormatTab) => void;
  onRefinementPromptChange: (val: string) => void;
  onRefineAndRegrade: () => void;
  onRunAiQualityCheck?: () => void;
  onRunQualityRepairLoop?: () => void;
  onChangeSlideTheme?: (theme: SlideThemeKey) => void;
  onUpdateSlide?: (slideIndex: number, updatedSlide: SlideItem) => void;
  onRefineSingleSlideWithPrompt?: (
    slideIndex: number,
    editPrompt: string
  ) => Promise<boolean>;
  onAddCustomSlideWithPrompt?: (payload: {
    prompt: string;
    insertAfterIndex: number;
    attachedImageDataUrl?: string;
    attachedImageCaption?: string;
  }) => Promise<number | null>;
  onInsertManualSlide?: (insertAfterIndex: number, slide: SlideItem) => number;
  onDeleteSlide?: (slideIndex: number) => void;
  onMoveSlide?: (fromIndex: number, toIndex: number) => void;
  onOpenClaudeKeyModal?: () => void;
  onGenerateSlidesWithClaude?: () => void;
  onEnhanceSingleSlideWithClaude?: (
    slideIndex: number,
    mode: "auto" | "diagram_showcase" | "table_matrix" | "chart_visual"
  ) => void;
  onBundleExported?: (fileNames: string[]) => void;
  onGenerateCustomDossier?: (prompt: string) => Promise<void>;
  onBuildInstantSlides?: () => void;
  onGenerateSlides: () => void;
  onGenerateVideo: () => void;
  onGeneratePdfJpg: () => void;
  onDownloadPdf: (mat: DigitalMaterial) => void;
  onDownloadSingleJpg: (mat: DigitalMaterial, page: JpgPageAsset) => void;
  onGenerateAudio: () => void;
  onDownloadAudio: (mat: DigitalMaterial) => void;
  onRenderMp4: () => void;
  onDownloadMp4: (mat: DigitalMaterial) => void;
  onDismissActionResult: () => void;
  onDismissError: () => void;
}

const OUTPUT_FORMAT_OPTIONS: Array<{
  key: OutputFormatKey;
  label: string;
  hint: string;
}> = [
  { key: "docx", label: ".docx", hint: "Giáo án Word chuẩn VUTECH (Mặc định)" },
  { key: "pptx", label: ".pptx", hint: "Bộ Slide thuyết trình (Chỉ sinh khi tích chọn)" },
  { key: "mp3", label: ".mp3", hint: "Audio lời giảng bài học (Chỉ sinh khi tích chọn)" },
  { key: "mp4", label: ".mp4", hint: "Video vi mô 3C dựng hình (Chỉ sinh khi tích chọn)" },
];

const ACTION_MODE_LABEL: Record<MaterialActionMode, string> = {
  ask: "HỎI · Phản biện & Tra cứu chuyên sâu",
  read: "ĐỌC · Tóm lược & Kịch bản đọc giảng",
  check: "KIỂM · Soát lỗi & Kiểm định PLO/CLO",
  edit: "SỬA · Cập nhật phiên bản & Xuất lại học liệu",
};

const CENTER_TOP_HEIGHT_STORAGE_KEY = "vutech_center_top_pane_height";

function formatElapsedClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const CenterWorkbench: React.FC<CenterWorkbenchProps> = ({
  isGeminiConnected,
  hasPlo = false,
  hasTemplate = false,
  courseCount = 0,
  agentSteps,
  isPipelineRunning,
  activeTemplate,
  lastSyncNotice,
  selectedOutputs,
  pendingGate,
  selectedMaterial,
  activePreviewTab,
  refinementPrompt,
  isRefining,
  isPreparingAi = false,
  isCheckingQuality = false,
  isRepairingQuality = false,
  isGeneratingDossier = false,
  isClaudeConnected = false,
  claudeModel = "claude-haiku-4-5-20251001",
  isGeneratingClaudeSlides = false,
  pipelineLogs = [],
  pipelineStartedAt = null,
  pipelineFinishedDurationSec = null,
  activeActivityLabel = null,
  sessionApiCalls = 0,
  aiCheckAutoExpandSeq = 0,
  isGeneratingSlides,
  isAddingCustomSlide = false,
  isRefiningSingleSlide = false,
  isGeneratingVideo,
  isGeneratingPdfJpg,
  isGeneratingAudio,
  isRenderingMp4,
  materialActionResult,
  isRunningMaterialAction,
  errorMessage,
  onToggleOutputFormat,
  onClearPipelineLogs,
  onStopActiveTask,
  onOpenAuthModal,
  onFocusTier,
  onQuickOpenReadView,
  onQuickOpenRefineModal,
  onQuickDownloadArtifact,
  onUpdateGateMappings,
  onUpdateGatePacing,
  onApproveGate,
  onCancelGate,
  onPreviewTabChange,
  onRefinementPromptChange,
  onRefineAndRegrade,
  onRunAiQualityCheck,
  onRunQualityRepairLoop,
  onChangeSlideTheme,
  onUpdateSlide,
  onRefineSingleSlideWithPrompt,
  onAddCustomSlideWithPrompt,
  onInsertManualSlide,
  onDeleteSlide,
  onMoveSlide,
  onOpenClaudeKeyModal,
  onGenerateSlidesWithClaude,
  onEnhanceSingleSlideWithClaude,
  onBundleExported,
  onGenerateCustomDossier,
  onBuildInstantSlides,
  onGenerateSlides,
  onGenerateVideo,
  onGeneratePdfJpg,
  onDownloadPdf,
  onDownloadSingleJpg,
  onGenerateAudio,
  onDownloadAudio,
  onRenderMp4,
  onDownloadMp4,
  onDismissActionResult,
  onDismissError,
}) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [topPaneHeight, setTopPaneHeight] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(CENTER_TOP_HEIGHT_STORAGE_KEY);
      if (raw === "collapsed") return 0;
      const num = Number(raw);
      if (Number.isFinite(num) && num >= 90 && num <= 520) return num;
    } catch {
      // Ignore storage errors
    }
    return null;
  });
  const [isDraggingCenterSplit, setIsDraggingCenterSplit] = useState(false);
  const centerMainRef = useRef<HTMLElement | null>(null);
  const topPaneRef = useRef<HTMLDivElement | null>(null);
  const isDraggingSplitRef = useRef(false);
  const latestTopHeightRef = useRef<number | null>(topPaneHeight);
  latestTopHeightRef.current = topPaneHeight;

  const isEditAreaExpanded = topPaneHeight === 0;

  useEffect(() => {
    const handlePointerMove = (clientY: number) => {
      if (!isDraggingSplitRef.current || !centerMainRef.current) return;
      const rect = centerMainRef.current.getBoundingClientRect();
      if (rect.height < 220) return;
      const offsetY = clientY - rect.top;
      const maxTop = Math.max(180, Math.min(520, Math.round(rect.height * 0.65)));
      if (offsetY < 72) {
        setTopPaneHeight(0);
      } else {
        setTopPaneHeight(Math.round(Math.max(110, Math.min(maxTop, offsetY))));
      }
    };

    const onMouseMove = (ev: MouseEvent) => handlePointerMove(ev.clientY);
    const onTouchMove = (ev: TouchEvent) => {
      if (ev.touches.length > 0) handlePointerMove(ev.touches[0].clientY);
    };

    const finishDrag = () => {
      if (!isDraggingSplitRef.current) return;
      isDraggingSplitRef.current = false;
      setIsDraggingCenterSplit(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      try {
        const val = latestTopHeightRef.current;
        if (val === 0) {
          localStorage.setItem(CENTER_TOP_HEIGHT_STORAGE_KEY, "collapsed");
        } else if (typeof val === "number") {
          localStorage.setItem(CENTER_TOP_HEIGHT_STORAGE_KEY, String(val));
        } else {
          localStorage.removeItem(CENTER_TOP_HEIGHT_STORAGE_KEY);
        }
      } catch {
        // Ignore storage errors
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", finishDrag);
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", finishDrag);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", finishDrag);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", finishDrag);
    };
  }, []);

  const startCenterVerticalDrag = (ev: React.MouseEvent | React.TouchEvent) => {
    if ("button" in ev && ev.button !== 0) return;
    ev.preventDefault();
    isDraggingSplitRef.current = true;
    setIsDraggingCenterSplit(true);
    document.body.style.cursor = "row-resize";
    document.body.style.userSelect = "none";
  };

  const toggleExpandEditArea = () => {
    if (isEditAreaExpanded) {
      setTopPaneHeight(null);
      try {
        localStorage.removeItem(CENTER_TOP_HEIGHT_STORAGE_KEY);
      } catch {
        // Ignore
      }
    } else {
      setTopPaneHeight(0);
      try {
        localStorage.setItem(CENTER_TOP_HEIGHT_STORAGE_KEY, "collapsed");
      } catch {
        // Ignore
      }
    }
  };

  const isExportBusy =
    isGeneratingSlides ||
    isAddingCustomSlide ||
    isRefiningSingleSlide ||
    isGeneratingClaudeSlides ||
    isGeneratingVideo ||
    isGeneratingPdfJpg ||
    isGeneratingAudio ||
    isRenderingMp4 ||
    isGeneratingDossier ||
    isRunningMaterialAction;

  const liveGate3Report = selectedMaterial
    ? selectedMaterial.gate3Report ||
      evaluateGate3Rules(selectedMaterial, activeTemplate?.detectedHeadings)
    : null;

  const handleMappingChange = (
    idx: number,
    field: keyof PloCloMappingRow,
    val: string
  ) => {
    if (!pendingGate) return;
    const next = pendingGate.mappings.map((row, i) =>
      i === idx ? { ...row, [field]: val } : row
    );
    onUpdateGateMappings(next);
  };

  const handlePacingChange = (
    idx: number,
    field: keyof PacingSegment,
    val: string
  ) => {
    if (!pendingGate) return;
    const next = pendingGate.pacing.map((seg, i) =>
      i === idx ? { ...seg, [field]: val } : seg
    );
    onUpdateGatePacing(next);
  };

  const handleSpeakText = (text: string) => {
    if (isSpeaking) {
      stopVietnameseSpeech();
      setIsSpeaking(false);
      return;
    }
    const ok = speakVietnameseText(text, () => setIsSpeaking(false));
    setIsSpeaking(ok);
  };

  const completedAgentCount = agentSteps.filter((s) => s.status === "done").length;
  const hasActiveProgress = agentSteps.some((s) => s.status !== "idle");

  const previewArtifactFormat: ArtifactFormatKey =
    activePreviewTab === "slides"
      ? "pptx"
      : activePreviewTab === "audio"
        ? "mp3"
        : activePreviewTab === "video"
          ? "mp4"
          : "docx";

  const isAnyTaskRunning =
    isPreparingAi ||
    isPipelineRunning ||
    isRepairingQuality ||
    isCheckingQuality ||
    isRefining ||
    isExportBusy;

  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!isAnyTaskRunning || !pipelineStartedAt) return;
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - pipelineStartedAt) / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [isAnyTaskRunning, pipelineStartedAt]);

  const effectiveDoneCount =
    !isAnyTaskRunning && !pendingGate && selectedMaterial && completedAgentCount === 0
      ? agentSteps.length
      : completedAgentCount;
  const runningAgentCount = agentSteps.filter(
    (s) => s.status === "running" || s.status === "waiting_approval"
  ).length;
  const agentProgressPct = Math.min(
    100,
    Math.round(
      ((effectiveDoneCount + runningAgentCount * 0.5) /
        Math.max(1, agentSteps.length)) *
        100
    )
  );
  const allAgentsCompleted =
    !isAnyTaskRunning &&
    !pendingGate &&
    (effectiveDoneCount >= agentSteps.length || Boolean(selectedMaterial));
  const displayDuration = isAnyTaskRunning
    ? formatElapsedClock(elapsedSec)
    : pipelineFinishedDurationSec !== null
      ? formatElapsedClock(pipelineFinishedDurationSec)
      : null;

  let agentPanelTone = "bg-[#F4F7FC] border-indigo-200/80";
  let agentBarTone = "bg-indigo-600";
  if (isAnyTaskRunning) {
    agentPanelTone = "bg-gradient-to-r from-[#E6F0FF] via-[#EEF5FF] to-[#E6F7FF] border-[#2563EB]/70";
    agentBarTone = "bg-[#1D4ED8]";
  } else if (pendingGate) {
    agentPanelTone = "bg-amber-50/85 border-amber-300";
    agentBarTone = "bg-amber-500";
  } else if (allAgentsCompleted) {
    agentPanelTone = "bg-emerald-50/70 border-emerald-200";
    agentBarTone = "bg-emerald-600";
  }

  return (
    <main
      ref={centerMainRef}
      className="flex-1 min-w-0 bg-[#EFF3F8] flex flex-col overflow-hidden"
    >
      {/* Thanh hiển thị tiến trình 6 Tác tử AI & Bộ chọn Định dạng đầu ra (có thể kéo co giãn / thu gọn để mở rộng vùng chỉnh sửa bên dưới) */}
      {!isEditAreaExpanded && (
        <div
          ref={topPaneRef}
          style={topPaneHeight ? { height: `${topPaneHeight}px` } : undefined}
          className={`shrink-0 bg-white border-b border-slate-200/90 px-4 sm:px-6 py-2.5 space-y-2 shadow-2xs overflow-y-auto ${
            topPaneHeight ? "" : "max-h-[42vh]"
          }`}
        >
          {/* TIẾN TRÌNH & TRẠNG THÁI CHI TIẾT 6 AI AGENTS (GỘP GỌN 1 KHU DUY NHẤT) */}
          <div className={`rounded-xl border p-2.5 space-y-2 transition-colors ${agentPanelTone}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h2 className="font-display text-xs sm:text-sm leading-snug font-bold text-slate-900 truncate">
                  Trạng thái chi tiết 6 AI Agents
                </h2>
                {isAnyTaskRunning ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#1D4ED8] text-white text-[11px] font-bold shrink-0">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>ĐANG XỬ LÝ AI</span>
                  </span>
                ) : pendingGate ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-600 text-white text-[11px] font-bold shrink-0">
                    <ShieldAlert className="w-3 h-3" />
                    <span>Chờ duyệt khung (Cổng 1)</span>
                  </span>
                ) : allAgentsCompleted ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[11px] font-bold shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>HOÀN TẤT · {effectiveDoneCount}/{agentSteps.length}</span>
                  </span>
                ) : hasActiveProgress ? (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-blue-200 text-[11px] font-semibold text-[#1E3A8A] tabular-nums shrink-0">
                    {completedAgentCount}/{agentSteps.length} hoàn tất
                  </span>
                ) : null}
                {(hasActiveProgress || allAgentsCompleted || isAnyTaskRunning) && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white/90 border border-slate-300/80 text-[11px] font-bold text-slate-700 tabular-nums shrink-0">
                    {agentProgressPct}%
                  </span>
                )}
                {isAnyTaskRunning && activeActivityLabel && (
                  <span className="text-xs font-medium text-[#1E3A8A] truncate max-w-[360px]">
                    · {activeActivityLabel}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {isAnyTaskRunning && onStopActiveTask && (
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
              </div>
            </div>

            {/* Thanh tiến trình mỏng nằm gọn ngay trong khu 6 AI Agents */}
            <div className="h-1.5 w-full bg-white/85 rounded-full overflow-hidden border border-slate-200/70">
              <div
                className={`h-full rounded-full transition-all duration-300 ${agentBarTone}`}
                style={{ width: `${Math.max(hasActiveProgress || isAnyTaskRunning || allAgentsCompleted ? 8 : 0, agentProgressPct)}%` }}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-2">
              {agentSteps.map((step) => {
                const isRunning = step.status === "running";
                const isDone =
                  step.status === "done" ||
                  (!hasActiveProgress && !isAnyTaskRunning && !pendingGate && Boolean(selectedMaterial));
                const isWaiting = step.status === "waiting_approval";
                const isError = step.status === "error";

                let boxStyle = "bg-white/90 border-slate-200 text-slate-600";
                if (isRunning)
                  boxStyle =
                    "bg-[#1E3A8A] border-[#1E3A8A] text-white shadow-sm ring-2 ring-blue-300/60";
                else if (isDone) boxStyle = "bg-white border-emerald-300 text-emerald-950";
                else if (isWaiting) boxStyle = "bg-amber-100 border-amber-400 text-amber-950";
                else if (isError) boxStyle = "bg-red-50 border-red-300 text-red-800";

                return (
                  <div
                    key={step.key}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${boxStyle}`}
                  >
                    <div className="flex items-center justify-between gap-1 font-semibold leading-tight">
                      <span className="truncate tabular-nums">
                        {step.stepNumber}. {step.title}
                      </span>
                      {isRunning && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                      {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      {isWaiting && <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                    </div>
                    <div className="text-[11px] opacity-85 truncate mt-0.5">
                      {step.summary || step.subtitle}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Single Source of Truth: Live Active Template Status */}
          {(() => {
            const activeTemplateName = getActiveTemplateDisplayName(activeTemplate);
            const gateMismatch =
              Boolean(pendingGate?.templateSnapshot) &&
              Boolean(activeTemplate) &&
              (pendingGate!.templateSnapshot!.templateId !== activeTemplate!.templateId ||
                pendingGate!.templateSnapshot!.fileName !== activeTemplateName ||
                pendingGate!.templateSnapshot!.updatedAt !== activeTemplate!.updatedAt);
            if (!activeTemplateName && !lastSyncNotice) return null;
            return (
              <div
                className={`px-3 py-1.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  gateMismatch
                    ? "bg-amber-50 border-amber-300 text-amber-950"
                    : "bg-emerald-50 border-emerald-200 text-emerald-900"
                }`}
              >
                <span>
                  {activeTemplateName ? (
                    <>
                      Đang hiển thị đúng cấu trúc file mẫu{" "}
                      <strong>{activeTemplateName}</strong> (không sửa mẫu gốc).
                    </>
                  ) : (
                    lastSyncNotice
                  )}
                </span>
                {gateMismatch && (
                  <span className="text-[11px] font-semibold text-amber-900">
                    Phát hiện thay đổi mẫu mới — sẽ tự đồng bộ lại trước khi xuất
                  </span>
                )}
                {!gateMismatch && lastSyncNotice && (
                  <span className="text-[11px] text-emerald-800">
                    {lastSyncNotice}
                  </span>
                )}
              </div>
            );
          })()}

          {/* Bộ chọn Định dạng tệp đầu ra */}
          <div className="pt-1 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 mr-1">
              Định dạng đầu ra:
            </span>
            {OUTPUT_FORMAT_OPTIONS.map((opt) => {
              const checked = selectedOutputs[opt.key];
              return (
                <label
                  key={opt.key}
                  title={opt.hint}
                  className={`h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg border text-xs cursor-pointer select-none transition-colors ${
                    checked
                      ? "bg-blue-50 border-blue-300 text-[#1E3A8A] font-semibold"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isPipelineRunning}
                    onChange={() => onToggleOutputFormat(opt.key)}
                    className="accent-[#1E3A8A] w-3.5 h-3.5"
                  />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* THANH KÉO LÊN / XUỐNG ĐỂ MỞ RỘNG VÙNG XEM & CHỈNH SỬA PHÍA DƯỚI */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Kéo lên hoặc xuống để điều chỉnh độ rộng vùng xem và chỉnh sửa bài giảng"
        onMouseDown={startCenterVerticalDrag}
        onTouchStart={startCenterVerticalDrag}
        className={`shrink-0 px-3 sm:px-5 border-b border-slate-300/90 flex items-center justify-between gap-2 cursor-row-resize select-none transition-colors group ${
          isEditAreaExpanded ? "py-1.5" : "h-7"
        } ${
          isDraggingCenterSplit
            ? "bg-blue-200/80 border-[#1E3A8A]"
            : isEditAreaExpanded
              ? "bg-gradient-to-r from-[#E6EEFA] via-[#EDF2FA] to-[#E6F6F4] hover:from-blue-100 hover:to-teal-50"
              : "bg-[#E4EBF5] hover:bg-blue-100/90"
        }`}
      >
        <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 group-hover:text-[#1E3A8A] min-w-0">
          <GripHorizontal className="w-4 h-4 shrink-0 text-[#1E3A8A]/85" />
          {isEditAreaExpanded ? (
            <>
              {isAnyTaskRunning ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1D4ED8] text-white font-bold text-[10px] shrink-0">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>ĐANG XỬ LÝ AI</span>
                </span>
              ) : pendingGate ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-600 text-white font-bold text-[10px] shrink-0">
                  <ShieldAlert className="w-3 h-3" />
                  <span>CHỜ DUYỆT CỔNG 1</span>
                </span>
              ) : selectedMaterial ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-700 text-white font-bold text-[10px] shrink-0">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>HOÀN TẤT</span>
                </span>
              ) : null}
              <span className="truncate">
                {isAnyTaskRunning
                  ? activeActivityLabel || "Đang chạy tác vụ AI..."
                  : selectedMaterial
                    ? `${selectedMaterial.lessonTitle} · ${completedAgentCount}/${agentSteps.length} AI Agents`
                    : `Đang mở rộng vùng chỉnh sửa · Kéo xuống để hiện 6 Agents`}
              </span>
            </>
          ) : (
            <span className="truncate">
              Kéo thanh này lên để mở rộng vùng xem &amp; chỉnh sửa phía dưới
            </span>
          )}
        </div>
        <div
          className="flex items-center gap-1.5 shrink-0"
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          {isEditAreaExpanded && isAnyTaskRunning && onStopActiveTask && (
            <button
              type="button"
              onClick={onStopActiveTask}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition-colors"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              <span>Dừng ngay</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleExpandEditArea}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/95 hover:bg-white border border-blue-200 text-[11px] font-semibold text-[#1E3A8A] shadow-2xs whitespace-nowrap transition-colors"
          >
            {isEditAreaExpanded ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Hiện 6 Agents</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Kéo lên tối đa</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Khu vực nội dung chính cuộn độc lập */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {errorMessage && (
          <div
            role="alert"
            className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-start justify-between gap-3"
          >
            <div className="leading-relaxed break-words">{errorMessage}</div>
            <button
              type="button"
              onClick={onDismissError}
              className="p-1 text-red-700 hover:text-red-900 shrink-0"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KẾT QUẢ TÁC VỤ AI (HỎI · ĐỌC · KIỂM · SỬA) TỪ PANEL 3 */}
        {(isRunningMaterialAction || materialActionResult) && (
          <section className="bg-white border border-blue-200 rounded-xl shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <MessageSquare className="w-4 h-4 text-[#1E3A8A]" />
                <span>
                  {isRunningMaterialAction
                    ? "Trợ lý AI VUTECH đang xử lý học liệu đã chọn..."
                    : materialActionResult
                      ? ACTION_MODE_LABEL[materialActionResult.mode]
                      : ""}
                </span>
                {materialActionResult && (
                  <span className="text-xs font-normal text-slate-500">
                    ({materialActionResult.materialIds.length} học liệu)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {materialActionResult && !isRunningMaterialAction && (
                  <button
                    type="button"
                    onClick={() => handleSpeakText(materialActionResult.responseText)}
                    className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
                  >
                    {isSpeaking ? (
                      <>
                        <Square className="w-3 h-3 fill-current" />
                        <span>Dừng đọc</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Nghe đọc giọng Việt</span>
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    stopVietnameseSpeech();
                    setIsSpeaking(false);
                    onDismissActionResult();
                  }}
                  aria-label="Đóng kết quả phân tích"
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 text-xs text-slate-800 leading-relaxed space-y-2">
              {isRunningMaterialAction ? (
                <div className="flex items-center gap-2 text-[#1E3A8A] py-3">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang phân tích nội dung, ánh xạ PLO/CLO và phản hồi cho Thầy/Cô...</span>
                </div>
              ) : materialActionResult ? (
                <>
                  {materialActionResult.prompt && (
                    <div className="p-2.5 bg-slate-100 border border-slate-200 rounded-lg text-slate-700">
                      <strong className="text-[#1E3A8A]">Yêu cầu của Thầy/Cô:</strong>{" "}
                      {materialActionResult.prompt}
                    </div>
                  )}
                  <div className="whitespace-pre-line text-sm leading-relaxed text-slate-900">
                    {materialActionResult.responseText}
                  </div>
                </>
              ) : null}
            </div>
          </section>
        )}

        {/* CỔNG KIỂM SOÁT 1: LECTURER-IN-THE-LOOP */}
        {pendingGate && (
          <section className="bg-white border border-blue-200 ring-1 ring-[#1E3A8A]/10 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-4 bg-[#EDF2FA] border-b border-blue-200/80 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Cổng Kiểm soát 1: Duyệt Khung Ánh xạ &amp; Tiến trình
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Bài học: <strong className="text-slate-900">{pendingGate.lessonTitle}</strong> ({pendingGate.course.code} —{" "}
                  {pendingGate.course.name})
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onCancelGate}
                  disabled={isPipelineRunning}
                  className="h-9 px-3.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors"
                >
                  Hủy phiên
                </button>
                <button
                  type="button"
                  onClick={onApproveGate}
                  disabled={isPipelineRunning}
                  className="h-9 inline-flex items-center gap-1.5 px-4 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors shadow-2xs"
                >
                  <Check className="w-4 h-4" />
                  <span>Duyệt khung &amp; Xuất học liệu</span>
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-slate-800 leading-relaxed">
                <strong className="text-[#1E3A8A]">Kiểm định Agent 1 (Orchestrator):</strong>{" "}
                {pendingGate.orchestratorSummary}
              </div>

              {/* Editable Mapping Table */}
              <div>
                <h3 className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide mb-2">
                  1. Bảng ánh xạ PLO – CLO – Bloom (Thầy/Cô có thể chỉnh sửa trực tiếp)
                </h3>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="py-2 px-3 border-b border-slate-200">CLO</th>
                        <th className="py-2 px-3 border-b border-slate-200">Ánh xạ PLO</th>
                        <th className="py-2 px-3 border-b border-slate-200">Mức Bloom</th>
                        <th className="py-2 px-3 border-b border-slate-200">Giải thích đóng góp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {pendingGate.mappings.map((row, idx) => (
                        <tr key={idx}>
                          <td className="p-2 align-top w-28">
                            <input
                              type="text"
                              value={row.cloCode}
                              onChange={(e) =>
                                handleMappingChange(idx, "cloCode", e.target.value)
                              }
                              className="w-full px-2 py-1 border border-slate-300 rounded font-semibold text-[#1E3A8A]"
                            />
                          </td>
                          <td className="p-2 align-top w-32">
                            <input
                              type="text"
                              value={row.ploCodes}
                              onChange={(e) =>
                                handleMappingChange(idx, "ploCodes", e.target.value)
                              }
                              className="w-full px-2 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 align-top w-36">
                            <input
                              type="text"
                              value={row.bloomLevel}
                              onChange={(e) =>
                                handleMappingChange(idx, "bloomLevel", e.target.value)
                              }
                              className="w-full px-2 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 align-top">
                            <input
                              type="text"
                              value={row.contributionNote}
                              onChange={(e) =>
                                handleMappingChange(idx, "contributionNote", e.target.value)
                              }
                              className="w-full px-2 py-1 border border-slate-300 rounded"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Editable Pacing Table */}
              <div>
                <h3 className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide mb-2">
                  2. Đề cương phân bổ thời lượng (Nhịp 15–20 phút / Video 3–7 phút)
                </h3>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="py-2 px-3 border-b border-slate-200">Giai đoạn</th>
                        <th className="py-2 px-3 border-b border-slate-200">Thời lượng</th>
                        <th className="py-2 px-3 border-b border-slate-200">Nội dung trọng tâm</th>
                        <th className="py-2 px-3 border-b border-slate-200">Hoạt động sư phạm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {pendingGate.pacing.map((seg, idx) => (
                        <tr key={idx}>
                          <td className="p-2 align-top w-40">
                            <input
                              type="text"
                              value={seg.phase}
                              onChange={(e) =>
                                handlePacingChange(idx, "phase", e.target.value)
                              }
                              className="w-full px-2 py-1 border border-slate-300 rounded font-medium"
                            />
                          </td>
                          <td className="p-2 align-top w-28">
                            <input
                              type="text"
                              value={seg.durationMinutes}
                              onChange={(e) =>
                                handlePacingChange(idx, "durationMinutes", e.target.value)
                              }
                              className="w-full px-2 py-1 border border-slate-300 rounded tabular-nums"
                            />
                          </td>
                          <td className="p-2 align-top">
                            <input
                              type="text"
                              value={seg.topic}
                              onChange={(e) =>
                                handlePacingChange(idx, "topic", e.target.value)
                              }
                              className="w-full px-2 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 align-top">
                            <input
                              type="text"
                              value={seg.pedagogicalActivity}
                              onChange={(e) =>
                                handlePacingChange(idx, "pedagogicalActivity", e.target.value)
                              }
                              className="w-full px-2 py-1 border border-slate-300 rounded"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Grounder & Empathize Summary */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                <div className="text-xs font-bold text-[#1E3A8A]">
                  3. Chân dung người học, Rào cản nhận thức &amp; Khối tri thức nguyên tử KB (Agent 3)
                </div>
                {pendingGate.grounding.learnerProfile && (
                  <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-md p-2 leading-relaxed">
                    <strong className="text-[#1E3A8A]">Chân dung người học (Empathize): </strong>
                    {pendingGate.grounding.learnerProfile}
                  </p>
                )}
                {pendingGate.grounding.cognitiveBarriers &&
                  pendingGate.grounding.cognitiveBarriers.length > 0 && (
                    <div className="p-2 bg-amber-50/70 border border-amber-200 rounded-md">
                      <div className="text-[11px] font-bold text-amber-900 mb-1">
                        Rào cản nhận thức / Hiểu lầm SV hay mắc ({pendingGate.grounding.cognitiveBarriers.length}):
                      </div>
                      <ul className="text-xs text-amber-950 space-y-0.5 list-disc pl-4">
                        {pendingGate.grounding.cognitiveBarriers.map((cb, i) => (
                          <li key={i}>{cb}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                <p className="text-xs text-slate-700 leading-relaxed">
                  {pendingGate.grounding.sourceHighlights}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-700 mb-1">
                      Khối tri thức nguyên tử KB ({pendingGate.grounding.knowledgeBlocks?.length || pendingGate.grounding.keyConcepts.length}):
                    </div>
                    <ul className="text-xs text-slate-600 space-y-1 list-disc pl-4">
                      {(pendingGate.grounding.knowledgeBlocks &&
                      pendingGate.grounding.knowledgeBlocks.length > 0
                        ? pendingGate.grounding.knowledgeBlocks.slice(0, 5).map((kb, i) => (
                            <li key={i}>
                              <strong>
                                [{kb.kbId}] {kb.term}:
                              </strong>{" "}
                              {kb.coreMessage}
                            </li>
                          ))
                        : pendingGate.grounding.keyConcepts.slice(0, 5).map((kc, i) => (
                            <li key={i}>
                              <strong>{kc.term}:</strong> {kc.definition}
                            </li>
                          )))}
                    </ul>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-700 mb-1">
                      Ví dụ &amp; Công thức trọng tâm:
                    </div>
                    <ul className="text-xs text-slate-600 space-y-1 list-disc pl-4">
                      {pendingGate.grounding.formulasOrRules.slice(0, 3).map((fr, i) => (
                        <li key={`f_${i}`}>{fr}</li>
                      ))}
                      {pendingGate.grounding.practicalExamples.slice(0, 3).map((ex, i) => (
                        <li key={`e_${i}`}>{ex}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* BÁO CÁO AI CHECK CHẤT LƯỢNG & KHUNG TINH CHỈNH HỌC LIỆU */}
        {selectedMaterial && liveGate3Report && (
          <QualityCheckReportCard
            material={selectedMaterial}
            activeTemplate={activeTemplate}
            liveGate3Report={liveGate3Report}
            aiCheckAutoExpandSeq={aiCheckAutoExpandSeq}
            refinementPrompt={refinementPrompt}
            isRefining={isRefining}
            isCheckingQuality={isCheckingQuality}
            isRepairingQuality={isRepairingQuality}
            isGeneratingDossier={isGeneratingDossier}
            onRefinementPromptChange={onRefinementPromptChange}
            onRefineAndRegrade={onRefineAndRegrade}
            onRunAiQualityCheck={onRunAiQualityCheck}
            onRunQualityRepairLoop={onRunQualityRepairLoop}
            onGenerateCustomDossier={onGenerateCustomDossier}
            onBundleExported={onBundleExported}
          />
        )}

        {/* VÙNG XEM TRƯỚC HỌC LIỆU ĐA ĐỊNH DẠNG (5 TAB) */}
        {selectedMaterial ? (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-3.5 sm:px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => onPreviewTabChange("docx")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activePreviewTab === "docx"
                      ? "bg-white text-[#1E3A8A] shadow-xs font-semibold"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>1. DOCX</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewTabChange("slides")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activePreviewTab === "slides"
                      ? "bg-white text-[#1E3A8A] shadow-xs font-semibold"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Presentation className="w-3.5 h-3.5" />
                  <span>2. Slide ({selectedMaterial.slides?.length || 0})</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewTabChange("pdf")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activePreviewTab === "pdf"
                      ? "bg-white text-[#1E3A8A] shadow-xs font-semibold"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <FileImage className="w-3.5 h-3.5" />
                  <span>3. PDF/JPG ({selectedMaterial.pdfJpgPages?.length || 0})</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewTabChange("audio")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activePreviewTab === "audio"
                      ? "bg-white text-[#1E3A8A] shadow-xs font-semibold"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>4. Audio (.mp3)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewTabChange("video")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activePreviewTab === "video"
                      ? "bg-white text-[#1E3A8A] shadow-xs font-semibold"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>5. Video 3C (.mp4)</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <span className="text-xs font-medium text-slate-500 tabular-nums mr-1 hidden sm:inline">
                  {selectedMaterial.courseCode} · v{selectedMaterial.version}
                </span>
                {onQuickOpenReadView && (
                  <button
                    type="button"
                    onClick={() => onQuickOpenReadView(selectedMaterial, previewArtifactFormat)}
                    className="h-8 inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Xem lớn</span>
                  </button>
                )}
                {onQuickOpenRefineModal && (
                  <button
                    type="button"
                    title="Chỉnh sửa nội dung bằng AI, so sánh thay đổi và duyệt chốt phiên bản sang cột Quản lý Phiên bản"
                    onClick={() => onQuickOpenRefineModal(selectedMaterial, previewArtifactFormat)}
                    className="h-8 inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
                  >
                    <PencilLine className="w-3.5 h-3.5" />
                    <span>Sửa AI &amp; Duyệt</span>
                  </button>
                )}
                {onQuickDownloadArtifact && (
                  <button
                    type="button"
                    onClick={() => onQuickDownloadArtifact(selectedMaterial, previewArtifactFormat)}
                    className="h-8 inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tải .{previewArtifactFormat}</span>
                  </button>
                )}
              </div>
            </div>

            {/* TAB 1: DOCX PREVIEW */}
            {activePreviewTab === "docx" && (
              <div className="p-6 space-y-6 text-slate-900">
                {selectedMaterial.usedUploadedTemplate &&
                selectedMaterial.templateAlignedBlocks &&
                selectedMaterial.templateAlignedBlocks.length > 0 ? (
                  <div className="space-y-5">
                    {(() => {
                      const activeTemplateName = getActiveTemplateDisplayName(activeTemplate);
                      const appliedName =
                        selectedMaterial.templateFileName || activeTemplateName || "Mẫu hiện hành";
                      const differsFromActive =
                        Boolean(activeTemplateName) &&
                        Boolean(selectedMaterial.templateFileName) &&
                        selectedMaterial.templateFileName !== activeTemplateName;
                      return (
                        <div
                          className={`p-3 border rounded-lg text-xs flex flex-wrap items-center justify-between gap-2 ${
                            differsFromActive
                              ? "bg-amber-50 border-amber-300 text-amber-950"
                              : "bg-emerald-50 border-emerald-200 text-emerald-900"
                          }`}
                        >
                          <span>
                            {differsFromActive ? (
                              <>
                                Bản này sinh từ mẫu cũ{" "}
                                <strong>{appliedName}</strong> · Mẫu hiện hành mới nhất:{" "}
                                <strong>{activeTemplateName}</strong>.
                              </>
                            ) : (
                              <>
                                Đang hiển thị đúng cấu trúc file mẫu{" "}
                                <strong>{appliedName}</strong> (không sửa mẫu gốc).
                              </>
                            )}
                          </span>
                          <span className="font-mono text-[11px] px-2 py-0.5 bg-white border border-emerald-200 rounded text-emerald-800">
                            Tên tệp xuất: {selectedMaterial.lessonTitle}.docx
                          </span>
                        </div>
                      );
                    })()}

                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                      <div>
                        <span className="text-slate-500">Số tiết: </span>
                        <strong className="text-slate-900">
                          {selectedMaterial.periods || "Theo đề cương"}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Thời lượng dự kiến: </span>
                        <strong className="text-slate-900 tabular-nums">
                          {selectedMaterial.expectedDurationMinutes
                            ? `${selectedMaterial.expectedDurationMinutes} phút`
                            : "Linh hoạt"}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Lịch dạy: </span>
                        <strong className="text-slate-900 tabular-nums">
                          {selectedMaterial.scheduleDate
                            ? `Buổi ${selectedMaterial.sessionNumber} (${selectedMaterial.scheduleDate})`
                            : "Chưa gắn lịch"}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Nguồn đã dùng: </span>
                        <strong className="text-slate-900">
                          {selectedMaterial.sourceFileName || "Đề cương Tầng 2"}
                        </strong>
                      </div>
                    </div>

                    {selectedMaterial.templateAlignedBlocks.map((block, bIdx) => {
                      const cleanHeading = stripTemplateMarkers(block.heading || "");
                      const cleanParagraphs = (block.paragraphs || [])
                        .map((p) => stripTemplateMarkers(String(p || "")))
                        .filter(Boolean);
                      const cleanHeaders = (block.tableHeaders || []).map((th) =>
                        stripTemplateMarkers(String(th || ""))
                      );
                      const cleanRows = (block.tableRows || []).map((row) =>
                        row.map((cell) => stripTemplateMarkers(String(cell || "")))
                      );
                      const headingLower = cleanHeading.toLowerCase();
                      const joinedText = cleanParagraphs.join("\n");
                      const firstSecHeading = (
                        selectedMaterial.lessonSections[0]?.heading || ""
                      )
                        .toLowerCase()
                        .slice(0, 20);
                      const isContentBlock =
                        /nội dung|chi tiết|kiến thức|bài giảng/i.test(headingLower) &&
                        !/mục tiêu|lượng giá|đánh giá|tham khảo|ánh xạ|tiến trình|câu hỏi|kiểm tra/i.test(
                          headingLower
                        );
                      const expandSections =
                        isContentBlock &&
                        selectedMaterial.lessonSections.length > 0 &&
                        (joinedText.length < 700 ||
                          /trợ lý vutech đã biên soạn/i.test(joinedText) ||
                          (firstSecHeading.length >= 6 &&
                            !joinedText.toLowerCase().includes(firstSecHeading)));

                      return (
                        <section key={bIdx} className="space-y-2.5">
                          {cleanHeading && (
                            <h4 className="text-sm font-bold text-[#1E3A8A] border-b border-slate-200 pb-1">
                              {cleanHeading}
                            </h4>
                          )}
                          {expandSections ? (
                            <div className="space-y-3">
                              {selectedMaterial.lessonSections.map((sec, sIdx) => (
                                <article
                                  key={sIdx}
                                  className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {sec.sectionType && (
                                        <span className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide rounded bg-blue-100 text-[#1E3A8A] shrink-0">
                                          {sec.sectionType === "warmup"
                                            ? "Khởi động"
                                            : sec.sectionType === "activity"
                                              ? "Tương tác / Bài tập"
                                              : sec.sectionType === "summary"
                                                ? "Tổng kết & Dặn dò"
                                                : "Nội dung chính"}
                                        </span>
                                      )}
                                      <h5 className="font-display text-sm font-bold text-[#1E3A8A]">
                                        {sIdx + 1}. {sec.heading}
                                      </h5>
                                    </div>
                                    {sec.durationMinutes && (
                                      <span className="text-xs text-slate-500 tabular-nums shrink-0">
                                        {sec.durationMinutes}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                                    {sec.content}
                                  </p>
                                  {sec.examples && (
                                    <div className="p-3 bg-white border border-slate-200 rounded-md text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                                      <strong className="text-[#1E3A8A]">
                                        Ví dụ minh họa:{" "}
                                      </strong>
                                      {sec.examples}
                                    </div>
                                  )}
                                  {sec.keyTakeaways && sec.keyTakeaways.length > 0 && (
                                    <div className="pt-1">
                                      <div className="text-xs font-semibold text-slate-700 mb-1">
                                        Kiến thức – Kỹ năng – Thái độ cần đạt (CLO):
                                      </div>
                                      <ul className="list-disc pl-5 text-xs text-slate-700 space-y-0.5">
                                        {sec.keyTakeaways.map((tk, ti) => (
                                          <li key={ti}>{tk}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  {(sec.slideContent || sec.speakerNotes) && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                                      {sec.slideContent && (
                                        <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-md text-xs text-slate-800 whitespace-pre-line">
                                          <div className="font-bold text-[#1E3A8A] mb-1">
                                            Hiển thị trên Slide
                                          </div>
                                          {sec.slideContent}
                                        </div>
                                      )}
                                      {sec.speakerNotes && (
                                        <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-slate-800 whitespace-pre-line">
                                          <div className="font-bold text-amber-900 mb-1">
                                            Ghi chú giảng viên (Speaker Notes)
                                          </div>
                                          {sec.speakerNotes}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </article>
                              ))}
                            </div>
                          ) : (
                            cleanParagraphs.map((p, pIdx) => (
                              <p
                                key={pIdx}
                                className="text-sm text-slate-800 leading-relaxed whitespace-pre-line"
                              >
                                {p}
                              </p>
                            ))
                          )}
                          {(cleanHeaders.some(Boolean) ||
                            cleanRows.some((r) => r.some(Boolean))) && (
                          <div className="overflow-x-auto border border-slate-200 rounded-lg">
                            <table className="w-full text-left text-xs border-collapse">
                              {cleanHeaders.some(Boolean) && (
                                <thead className="bg-blue-50 text-[#1E3A8A]">
                                  <tr>
                                    {cleanHeaders.map((th, ti) => (
                                      <th
                                        key={ti}
                                        className="py-2 px-3 border-b border-slate-200"
                                      >
                                        {th}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                              )}
                              {cleanRows.length > 0 && (
                                <tbody className="divide-y divide-slate-200">
                                  {cleanRows.map((row, ri) => (
                                    <tr key={ri}>
                                      {row.map((cell, ci) => (
                                        <td key={ci} className="py-2 px-3">
                                          {cell}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              )}
                            </table>
                          </div>
                        )}
                      </section>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-slate-200 text-center text-xs">
                      <div>
                        <div className="font-bold text-[#1E3A8A]">
                          TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH
                        </div>
                        <div className="font-semibold text-slate-800 uppercase mt-0.5">
                          {selectedMaterial.faculty}
                        </div>
                        <div className="text-slate-500 italic mt-0.5">
                          VUTECH · vutech.edu.vn
                        </div>
                      </div>
                      <div>
                        <div className="font-bold text-slate-900">
                          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                        </div>
                        <div className="font-semibold text-slate-800 underline underline-offset-4 mt-0.5">
                          Độc lập - Tự do - Hạnh phúc
                        </div>
                      </div>
                    </div>

                    <div className="text-center">
                      <h3 className="font-display text-lg font-bold text-[#1E3A8A]">
                        BÀI GIẢNG CHUẨN ĐẦU RA: {selectedMaterial.lessonTitle.toUpperCase()}
                      </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Học phần: {selectedMaterial.courseCode} — {selectedMaterial.courseName} (
                    {selectedMaterial.credits} tín chỉ)
                  </p>
                  <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-lg text-left grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500">Số tiết: </span>
                      <strong className="text-slate-900">
                        {selectedMaterial.periods || "Theo đề cương"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Thời lượng dự kiến: </span>
                      <strong className="text-slate-900 tabular-nums">
                        {selectedMaterial.expectedDurationMinutes
                          ? `${selectedMaterial.expectedDurationMinutes} phút`
                          : "Linh hoạt"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Lịch dạy: </span>
                      <strong className="text-slate-900 tabular-nums">
                        {selectedMaterial.scheduleDate
                          ? `Buổi ${selectedMaterial.sessionNumber} (${selectedMaterial.scheduleDate})`
                          : "Chưa gắn lịch"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Nguồn đã dùng: </span>
                      <strong className="text-slate-900">
                        {selectedMaterial.sourceFileName || "Đề cương Tầng 2"}
                      </strong>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide mb-2">
                    I. Mục tiêu bài học theo thang Bloom
                  </h4>
                  <ul className="list-disc pl-5 text-sm text-slate-800 space-y-1">
                    {selectedMaterial.lessonObjectives.map((obj, idx) => (
                      <li key={idx}>{obj}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide mb-2">
                    II. Bảng ánh xạ CLO – PLO
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-blue-50 text-[#1E3A8A]">
                        <tr>
                          <th className="py-2 px-3 border-b border-slate-200">CLO</th>
                          <th className="py-2 px-3 border-b border-slate-200">Mô tả</th>
                          <th className="py-2 px-3 border-b border-slate-200">PLO</th>
                          <th className="py-2 px-3 border-b border-slate-200">Bloom</th>
                          <th className="py-2 px-3 border-b border-slate-200">Đóng góp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedMaterial.mappings.map((m, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-bold text-[#1E3A8A]">{m.cloCode}</td>
                            <td className="py-2 px-3">{m.cloDescription}</td>
                            <td className="py-2 px-3 font-medium">{m.ploCodes}</td>
                            <td className="py-2 px-3">{m.bloomLevel}</td>
                            <td className="py-2 px-3 text-slate-600">{m.contributionNote}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide mb-2">
                    III. Tiến trình lên lớp phân nhịp (15–20 phút / nhịp)
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-blue-50 text-[#1E3A8A]">
                        <tr>
                          <th className="py-2 px-3 border-b border-slate-200">Giai đoạn</th>
                          <th className="py-2 px-3 border-b border-slate-200">Thời lượng</th>
                          <th className="py-2 px-3 border-b border-slate-200">Nội dung</th>
                          <th className="py-2 px-3 border-b border-slate-200">Hoạt động sư phạm</th>
                          <th className="py-2 px-3 border-b border-slate-200">Video 3–7'</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedMaterial.pacing.map((p, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-semibold">{p.phase}</td>
                            <td className="py-2 px-3 tabular-nums">{p.durationMinutes}</td>
                            <td className="py-2 px-3">{p.topic}</td>
                            <td className="py-2 px-3 text-slate-600">{p.pedagogicalActivity}</td>
                            <td className="py-2 px-3 text-slate-600">{p.microVideoBeat}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide">
                    IV. Nội dung chi tiết bài giảng
                  </h4>
                  {selectedMaterial.lessonSections.map((sec, idx) => (
                    <article
                      key={idx}
                      className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {sec.sectionType && (
                            <span className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide rounded bg-blue-100 text-[#1E3A8A] shrink-0">
                              {sec.sectionType === "warmup"
                                ? "Khởi động"
                                : sec.sectionType === "activity"
                                  ? "Tương tác / Bài tập"
                                  : sec.sectionType === "summary"
                                    ? "Tổng kết & Dặn dò"
                                    : "Nội dung chính"}
                            </span>
                          )}
                          <h5 className="font-display text-sm font-bold text-[#1E3A8A]">
                            {idx + 1}. {sec.heading}
                          </h5>
                        </div>
                        {sec.durationMinutes && (
                          <span className="text-xs text-slate-500 tabular-nums shrink-0">
                            {sec.durationMinutes}
                          </span>
                        )}
                      </div>
                      {sec.contextHook && (
                        <div className="p-2.5 bg-sky-50/70 border border-sky-200 rounded-md text-xs text-slate-800 leading-relaxed">
                          <strong className="text-sky-900">Bối cảnh dẫn nhập (Context): </strong>
                          {sec.contextHook}
                        </div>
                      )}
                      <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                        {sec.content}
                      </p>
                      {sec.examples && (
                        <div className="p-3 bg-white border border-slate-200 rounded-md text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                          <strong className="text-[#1E3A8A]">Ví dụ minh họa: </strong>
                          {sec.examples}
                        </div>
                      )}
                      {sec.callToAction && (
                        <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-md text-xs text-emerald-950 leading-relaxed">
                          <strong className="text-emerald-900">Vận dụng ngay (Call to Action): </strong>
                          {sec.callToAction}
                        </div>
                      )}
                      {sec.keyTakeaways && sec.keyTakeaways.length > 0 && (
                        <ul className="list-disc pl-5 text-xs text-slate-700 space-y-0.5 pt-1">
                          {sec.keyTakeaways.map((tk, ti) => (
                            <li key={ti}>{tk}</li>
                          ))}
                        </ul>
                      )}
                      {(sec.slideContent || sec.speakerNotes) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                          {sec.slideContent && (
                            <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-md text-xs text-slate-800 whitespace-pre-line">
                              <div className="font-bold text-[#1E3A8A] mb-1">
                                Hiển thị trên Slide
                              </div>
                              {sec.slideContent}
                            </div>
                          )}
                          {sec.speakerNotes && (
                            <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-slate-800 whitespace-pre-line">
                              <div className="font-bold text-amber-900 mb-1">
                                Ghi chú giảng viên (Speaker Notes)
                              </div>
                              {sec.speakerNotes}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>

                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide">
                    V. Hệ thống câu hỏi lượng giá
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5">
                      <div className="font-bold text-slate-900">Câu hỏi khởi động đầu giờ</div>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700">
                        {selectedMaterial.assessments.warmupQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5">
                      <div className="font-bold text-slate-900">Câu hỏi kiểm tra giữa giờ</div>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700">
                        {selectedMaterial.assessments.midLessonQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {selectedMaterial.assessments.mcqQuestions.map((mcq, i) => (
                      <div
                        key={i}
                        className="p-3 bg-white border border-slate-200 rounded-lg text-xs space-y-1.5"
                      >
                        <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-1.5">
                          <span>
                            Câu trắc nghiệm {i + 1}: {mcq.question}
                          </span>
                          <span className="px-1.5 py-0.5 text-[10px] font-bold bg-blue-50 text-[#1E3A8A] border border-blue-200 rounded">
                            {mcq.cloCode}
                            {mcq.bloomLevel ? ` · ${mcq.bloomLevel}` : ""}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {mcq.options.map((opt, oi) => (
                            <div
                              key={oi}
                              className={`px-2.5 py-1.5 rounded border ${
                                oi === mcq.correctIndex
                                  ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-medium"
                                  : "bg-slate-50 border-slate-200 text-slate-700"
                              }`}
                            >
                              <div>
                                {String.fromCharCode(65 + oi)}. {opt}
                              </div>
                              {mcq.optionFeedback?.[oi] && (
                                <div className="text-[10px] opacity-80 mt-0.5 italic">
                                  → {mcq.optionFeedback[oi]}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          <strong>Giải thích:</strong> {mcq.explanation}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2">
                    {selectedMaterial.assessments.essayQuestions.map((eq, i) => (
                      <div
                        key={i}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1"
                      >
                        <div className="font-semibold text-slate-900">
                          Câu tự luận {i + 1} ({eq.cloCode}
                          {eq.bloomLevel ? ` · ${eq.bloomLevel}` : ""}): {eq.prompt}
                        </div>
                        <div className="text-slate-600">
                          <strong>Hướng dẫn chấm:</strong> {eq.gradingGuide}
                        </div>
                      </div>
                    ))}
                  </div>

                  {selectedMaterial.assessments.flashcards &&
                    selectedMaterial.assessments.flashcards.length > 0 && (
                      <div className="space-y-2 pt-2">
                        <div className="text-xs font-bold text-[#1E3A8A]">
                          Thẻ ghi nhớ ôn tập — Flashcards ({selectedMaterial.assessments.flashcards.length} thẻ · Chống quên Ebbinghaus)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {selectedMaterial.assessments.flashcards.map((fc, fi) => (
                            <div
                              key={fc.id || fi}
                              className="p-3 bg-blue-50/50 border border-blue-200 rounded-lg text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2 font-bold text-[#1E3A8A]">
                                <span>Thẻ {fi + 1}: {fc.front}</span>
                                {fc.cloCode && (
                                  <span className="text-[10px] px-1.5 py-0.5 bg-white border border-blue-200 rounded shrink-0">
                                    {fc.cloCode}
                                  </span>
                                )}
                              </div>
                              <p className="text-slate-800 leading-relaxed">{fc.back}</p>
                              {fc.hint && (
                                <p className="text-[11px] text-slate-500 italic">
                                  Mẹo nhớ: {fc.hint}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                </div>

                <div>
                  <h4 className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide mb-2">
                    VI. Tài liệu tham khảo
                  </h4>
                  <ul className="list-decimal pl-5 text-xs text-slate-700 space-y-1">
                    {selectedMaterial.references.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 2: SLIDES PREVIEW */}
            {activePreviewTab === "slides" && (
              <div>
                {!selectedMaterial.slides || selectedMaterial.slides.length === 0 ? (
                  <div className="p-5 py-12 text-center space-y-3">
                    <Presentation className="w-10 h-10 text-[#1E3A8A] mx-auto opacity-80" />
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Chưa chuyển hóa bộ Slide thuyết trình đồ họa (.pptx)
                    </h3>
                    <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
                      Hỗ trợ <strong>11 bố cục đồ họa 16:9</strong> gồm Bảng biểu native, Biểu đồ số liệu, Sơ đồ kỹ thuật SVG, Chèn ảnh thật từ máy tính, Sơ đồ quy trình, So sánh 2 vế, Khung Code/Công thức tối và Quiz 2×2.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      {onBuildInstantSlides && (
                        <button
                          type="button"
                          onClick={onBuildInstantSlides}
                          disabled={isGeneratingSlides || isGeneratingClaudeSlides}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 disabled:opacity-50 rounded-lg"
                        >
                          <Sparkles className="w-4 h-4 text-emerald-700" />
                          <span>Dựng nhanh có Bảng biểu (0 API)</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onGenerateSlides}
                        disabled={isGeneratingSlides || isGeneratingClaudeSlides}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg"
                      >
                        {isGeneratingSlides ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-blue-200" />
                        )}
                        <span>
                          {isGeneratingSlides
                            ? "Gemini đang thiết kế Slide..."
                            : "Gemini thiết kế Slide (1 API)"}
                        </span>
                      </button>
                      {onGenerateSlidesWithClaude && (
                        <button
                          type="button"
                          onClick={onGenerateSlidesWithClaude}
                          disabled={isGeneratingSlides || isGeneratingClaudeSlides}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 disabled:opacity-50 rounded-lg"
                        >
                          {isGeneratingClaudeSlides ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Sparkles className="w-4 h-4 text-violet-200" />
                          )}
                          <span>
                            {isGeneratingClaudeSlides
                              ? "Claude đang thiết kế..."
                              : isClaudeConnected
                                ? "Claude thiết kế Slide (SVG + Bảng)"
                                : "Dùng Claude Key làm Slide đẹp"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <SlideDeckPreview
                    material={selectedMaterial}
                    slides={selectedMaterial.slides}
                    themeKey={selectedMaterial.slideTheme || "vutech_navy"}
                    isGeneratingSlides={isGeneratingSlides}
                    isAddingCustomSlide={isAddingCustomSlide}
                    isRefiningSingleSlide={isRefiningSingleSlide}
                    isClaudeConnected={isClaudeConnected}
                    claudeModel={claudeModel}
                    isGeneratingClaudeSlides={isGeneratingClaudeSlides}
                    onOpenClaudeKeyModal={onOpenClaudeKeyModal}
                    onGenerateSlidesWithClaude={onGenerateSlidesWithClaude}
                    onEnhanceSingleSlideWithClaude={onEnhanceSingleSlideWithClaude}
                    onChangeTheme={(theme) => onChangeSlideTheme?.(theme)}
                    onUpdateSlide={onUpdateSlide}
                    onRefineSingleSlideWithPrompt={onRefineSingleSlideWithPrompt}
                    onAddCustomSlideWithPrompt={onAddCustomSlideWithPrompt}
                    onInsertManualSlide={onInsertManualSlide}
                    onDeleteSlide={onDeleteSlide}
                    onMoveSlide={onMoveSlide}
                    onRegenerateSlides={onGenerateSlides}
                    onBuildInstantSlides={onBuildInstantSlides}
                    onDownloadPptx={() => onQuickDownloadArtifact?.(selectedMaterial, "pptx")}
                  />
                )}
              </div>
            )}

            {/* TAB 3: PDF (JPG PAGES) PREVIEW */}
            {activePreviewTab === "pdf" && (
              <div className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
                      Xem trước PDF đóng gói từ các trang ảnh (.JPG)
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Mỗi trang được kết xuất trực tiếp thành ảnh .JPG sắc nét chuẩn A4, không vỡ font khi xuất .PDF.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onGeneratePdfJpg}
                      disabled={isGeneratingPdfJpg}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg disabled:opacity-50"
                    >
                      {isGeneratingPdfJpg ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>Kết xuất lại trang ảnh JPG</span>
                    </button>
                    {selectedMaterial.pdfJpgPages &&
                      selectedMaterial.pdfJpgPages.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onDownloadPdf(selectedMaterial)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Tải PDF (.pdf)</span>
                        </button>
                      )}
                  </div>
                </div>

                {!selectedMaterial.pdfJpgPages ||
                selectedMaterial.pdfJpgPages.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <FileImage className="w-10 h-10 text-[#1E3A8A] mx-auto opacity-80" />
                    <p className="text-xs text-slate-600">
                      Chưa kết xuất trang ảnh .JPG cho phiên bản v{selectedMaterial.version}.
                    </p>
                    <button
                      type="button"
                      onClick={onGeneratePdfJpg}
                      disabled={isGeneratingPdfJpg}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg"
                    >
                      <FileImage className="w-4 h-4" />
                      <span>Tạo các trang ảnh JPG & đóng gói PDF</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {selectedMaterial.pdfJpgPages.map((pg) => (
                      <div
                        key={pg.pageNumber}
                        className="border border-slate-200 rounded-xl overflow-hidden bg-slate-100 flex flex-col"
                      >
                        <div className="px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800">{pg.title}</span>
                          <button
                            type="button"
                            onClick={() => onDownloadSingleJpg(selectedMaterial, pg)}
                            className="inline-flex items-center gap-1 text-[#1E3A8A] hover:underline font-medium"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Tải .jpg</span>
                          </button>
                        </div>
                        <div className="p-3 flex justify-center">
                          <img
                            src={pg.dataUrl}
                            alt={`${selectedMaterial.lessonTitle} - ${pg.title}`}
                            className="w-full h-auto rounded border border-slate-300 shadow-xs bg-white"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: AUDIO (.MP3 / .WAV) PREVIEW */}
            {activePreviewTab === "audio" && (
              <div className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
                      Học liệu Âm thanh & Thuyết minh Giọng Việt (.mp3 / .wav)
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Nghe trực tiếp bằng trình phát Audio hoặc giọng đọc Tiếng Việt của hệ thống và tải về lưu trữ.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onGenerateAudio}
                      disabled={isGeneratingAudio}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg disabled:opacity-50"
                    >
                      {isGeneratingAudio ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {selectedMaterial.audioDataUrl
                          ? "Tạo lại Audio"
                          : "Tạo học liệu Audio"}
                      </span>
                    </button>

                    {selectedMaterial.audioDataUrl && (
                      <button
                        type="button"
                        onClick={() => onDownloadAudio(selectedMaterial)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Tải tệp Audio</span>
                      </button>
                    )}
                  </div>
                </div>

                {selectedMaterial.audioDataUrl ? (
                  <div className="space-y-4">
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                      <audio
                        controls
                        src={selectedMaterial.audioDataUrl}
                        className="w-full"
                      />
                      {selectedMaterial.audioScript && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-xs text-slate-600">
                            Đọc toàn bộ lời giảng bằng giọng Tiếng Việt trình duyệt:
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleSpeakText(selectedMaterial.audioScript || "")
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                          >
                            {isSpeaking ? (
                              <>
                                <Square className="w-3.5 h-3.5 fill-current" />
                                <span>Dừng phát giọng đọc</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>Phát giọng đọc Tiếng Việt</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>

                    {selectedMaterial.audioScript && (
                      <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2">
                        <div className="text-xs font-bold text-[#1E3A8A]">
                          Kịch bản lời giảng Audio:
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                          {selectedMaterial.audioScript}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-10 text-center space-y-3">
                    <Volume2 className="w-10 h-10 text-[#1E3A8A] mx-auto opacity-80" />
                    <p className="text-xs text-slate-600">
                      Bấm nút <strong>Tạo học liệu Audio</strong> để biên soạn lời giảng và đóng gói tệp âm thanh.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: VIDEO 3C & MP4 PREVIEW */}
            {activePreviewTab === "video" && (
              <div className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
                      Video Vi Mô 3C (3–7 phút) & Kết xuất Video (.mp4)
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Xây dựng kịch bản phân cảnh 3C (Context – Content – Call to Action) và kết xuất video trực tiếp.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onGenerateVideo}
                      disabled={isGeneratingVideo}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg disabled:opacity-50"
                    >
                      {isGeneratingVideo ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[#1E3A8A]" />
                      )}
                      <span>
                        {selectedMaterial.videoScenes?.length
                          ? "Tạo lại Kịch bản 3C"
                          : "AI Tạo Kịch bản 3C"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onRenderMp4}
                      disabled={isRenderingMp4}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg disabled:opacity-50"
                    >
                      {isRenderingMp4 ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Film className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isRenderingMp4
                          ? "Đang dựng Video..."
                          : "Kết xuất Video (.mp4)"}
                      </span>
                    </button>

                    {selectedMaterial.videoDataUrl && (
                      <button
                        type="button"
                        onClick={() => onDownloadMp4(selectedMaterial)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Tải Video</span>
                      </button>
                    )}
                  </div>
                </div>

                {selectedMaterial.videoDataUrl && (
                  <div className="p-3 bg-slate-900 rounded-xl overflow-hidden">
                    <video
                      controls
                      src={selectedMaterial.videoDataUrl}
                      className="w-full max-h-[380px] rounded-lg mx-auto"
                    />
                  </div>
                )}

                {!selectedMaterial.videoScenes ||
                selectedMaterial.videoScenes.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <Film className="w-10 h-10 text-[#1E3A8A] mx-auto opacity-80" />
                    <h4 className="font-display text-sm font-bold text-slate-900">
                      Chưa tạo kịch bản Video vi mô 3–7 phút (Cấu trúc 3C)
                    </h4>
                    <button
                      type="button"
                      onClick={onGenerateVideo}
                      disabled={isGeneratingVideo}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg"
                    >
                      {isGeneratingVideo ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Play className="w-4 h-4 fill-current text-blue-200" />
                      )}
                      <span>
                        {isGeneratingVideo
                          ? "Đang dựng kịch bản Video 3C..."
                          : "AI Tạo Kịch Bản Video Vi Mô 3C"}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-[#1E3A8A] text-white">
                        <tr>
                          <th className="py-2.5 px-3">Cảnh</th>
                          <th className="py-2.5 px-3">Thời lượng</th>
                          <th className="py-2.5 px-3">Nội dung hiển thị trên màn hình</th>
                          <th className="py-2.5 px-3">Lời bình (Voiceover)</th>
                          <th className="py-2.5 px-3">Prompt tạo hình ảnh minh họa</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedMaterial.videoScenes.map((sc) => (
                          <tr key={sc.sceneNumber} className="hover:bg-slate-50">
                            <td className="p-3 align-top whitespace-nowrap">
                              <div className="font-bold text-[#1E3A8A] tabular-nums">
                                Cảnh {sc.sceneNumber}
                              </div>
                              <div className="text-[11px] font-medium text-slate-600 mt-0.5">
                                {sc.stage3C}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 max-w-[120px] truncate">
                                {sc.videoModuleTitle}
                              </div>
                            </td>
                            <td className="p-3 align-top tabular-nums whitespace-nowrap font-medium text-slate-700">
                              {sc.duration}
                            </td>
                            <td className="p-3 align-top text-slate-800 whitespace-pre-line">
                              {sc.onScreenText}
                            </td>
                            <td className="p-3 align-top text-slate-700 leading-relaxed">
                              {sc.voiceover}
                            </td>
                            <td className="p-3 align-top text-slate-600 bg-slate-50/70">
                              {sc.imagePrompt}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>
        ) : !pendingGate && isPipelineRunning ? (
          /* LIVE EXECUTION FOCUS CARD ON FIRST RUN */
          <section className="bg-white border border-blue-200 rounded-2xl p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                <Loader2 className="w-5 h-5 text-[#1E3A8A] animate-spin" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#1E3A8A]">
                  Hệ thống 6 AI Agents đang làm việc...
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {activeActivityLabel || "Đang phân tích chuẩn đầu ra, khóa cấu trúc mẫu và xây dựng học liệu."}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {agentSteps.map((step) => (
                <div
                  key={step.key}
                  className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                    step.status === "running"
                      ? "bg-blue-50 border-[#1E3A8A] text-[#1E3A8A]"
                      : step.status === "done"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : step.status === "waiting_approval"
                          ? "bg-amber-50 border-amber-200 text-amber-900"
                          : "bg-slate-50 border-slate-200 text-slate-500"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">
                      {step.stepNumber}. {step.title}
                    </div>
                    <div className="text-[11px] opacity-85 truncate mt-0.5">
                      {step.summary || step.subtitle}
                    </div>
                  </div>
                  {step.status === "running" && (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  )}
                  {step.status === "done" && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                </div>
              ))}
            </div>
          </section>
        ) : !pendingGate ? (
          /* WELCOME / OVERVIEW STATE */
          <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="flex items-start gap-3.5 min-w-0">
                <VutechLogo className="w-12 h-12 sm:w-14 sm:h-14 shrink-0" />
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#1E3A8A] leading-snug">
                    Trợ lý Chuyển đổi số Học liệu VUTECH
                  </h2>
                  <p className="text-xs text-slate-600 mt-1 italic">
                    “Giữ vững truyền thống – Đổi mới sáng tạo – Làm chủ công nghệ – Vươn tới tương lai”
                  </p>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                    Đóng góp ý kiến: <strong className="text-slate-700">Lê Văn Vinh</strong> · Điện thoại: <strong className="text-slate-700">0915.968.366</strong>
                  </p>
                </div>
              </div>

              {!isGeminiConnected && (
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="h-10 inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-2xs"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Kết nối Gemini API Key</span>
                </button>
              )}
            </div>

            {/* Interactive Readiness Strip */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700">
                Kiểm tra nhanh trước khi soạn bài (bấm vào mục để mở ngay):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                    isGeminiConnected
                      ? "bg-emerald-50/70 border-emerald-200 text-emerald-900 hover:bg-emerald-50"
                      : "bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100/70"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 shrink-0" />
                      <span>Gemini API Key</span>
                    </div>
                    <div className="text-[11px] opacity-85 truncate mt-0.5">
                      {isGeminiConnected ? "Đã kết nối" : "Cần dán mã khóa"}
                    </div>
                  </div>
                  {isGeminiConnected ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onFocusTier?.(1)}
                  className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                    hasPlo
                      ? "bg-emerald-50/70 border-emerald-200 text-emerald-900 hover:bg-emerald-50"
                      : "bg-slate-50 border-slate-200 text-slate-800 hover:border-[#1E3A8A]/40 hover:bg-blue-50/40"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold">1. Chuẩn đầu ra PLO</div>
                    <div className="text-[11px] opacity-80 truncate mt-0.5">
                      {hasPlo ? "Đã lưu Tầng 1" : "Tải / dán PLO"}
                    </div>
                  </div>
                  {hasPlo ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onFocusTier?.(1)}
                  className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                    hasTemplate
                      ? "bg-emerald-50/70 border-emerald-200 text-emerald-900 hover:bg-emerald-50"
                      : "bg-slate-50 border-slate-200 text-slate-800 hover:border-[#1E3A8A]/40 hover:bg-blue-50/40"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold">2. Mẫu bài giảng</div>
                    <div className="text-[11px] opacity-80 truncate mt-0.5">
                      {hasTemplate ? "Đã khóa mẫu gốc" : "Tải mẫu hoặc AI tạo"}
                    </div>
                  </div>
                  {hasTemplate ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onFocusTier?.(2)}
                  className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                    courseCount > 0
                      ? "bg-emerald-50/70 border-emerald-200 text-emerald-900 hover:bg-emerald-50"
                      : "bg-slate-50 border-slate-200 text-slate-800 hover:border-[#1E3A8A]/40 hover:bg-blue-50/40"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold">3. Học phần (CLO)</div>
                    <div className="text-[11px] opacity-80 truncate mt-0.5">
                      {courseCount > 0 ? `${courseCount} môn sẵn sàng` : "Thêm đề cương môn"}
                    </div>
                  </div>
                  {courseCount > 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <button
                type="button"
                onClick={() => onFocusTier?.(1)}
                className="p-4 bg-slate-50/80 hover:bg-blue-50/40 border border-slate-200 hover:border-blue-300 rounded-xl space-y-1.5 text-left transition-all group"
              >
                <div className="font-semibold text-sm text-slate-900 group-hover:text-[#1E3A8A] flex items-center justify-between gap-2 transition-colors">
                  <span>Bước 1 · Nạp nền tảng</span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#1E3A8A] group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Kéo-thả hoặc tải lên PLO và Mẫu `.docx` (giữ nguyên 100% khung gốc), sau đó thêm Đề cương học phần 1 lần duy nhất.
                </p>
              </button>
              <button
                type="button"
                onClick={() => onFocusTier?.(3)}
                className="p-4 bg-slate-50/80 hover:bg-blue-50/40 border border-slate-200 hover:border-blue-300 rounded-xl space-y-1.5 text-left transition-all group"
              >
                <div className="font-semibold text-sm text-slate-900 group-hover:text-[#1E3A8A] flex items-center justify-between gap-2 transition-colors">
                  <span>Bước 2 · Lịch dạy &amp; 6 AI Agents</span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#1E3A8A] group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tạo Lịch trình tự trừ ngày lễ Việt Nam, nạp giáo trình/ý tưởng giảng viên và duyệt khung tại Cổng 1 để xuất đa định dạng.
                </p>
              </button>
              <div className="p-4 bg-slate-50/80 border border-slate-200 rounded-xl space-y-1.5">
                <div className="font-semibold text-sm text-slate-900">
                  Bước 3 · Đọc · Kiểm · Sửa &amp; V.1
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Mở hộp thoại Sửa AI để kiểm định 5 tiêu chí, tinh chỉnh từng khối, so sánh Diff và đóng băng các phiên bản duyệt bất biến V.1, V.2, V.3.
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-lg flex items-center gap-3 text-xs text-slate-700">
              <ClipboardCheck className="w-4 h-4 text-[#1E3A8A] shrink-0" />
              <span>
                Mọi bộ PLO, Mẫu bài giảng, Học phần, Lịch dạy và Bài giảng của Thầy/Cô đều được tự động lưu bền vững vào{" "}
                <strong>CSDL Server (PostgreSQL) &amp; bộ đệm trình duyệt</strong> để mở lại chọn ngay ở những lần sau mà không phải chạy lại AI.
              </span>
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
};
