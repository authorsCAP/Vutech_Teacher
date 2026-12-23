import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Download,
  Eye,
  FileCheck2,
  FileImage,
  FileJson,
  FileSpreadsheet,
  FileText,
  Film,
  KeyRound,
  Layers,
  Loader2,
  LogIn,
  MessageSquare,
  PencilLine,
  Play,
  Presentation,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import type {
  AgentStepState,
  ArtifactFormatKey,
  DigitalMaterial,
  JpgPageAsset,
  MaterialActionMode,
  MaterialActionResult,
  OutputFormatKey,
  PacingSegment,
  PendingPipelineGate,
  PloCloMappingRow,
  PreviewFormatTab,
  SelectedOutputsConfig,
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
import {
  downloadContentJsonV3,
  downloadGoogleFormsQuizScript,
  exportPracticeWorksheetDocx,
  exportQualityAuditReportDocx,
  exportQuestionBankDocx,
} from "../utils/dossierExporters";
import { ExpandableTextarea } from "./ExpandableTextarea";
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
  isRepairingQuality?: boolean;
  isGeneratingDossier?: boolean;
  isGeneratingSlides: boolean;
  isGeneratingVideo: boolean;
  isGeneratingPdfJpg: boolean;
  isGeneratingAudio: boolean;
  isRenderingMp4: boolean;
  materialActionResult: MaterialActionResult | null;
  isRunningMaterialAction: boolean;
  errorMessage: string | null;
  onToggleOutputFormat: (key: OutputFormatKey) => void;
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
  onRunQualityRepairLoop?: () => void;
  onChangeSlideTheme?: (theme: SlideThemeKey) => void;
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
  isRepairingQuality = false,
  isGeneratingDossier = false,
  isGeneratingSlides,
  isGeneratingVideo,
  isGeneratingPdfJpg,
  isGeneratingAudio,
  isRenderingMp4,
  materialActionResult,
  isRunningMaterialAction,
  errorMessage,
  onToggleOutputFormat,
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
  onRunQualityRepairLoop,
  onChangeSlideTheme,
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
  const [showRubricDetail, setShowRubricDetail] = useState(false);
  const [showGate3Detail, setShowGate3Detail] = useState(false);
  const [showDossierDrawer, setShowDossierDrawer] = useState(false);
  const [customDossierPrompt, setCustomDossierPrompt] = useState("");
  const [isSpeaking, setIsSpeaking] = useState(false);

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
  const progressPercent = Math.round((completedAgentCount / Math.max(1, agentSteps.length)) * 100);

  const previewArtifactFormat: ArtifactFormatKey =
    activePreviewTab === "slides"
      ? "pptx"
      : activePreviewTab === "audio"
        ? "mp3"
        : activePreviewTab === "video"
          ? "mp4"
          : "docx";

  return (
    <main className="flex-1 min-w-0 bg-[#EFF3F8] flex flex-col overflow-hidden">
      {/* Thanh hiển thị tiến trình 6 Tác tử AI & Bộ chọn Định dạng đầu ra */}
      <div className="shrink-0 bg-white border-b border-slate-200/90 px-4 sm:px-6 py-3.5 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="font-display text-base leading-snug font-semibold text-slate-900 truncate">
              Điều phối 6 AI Agents Soạn Học liệu
            </h2>
            {hasActiveProgress && (
              <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[11px] font-semibold text-[#1E3A8A] tabular-nums shrink-0">
                {completedAgentCount}/{agentSteps.length}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {isPipelineRunning && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A8A]">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>Đang xử lý &amp; xuất học liệu...</span>
              </span>
            )}
            {pendingGate && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>Chờ duyệt khung (Cổng 1)</span>
              </span>
            )}
          </div>
        </div>

        {hasActiveProgress && (
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                completedAgentCount === agentSteps.length
                  ? "bg-emerald-500"
                  : "bg-[#1E3A8A]"
              }`}
              style={{ width: `${Math.max(8, progressPercent)}%` }}
            />
          </div>
        )}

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

        <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-2">
          {agentSteps.map((step) => {
            const isRunning = step.status === "running";
            const isDone = step.status === "done";
            const isWaiting = step.status === "waiting_approval";
            const isError = step.status === "error";

            let boxStyle = "bg-slate-50 border-slate-200 text-slate-600";
            if (isRunning) boxStyle = "bg-blue-50 border-[#1E3A8A] text-[#1E3A8A]";
            else if (isDone) boxStyle = "bg-emerald-50 border-emerald-300 text-emerald-900";
            else if (isWaiting) boxStyle = "bg-amber-50 border-amber-300 text-amber-900";
            else if (isError) boxStyle = "bg-red-50 border-red-300 text-red-800";

            return (
              <div
                key={step.key}
                className={`px-2.5 py-2 rounded-lg border text-xs transition-colors ${boxStyle}`}
              >
                <div className="flex items-center justify-between gap-1 font-semibold leading-tight">
                  <span className="truncate tabular-nums">
                    {step.stepNumber}. {step.title}
                  </span>
                  {isRunning && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                  {isWaiting && <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                </div>
                <div className="text-[11px] opacity-85 truncate mt-1">
                  {step.summary || step.subtitle}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bộ chọn Định dạng tệp đầu ra để lưu vào Panel 3 */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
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

        {/* KHUNG TINH CHỈNH & BỔ SUNG HỌC LIỆU */}
        {selectedMaterial && (
          <section
            className={`bg-white rounded-xl border p-4 space-y-3 ${
              selectedMaterial.rubric.totalScore < 21
                ? "border-amber-400 bg-amber-50/30"
                : "border-slate-200"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#1E3A8A]" />
                <h2 className="font-display text-xs sm:text-sm font-bold text-slate-900">
                  Khung Tinh chỉnh & Bổ sung Học liệu: {selectedMaterial.lessonTitle} (v
                  {selectedMaterial.version})
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {liveGate3Report && (
                  <button
                    type="button"
                    onClick={() => setShowGate3Detail((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border tabular-nums ${
                      liveGate3Report.passed
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-amber-50 text-amber-900 border-amber-300"
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      Cổng 3: {liveGate3Report.passedCount}/{liveGate3Report.totalRules} luật
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowRubricDetail(!showRubricDetail)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border tabular-nums ${
                    selectedMaterial.rubric.passed
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-amber-50 text-amber-900 border-amber-300"
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>
                    Rubric: {selectedMaterial.rubric.totalScore}/
                    {selectedMaterial.rubric.maxScore} —{" "}
                    {selectedMaterial.rubric.passed ? "Đạt chuẩn" : "Cần nâng cấp"}
                  </span>
                </button>

                {onRunQualityRepairLoop &&
                  (!selectedMaterial.rubric.passed ||
                    (liveGate3Report && !liveGate3Report.passed)) && (
                    <button
                      type="button"
                      onClick={onRunQualityRepairLoop}
                      disabled={isRepairingQuality || isRefining}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 rounded-md transition-colors"
                    >
                      {isRepairingQuality ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isRepairingQuality
                          ? "Đang tự lặp sửa..."
                          : "Tự sửa 1 vòng đạt chuẩn"}
                      </span>
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() => setShowDossierDrawer((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors ${
                    showDossierDrawer
                      ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                      : "bg-blue-50 text-[#1E3A8A] border-blue-200 hover:bg-blue-100"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Hồ sơ bổ trợ</span>
                </button>
              </div>
            </div>

            {/* Hồ sơ giảng dạy bổ trợ theo yêu cầu (1 click hoặc AI tùy chọn) */}
            {showDossierDrawer && (
              <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1E3A8A]">
                    Xuất nhanh Bộ Hồ sơ Giảng dạy &amp; Chuẩn trao đổi
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDossierDrawer(false)}
                    className="p-1 text-slate-400 hover:text-slate-700 rounded"
                    aria-label="Đóng hồ sơ bổ trợ"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void exportQuestionBankDocx(selectedMaterial)}
                    className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-blue-50 border border-slate-300 rounded-lg"
                  >
                    <FileCheck2 className="w-3.5 h-3.5 text-[#1E3A8A]" />
                    <span>Ngân hàng câu hỏi (.docx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportPracticeWorksheetDocx(selectedMaterial)}
                    className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-blue-50 border border-slate-300 rounded-lg"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Phiếu bài tập SV (.docx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadGoogleFormsQuizScript(selectedMaterial)}
                    className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-blue-50 border border-slate-300 rounded-lg"
                  >
                    <Code2 className="w-3.5 h-3.5 text-amber-700" />
                    <span>Google Forms Quiz (.js)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportQualityAuditReportDocx(selectedMaterial)}
                    className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-blue-50 border border-slate-300 rounded-lg"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#1E3A8A]" />
                    <span>Biên bản kiểm định (.docx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadContentJsonV3(selectedMaterial)}
                    className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-blue-50 border border-slate-300 rounded-lg"
                  >
                    <FileJson className="w-3.5 h-3.5 text-sky-700" />
                    <span>Content JSON v3.0</span>
                  </button>
                </div>

                {onGenerateCustomDossier && (
                  <div className="pt-2 border-t border-blue-200/80 space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-700">
                      Hoặc thiết kế thêm Hồ sơ tùy chọn bằng AI (xuất thẳng .docx chuẩn VUTECH):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        "Phiếu chấm bài thực hành thang điểm 10 kèm tiêu chí CLO",
                        "Đề kiểm tra nhanh 15 phút (10 câu trắc nghiệm + đáp án)",
                        "Hướng dẫn tự học & chuẩn bị bài ở nhà cho sinh viên",
                      ].map((preset, pi) => (
                        <button
                          key={pi}
                          type="button"
                          onClick={() => setCustomDossierPrompt(preset)}
                          className="px-2 py-0.5 text-[11px] text-[#1E3A8A] bg-white hover:bg-blue-100 border border-blue-200 rounded-md"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={customDossierPrompt}
                        onChange={(e) => setCustomDossierPrompt(e.target.value)}
                        placeholder="Nhập tên/yêu cầu hồ sơ muốn tạo thêm (VD: Rubric chấm thuyết trình nhóm, Kịch bản trò chơi khởi động...)"
                        className="flex-1 h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                      />
                      <button
                        type="button"
                        disabled={isGeneratingDossier || !customDossierPrompt.trim()}
                        onClick={() => {
                          const q = customDossierPrompt.trim();
                          if (!q) return;
                          void onGenerateCustomDossier(q).then(() =>
                            setCustomDossierPrompt("")
                          );
                        }}
                        className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-45 rounded-lg shrink-0"
                      >
                        {isGeneratingDossier ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isGeneratingDossier ? "Đang biên soạn..." : "AI Tạo & Tải .docx"}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Chi tiết 12 Quy tắc Cổng 3 & Nhật ký Vòng lặp tự sửa */}
            {showGate3Detail && liveGate3Report && (
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#1E3A8A]">
                    Bảng Kiểm định Cổng 3 — 12 Quy tắc Cứng ({liveGate3Report.passedCount}/{liveGate3Report.totalRules} đạt)
                  </div>
                  {selectedMaterial.qualityAuditRuns &&
                    selectedMaterial.qualityAuditRuns.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedMaterial.qualityAuditRuns.map((run) => (
                          <span
                            key={run.runIndex}
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded border tabular-nums ${
                              run.passed
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-amber-50 text-amber-900 border-amber-200"
                            }`}
                          >
                            Vòng {run.runIndex}: {run.gate3PassedCount}/{run.gate3TotalRules} luật · {run.rubricScore}/{run.rubricMax}đ
                          </span>
                        ))}
                      </div>
                    )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {liveGate3Report.rules.map((r) => (
                    <div
                      key={r.id}
                      className={`p-2.5 rounded-lg border text-xs ${
                        r.passed
                          ? "bg-emerald-50/50 border-emerald-200 text-slate-800"
                          : "bg-amber-50/70 border-amber-300 text-amber-950"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>
                          {r.order}. {r.title}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                            r.passed
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-200 text-amber-950"
                          }`}
                        >
                          {r.passed ? "ĐẠT" : "CHƯA ĐẠT"}
                        </span>
                      </div>
                      <p className="text-[11px] opacity-90 mt-1">{r.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!selectedMaterial.rubric.passed && (
              <p className="text-xs text-amber-900 bg-amber-100/70 border border-amber-200 px-3 py-2 rounded-lg">
                Học liệu hiện đạt {selectedMaterial.rubric.totalScore}/28 điểm (dưới ngưỡng 21/28). Thầy/Cô vui lòng nhập yêu cầu khắc phục các tiêu chí còn yếu bên dưới để nâng cấp phiên bản mới.
              </p>
            )}

            <div className="flex flex-col sm:flex-row sm:items-stretch gap-2.5">
              <div className="flex-1 min-w-0">
                <ExpandableTextarea
                  rows={2}
                  value={refinementPrompt}
                  onChange={onRefinementPromptChange}
                  disabled={isRefining}
                  modalTitle={`Yêu cầu tinh chỉnh & bổ sung: ${selectedMaterial.lessonTitle}`}
                  modalSubtitle="Mô tả chi tiết nội dung cần sửa, ví dụ muốn bổ sung hoặc tiêu chí Rubric cần cải thiện"
                  placeholder="Nhập yêu cầu chỉnh sửa, bổ sung ví dụ, hoặc khắc phục tiêu chí chưa đạt cho học liệu đang chọn..."
                />
              </div>
              <button
                type="button"
                onClick={onRefineAndRegrade}
                disabled={isRefining || !refinementPrompt.trim()}
                className="h-10 sm:h-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {isRefining ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>
                  {isRefining ? "Đang cập nhật..." : "Cập nhật & Thẩm định lại"}
                </span>
              </button>
            </div>

            {showRubricDetail && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="text-xs font-bold text-[#1E3A8A]">
                  Chi tiết Thẩm định 7 Tiêu chí Rubric VUTECH (Thang 28 điểm)
                </div>
                <p className="text-xs text-slate-600">
                  {selectedMaterial.rubric.overallVerdict}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {selectedMaterial.rubric.criteria.map((c, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                        <span>{c.name}</span>
                        <span className="tabular-nums text-[#1E3A8A]">
                          {c.score}/{c.maxScore}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1">{c.comment}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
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
                    onClick={() => onQuickOpenRefineModal(selectedMaterial, previewArtifactFormat)}
                    className="h-8 inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
                  >
                    <PencilLine className="w-3.5 h-3.5" />
                    <span>Sửa AI</span>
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
                    <p className="text-xs text-slate-600 max-w-md mx-auto">
                      Trợ lý VUTECH sẽ thiết kế bộ Slide 16:9 chuẩn UI/UX với đa dạng bố cục đồ họa (Sơ đồ quy trình mũi tên, Thẻ chỉ số, So sánh 2 vế, Khung Code/Công thức tối, Quiz 2×2) kèm 3 giao diện màu sắc chuyên nghiệp.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      {onBuildInstantSlides && (
                        <button
                          type="button"
                          onClick={onBuildInstantSlides}
                          disabled={isGeneratingSlides}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 disabled:opacity-50 rounded-lg"
                        >
                          <Sparkles className="w-4 h-4 text-emerald-700" />
                          <span>Tạo Slide đồ họa tức thì (0 tốn API)</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onGenerateSlides}
                        disabled={isGeneratingSlides}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg"
                      >
                        {isGeneratingSlides ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-blue-200" />
                        )}
                        <span>
                          {isGeneratingSlides
                            ? "Đang thiết kế bộ Slide đồ họa..."
                            : "AI Thiết kế Slide nâng cao (1 lượt API)"}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <SlideDeckPreview
                    material={selectedMaterial}
                    slides={selectedMaterial.slides}
                    themeKey={selectedMaterial.slideTheme || "vutech_navy"}
                    isGeneratingSlides={isGeneratingSlides}
                    onChangeTheme={(theme) => onChangeSlideTheme?.(theme)}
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
