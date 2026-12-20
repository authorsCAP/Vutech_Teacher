import React, { useState } from "react";
import {
  AlertTriangle,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  Film,
  FlaskConical,
  Grid3X3,
  Loader2,
  LogIn,
  MessageSquare,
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
  CenterWorkspaceTab,
  CourseItem,
  CourseScheduleSession,
  DigitalMaterial,
  JpgPageAsset,
  MaterialActionMode,
  MaterialActionResult,
  OutputFormatKey,
  PacingSegment,
  PendingPipelineGate,
  PloCloMappingRow,
  PloMatrixData,
  PreviewFormatTab,
  SelectedOutputsConfig,
  VutechTemplateData,
} from "../types/vutech";
import {
  speakVietnameseText,
  stopVietnameseSpeech,
} from "../utils/mediaExporters";
import {
  UnifiedArchitectureOverview,
  UnifiedMatrixView,
  UnifiedScheduleView,
  UnifiedTemplatesView,
} from "./UnifiedWorkflowViews";
import { VutechLogo } from "./VutechLogo";

interface CenterWorkbenchProps {
  isGeminiConnected: boolean;
  centerTab: CenterWorkspaceTab;
  ploData: PloMatrixData | null;
  templateData: VutechTemplateData | null;
  selectedCourse: CourseItem | null;
  allMaterials: DigitalMaterial[];
  hasSourceText: boolean;
  agentSteps: AgentStepState[];
  isPipelineRunning: boolean;
  selectedOutputs: SelectedOutputsConfig;
  pendingGate: PendingPipelineGate | null;
  selectedMaterial: DigitalMaterial | null;
  activePreviewTab: PreviewFormatTab;
  refinementPrompt: string;
  isRefining: boolean;
  isGeneratingSlides: boolean;
  isGeneratingVideo: boolean;
  isGeneratingPdfJpg: boolean;
  isGeneratingAudio: boolean;
  isRenderingMp4: boolean;
  materialActionResult: MaterialActionResult | null;
  isRunningMaterialAction: boolean;
  onChangeCenterTab: (tab: CenterWorkspaceTab) => void;
  onFocusLeftTier: (tier: 1 | 2 | 3) => void;
  onSaveTemplateData: (next: VutechTemplateData) => void;
  onUpdateCourse: (updated: CourseItem) => void;
  onUpdatePloScale: (scale: "IRM" | "0-3") => void;
  onStartLessonForSession: (session: CourseScheduleSession) => void;
  onDownloadAssessmentXlsx: (
    mat: DigitalMaterial,
    audience?: "teacher" | "student"
  ) => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
  onToggleOutputFormat: (key: OutputFormatKey) => void;
  onOpenAuthModal: () => void;
  onUpdateGateMappings: (mappings: PloCloMappingRow[]) => void;
  onUpdateGatePacing: (pacing: PacingSegment[]) => void;
  onApproveGate: () => void;
  onCancelGate: () => void;
  onPreviewTabChange: (tab: PreviewFormatTab) => void;
  onRefinementPromptChange: (val: string) => void;
  onRefineAndRegrade: () => void;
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
}

const OUTPUT_FORMAT_OPTIONS: Array<{
  key: OutputFormatKey;
  label: string;
  hint: string;
}> = [
  { key: "docx", label: ".docx", hint: "Giáo án Word chuẩn VUTECH" },
  { key: "pptx", label: ".pptx", hint: "Bộ Slide thuyết trình" },
  { key: "pdf", label: ".pdf (JPG)", hint: "Trang ảnh .jpg đóng gói .pdf" },
  { key: "mp3", label: ".mp3", hint: "Audio lời giảng bài học" },
  { key: "mp4", label: ".mp4", hint: "Video vi mô 3C dựng hình" },
];

const ACTION_MODE_LABEL: Record<MaterialActionMode, string> = {
  ask: "HỎI · Phản biện & Tra cứu chuyên sâu",
  read: "ĐỌC · Tóm lược & Kịch bản đọc giảng",
  check: "KIỂM · Soát lỗi & Kiểm định PLO/CLO",
  edit: "SỬA · Cập nhật phiên bản & Xuất lại học liệu",
};

export const CenterWorkbench: React.FC<CenterWorkbenchProps> = ({
  isGeminiConnected,
  centerTab,
  ploData,
  templateData,
  selectedCourse,
  allMaterials,
  hasSourceText,
  agentSteps,
  isPipelineRunning,
  selectedOutputs,
  pendingGate,
  selectedMaterial,
  activePreviewTab,
  refinementPrompt,
  isRefining,
  isGeneratingSlides,
  isGeneratingVideo,
  isGeneratingPdfJpg,
  isGeneratingAudio,
  isRenderingMp4,
  materialActionResult,
  isRunningMaterialAction,
  onChangeCenterTab,
  onFocusLeftTier,
  onSaveTemplateData,
  onUpdateCourse,
  onUpdatePloScale,
  onStartLessonForSession,
  onDownloadAssessmentXlsx,
  onNotify,
  onToggleOutputFormat,
  onOpenAuthModal,
  onUpdateGateMappings,
  onUpdateGatePacing,
  onApproveGate,
  onCancelGate,
  onPreviewTabChange,
  onRefinementPromptChange,
  onRefineAndRegrade,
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
}) => {
  const [showRubricDetail, setShowRubricDetail] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [previewAudience, setPreviewAudience] = useState<"teacher" | "student">(
    "teacher"
  );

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

  return (
    <main className="flex-1 min-w-0 bg-slate-50 flex flex-col overflow-hidden">
      {/* Thanh công cụ tích hợp trong cùng 1 quy trình (Soạn bài / 9 Biểu mẫu & AI / Ma trận / Lịch giảng dạy) */}
      <div className="shrink-0 bg-slate-100/90 border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "workbench", label: "Soạn bài & 6 AI Agents", Icon: Sparkles },
              { key: "templates", label: "9 Biểu mẫu & Quy tắc AI", Icon: FileText },
              {
                key: "matrix",
                label: `Ma trận PLO–CLO${
                  selectedCourse?.ploCloMatrix?.length
                    ? ` (${selectedCourse.ploCloMatrix.length})`
                    : ""
                }`,
                Icon: Grid3X3,
              },
              {
                key: "schedule",
                label: `Lịch giảng dạy${
                  selectedCourse?.schedule?.length
                    ? ` (${selectedCourse.schedule.length})`
                    : ""
                }`,
                Icon: Calendar,
              },
            ] as const
          ).map(({ key, label, Icon }) => {
            const active = centerTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChangeCenterTab(key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                  active
                    ? "bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-xs"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-blue-50 hover:text-[#1E3A8A]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        {selectedCourse && (
          <span className="text-[11px] font-semibold text-slate-600 truncate">
            Đang chọn: <strong className="text-[#1E3A8A]">{selectedCourse.code}</strong> ·{" "}
            {selectedCourse.name}
          </span>
        )}
      </div>

      {/* Thanh hiển thị tiến trình 6 Tác tử AI & Bộ chọn Định dạng đầu ra */}
      {centerTab === "workbench" && (
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#1E3A8A]">
            Tiến trình Điều phối 6 AI Agents Soạn Học liệu
          </span>
          <div className="flex items-center gap-3">
            {isPipelineRunning && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A8A]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Hệ thống VUTECH đang xử lý & xuất định dạng...</span>
              </span>
            )}
            {pendingGate && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Đang chờ Giảng viên duyệt khung (Cổng kiểm soát 1)</span>
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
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
                className={`p-2 rounded-lg border text-xs transition-colors ${boxStyle}`}
              >
                <div className="flex items-center justify-between gap-1 font-semibold">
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

        {/* Bộ chọn Định dạng tệp đầu ra để lưu vào Panel 3 */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide mr-1">
            Định dạng đầu ra Panel 3:
          </span>
          {OUTPUT_FORMAT_OPTIONS.map((opt) => {
            const checked = selectedOutputs[opt.key];
            return (
              <label
                key={opt.key}
                title={opt.hint}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs cursor-pointer select-none transition-colors ${
                  checked
                    ? "bg-blue-50 border-[#1E3A8A] text-[#1E3A8A] font-semibold"
                    : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"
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

      {/* Khu vực nội dung chính cuộn độc lập */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {centerTab === "templates" ? (
          <UnifiedTemplatesView
            templateData={templateData}
            onSaveTemplateData={onSaveTemplateData}
            onBackToWorkbench={() => onChangeCenterTab("workbench")}
            onNotify={onNotify}
          />
        ) : centerTab === "matrix" ? (
          <UnifiedMatrixView
            ploData={ploData}
            course={selectedCourse}
            isGeminiConnected={isGeminiConnected}
            onUpdateCourse={onUpdateCourse}
            onUpdatePloScale={onUpdatePloScale}
            onBackToWorkbench={() => onChangeCenterTab("workbench")}
            onNotify={onNotify}
          />
        ) : centerTab === "schedule" ? (
          <UnifiedScheduleView
            course={selectedCourse}
            templateData={templateData}
            isGeminiConnected={isGeminiConnected}
            onUpdateCourse={onUpdateCourse}
            onStartLessonForSession={onStartLessonForSession}
            onBackToWorkbench={() => onChangeCenterTab("workbench")}
            onNotify={onNotify}
          />
        ) : (
        <>
        {/* KẾT QUẢ TÁC VỤ AI (HỎI · ĐỌC · KIỂM · SỬA) TỪ PANEL 3 */}
        {(isRunningMaterialAction || materialActionResult) && (
          <section className="bg-white border-2 border-[#1E3A8A] rounded-xl shadow-sm overflow-hidden">
            <div className="px-4 py-2.5 bg-[#1E3A8A] text-white flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold">
                <MessageSquare className="w-4 h-4 text-amber-300" />
                <span>
                  {isRunningMaterialAction
                    ? "Trợ lý AI VUTECH đang xử lý học liệu đã chọn..."
                    : materialActionResult
                      ? ACTION_MODE_LABEL[materialActionResult.mode]
                      : ""}
                </span>
                {materialActionResult && (
                  <span className="text-[11px] font-normal text-blue-200">
                    ({materialActionResult.materialIds.length} học liệu)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {materialActionResult && !isRunningMaterialAction && (
                  <button
                    type="button"
                    onClick={() => handleSpeakText(materialActionResult.responseText)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 rounded-md"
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
                  className="p-1 text-blue-200 hover:text-white rounded"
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
          <section className="bg-white border-2 border-[#1E3A8A] rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-[#1E3A8A] text-white flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold">
                  Cổng Kiểm soát 1 (Lecturer-in-the-loop): Duyệt Khung Ánh xạ & Tiến trình
                </h2>
                <p className="text-xs text-blue-100 mt-0.5">
                  Bài học: {pendingGate.lessonTitle} ({pendingGate.course.code} —{" "}
                  {pendingGate.course.name})
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onCancelGate}
                  disabled={isPipelineRunning}
                  className="px-3 py-1.5 text-xs font-medium text-blue-100 hover:text-white border border-blue-400/60 rounded-lg"
                >
                  Hủy phiên
                </button>
                <button
                  type="button"
                  onClick={onApproveGate}
                  disabled={isPipelineRunning}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors"
                >
                  <Check className="w-4 h-4" />
                  <span>Duyệt khung & Xuất các định dạng đã chọn</span>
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

              {/* Grounder Summary */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="text-xs font-bold text-[#1E3A8A]">
                  3. Tri thức nền tảng trích xuất từ giáo trình nguồn (Knowledge Grounder)
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {pendingGate.grounding.sourceHighlights}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-700 mb-1">
                      Khái niệm cốt lõi ({pendingGate.grounding.keyConcepts.length}):
                    </div>
                    <ul className="text-xs text-slate-600 space-y-1 list-disc pl-4">
                      {pendingGate.grounding.keyConcepts.slice(0, 5).map((kc, i) => (
                        <li key={i}>
                          <strong>{kc.term}:</strong> {kc.definition}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-700 mb-1">
                      Ví dụ & Công thức trọng tâm:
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
                  {selectedMaterial.rubric.passed ? "Đạt chuẩn" : "Cần bổ sung"}
                </span>
              </button>
            </div>

            {!selectedMaterial.rubric.passed && (
              <p className="text-xs text-amber-900 bg-amber-100/70 border border-amber-200 px-3 py-2 rounded-lg">
                Học liệu hiện đạt {selectedMaterial.rubric.totalScore}/28 điểm (dưới ngưỡng 21/28). Thầy/Cô vui lòng nhập yêu cầu khắc phục các tiêu chí còn yếu bên dưới để nâng cấp phiên bản mới.
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                value={refinementPrompt}
                onChange={(e) => onRefinementPromptChange(e.target.value)}
                disabled={isRefining}
                placeholder="Nhập yêu cầu chỉnh sửa, bổ sung ví dụ, hoặc khắc phục tiêu chí chưa đạt cho học liệu đang chọn..."
                className="flex-1 p-2.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />
              <button
                type="button"
                onClick={onRefineAndRegrade}
                disabled={isRefining || !refinementPrompt.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0"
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
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => onPreviewTabChange("docx")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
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
                  onClick={() => onPreviewTabChange("practice")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    activePreviewTab === "practice"
                      ? "bg-white text-[#1E3A8A] shadow-xs font-semibold"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>
                    3. Thực hành & Đánh giá (
                    {(selectedMaterial.assessments.labExercises?.length || 0) +
                      selectedMaterial.assessments.mcqQuestions.length +
                      selectedMaterial.assessments.essayQuestions.length}
                    )
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewTabChange("pdf")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    activePreviewTab === "pdf"
                      ? "bg-white text-[#1E3A8A] shadow-xs font-semibold"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <FileImage className="w-3.5 h-3.5" />
                  <span>4. PDF/JPG ({selectedMaterial.pdfJpgPages?.length || 0})</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewTabChange("audio")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    activePreviewTab === "audio"
                      ? "bg-white text-[#1E3A8A] shadow-xs font-semibold"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>5. Audio (.mp3)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewTabChange("video")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    activePreviewTab === "video"
                      ? "bg-white text-[#1E3A8A] shadow-xs font-semibold"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>6. Video 3C (.mp4)</span>
                </button>
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                {selectedMaterial.courseCode} · Phiên bản v{selectedMaterial.version}
              </div>
            </div>

            {/* TAB 1: DOCX PREVIEW */}
            {activePreviewTab === "docx" && (
              <div className="p-6 space-y-6 text-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 text-xs">
                  <span className="text-slate-500">
                    Chế độ xem trước giáo án:
                  </span>
                  <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setPreviewAudience("teacher")}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md ${
                        previewAudience === "teacher"
                          ? "bg-[#1E3A8A] text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Bản Giảng viên (đủ đáp án)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewAudience("student")}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md ${
                        previewAudience === "student"
                          ? "bg-emerald-700 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Bản Sinh viên (ẩn đáp án)
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-slate-200 text-center text-xs">
                  <div>
                    <div className="font-bold text-[#1E3A8A]">
                      TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH
                    </div>
                    <div className="font-semibold text-slate-800 uppercase mt-0.5">
                      {selectedMaterial.faculty}
                    </div>
                    <div className="text-slate-500 italic mt-0.5">VUTECH · vutech.edu.vn</div>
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
                      <div className="flex items-center justify-between gap-2">
                        <h5 className="font-display text-sm font-bold text-[#1E3A8A]">
                          {idx + 1}. {sec.heading}
                        </h5>
                        {sec.durationMinutes && (
                          <span className="text-xs text-slate-500 tabular-nums">
                            {sec.durationMinutes}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                        {sec.content}
                      </p>
                      {sec.examples && (
                        <div className="p-3 bg-white border border-slate-200 rounded-md text-xs text-slate-700 leading-relaxed">
                          <strong className="text-[#1E3A8A]">Ví dụ minh họa: </strong>
                          {sec.examples}
                        </div>
                      )}
                      {sec.keyTakeaways && sec.keyTakeaways.length > 0 && (
                        <ul className="list-disc pl-5 text-xs text-slate-700 space-y-0.5 pt-1">
                          {sec.keyTakeaways.map((tk, ti) => (
                            <li key={ti}>{tk}</li>
                          ))}
                        </ul>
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
                        <div className="font-semibold text-slate-900">
                          Câu trắc nghiệm {i + 1} ({mcq.cloCode}): {mcq.question}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {mcq.options.map((opt, oi) => (
                            <div
                              key={oi}
                              className={`px-2.5 py-1.5 rounded border ${
                                previewAudience === "teacher" && oi === mcq.correctIndex
                                  ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-medium"
                                  : "bg-slate-50 border-slate-200 text-slate-700"
                              }`}
                            >
                              {String.fromCharCode(65 + oi)}. {opt}
                            </div>
                          ))}
                        </div>
                        {previewAudience === "teacher" && (
                          <div className="text-[11px] text-slate-600">
                            <strong>Giải thích:</strong> {mcq.explanation}
                          </div>
                        )}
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
                          Câu tự luận {i + 1} ({eq.cloCode}): {eq.prompt}
                        </div>
                        {previewAudience === "teacher" && (
                          <div className="text-slate-600">
                            <strong>Hướng dẫn chấm:</strong> {eq.gradingGuide}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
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
              </div>
            )}

            {/* TAB 2: SLIDES PREVIEW */}
            {activePreviewTab === "slides" && (
              <div className="p-5">
                {!selectedMaterial.slides || selectedMaterial.slides.length === 0 ? (
                  <div className="py-12 text-center space-y-3">
                    <Presentation className="w-10 h-10 text-[#1E3A8A] mx-auto opacity-80" />
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Chưa chuyển hóa bộ Slide thuyết trình
                    </h3>
                    <p className="text-xs text-slate-600 max-w-md mx-auto">
                      Trợ lý VUTECH sẽ tự động cô đọng bài giảng thành bộ Slide sư phạm (gồm 3–4 ý chính mỗi trang, gợi ý sơ đồ và ghi chú lời giảng).
                    </p>
                    <button
                      type="button"
                      onClick={onGenerateSlides}
                      disabled={isGeneratingSlides}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-50 rounded-lg"
                    >
                      {isGeneratingSlides ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4 text-amber-300" />
                      )}
                      <span>
                        {isGeneratingSlides
                          ? "Đang chuyển hóa Slide..."
                          : "AI Tạo Bộ Slide Thuyết Trình (.pptx)"}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {selectedMaterial.slides.map((slide) => (
                      <article
                        key={slide.slideNumber}
                        className="border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col"
                      >
                        <div className="px-4 py-2.5 bg-[#1E3A8A] text-white flex items-center justify-between gap-2">
                          <h4 className="font-display text-xs font-bold truncate">
                            Slide {slide.slideNumber}: {slide.title}
                          </h4>
                          <span className="text-[11px] text-blue-200 tabular-nums shrink-0">
                            {selectedMaterial.courseCode}
                          </span>
                        </div>
                        <div className="p-4 flex-1 space-y-3 text-xs">
                          <ul className="list-disc pl-4 space-y-1.5 text-slate-800">
                            {slide.bullets.map((b, bi) => (
                              <li key={bi}>{b}</li>
                            ))}
                          </ul>
                          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-950">
                            <strong>Gợi ý sơ đồ/hình ảnh: </strong>
                            {slide.visualSuggestion}
                          </div>
                          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600">
                            <strong className="text-slate-800">Lời giảng (Speaker Notes): </strong>
                            {slide.speakerNotes}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: BÀI TẬP THỰC HÀNH / NGÂN HÀNG CÂU HỎI / MA TRẬN ĐÁNH GIÁ */}
            {activePreviewTab === "practice" && (
              <div className="p-5 space-y-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
                      Bài tập Thực hành / Lab · Ngân hàng Câu hỏi · Ma trận Đánh giá (Rubric)
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Tự động sinh đồng bộ gắn chặt CLO từ Agent 5 theo bộ mẫu đánh giá OBE.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void onDownloadAssessmentXlsx(selectedMaterial, "teacher")
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Xuất .xlsx (GV)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onDownloadAssessmentXlsx(selectedMaterial, "student")
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Đề SV (ẩn ĐA)</span>
                    </button>
                  </div>
                </div>

                {/* Bài tập thực hành / Lab */}
                <div className="space-y-2.5">
                  <h4 className="font-bold text-[#1E3A8A] uppercase tracking-wide">
                    1. Bài tập thực hành / Lab (
                    {selectedMaterial.assessments.labExercises?.length || 0})
                  </h4>
                  {(selectedMaterial.assessments.labExercises?.length || 0) === 0 ? (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-500">
                      Học liệu cũ chưa có phần Bài tập thực hành. Thầy/Cô có thể nhập yêu cầu "Bổ sung 1-2 bài tập thực hành/Lab và ma trận Rubric" vào Khung Tinh chỉnh phía trên để tự động cập nhật.
                    </div>
                  ) : (
                    (selectedMaterial.assessments.labExercises || []).map((lab, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5"
                      >
                        <div className="font-bold text-slate-900">
                          Bài thực hành {idx + 1}: {lab.title}{" "}
                          <span className="text-[#1E3A8A]">({lab.cloCode})</span>
                        </div>
                        <div className="text-slate-700">
                          <strong>Mục tiêu:</strong> {lab.objective}
                        </div>
                        <ol className="list-decimal pl-5 space-y-0.5 text-slate-700">
                          {lab.steps.map((st, si) => (
                            <li key={si}>{st}</li>
                          ))}
                        </ol>
                        <div className="text-slate-700">
                          <strong>Sản phẩm cần nộp:</strong> {lab.expectedOutput}
                        </div>
                        <div className="p-2 bg-white border border-slate-200 rounded text-[11px] text-slate-600">
                          <strong className="text-[#1E3A8A]">Rubric chấm:</strong> {lab.rubric}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Ma trận đánh giá / Rubric */}
                <div className="space-y-2">
                  <h4 className="font-bold text-[#1E3A8A] uppercase tracking-wide">
                    2. Ma trận Đánh giá / Rubric theo CLO (
                    {selectedMaterial.assessments.assessmentMatrix?.length || 0} tiêu chí)
                  </h4>
                  {(selectedMaterial.assessments.assessmentMatrix?.length || 0) > 0 ? (
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead className="bg-blue-50 text-[#1E3A8A]">
                          <tr>
                            <th className="py-2 px-2.5 border-b border-slate-200">Tiêu chí</th>
                            <th className="py-2 px-2.5 border-b border-slate-200">CLO</th>
                            <th className="py-2 px-2.5 border-b border-slate-200">Trọng số</th>
                            <th className="py-2 px-2.5 border-b border-slate-200">Giỏi</th>
                            <th className="py-2 px-2.5 border-b border-slate-200">Khá</th>
                            <th className="py-2 px-2.5 border-b border-slate-200">Đạt</th>
                            <th className="py-2 px-2.5 border-b border-slate-200">Chưa đạt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {(selectedMaterial.assessments.assessmentMatrix || []).map((row, i) => (
                            <tr key={i}>
                              <td className="p-2 font-semibold text-slate-900">{row.criterion}</td>
                              <td className="p-2 font-bold text-[#1E3A8A]">{row.cloCode}</td>
                              <td className="p-2 tabular-nums">{row.weightPct}%</td>
                              <td className="p-2 text-slate-700">{row.excellent}</td>
                              <td className="p-2 text-slate-700">{row.good}</td>
                              <td className="p-2 text-slate-700">{row.pass}</td>
                              <td className="p-2 text-slate-600">{row.fail}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-500">
                      Chưa có bảng Ma trận đánh giá chi tiết cho học liệu này.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: PDF (JPG PAGES) PREVIEW */}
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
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
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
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
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg"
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
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg disabled:opacity-50"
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg"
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
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-50 rounded-lg"
                    >
                      {isGeneratingVideo ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Play className="w-4 h-4 fill-current text-amber-300" />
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
                              <div className="text-[10px] text-slate-500 mt-0.5 max-w-[120px] truncate">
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
          /* WELCOME / OVERVIEW STATE TÍCH HỢP SƠ ĐỒ KIẾN TRÚC OBE 6 TẦNG */
          <div className="space-y-4">
            <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <VutechLogo className="w-12 h-12 shrink-0" />
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#1E3A8A]">
                    Trợ lý Chuyển đổi số Học liệu OBE — VUTECH
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 italic">
                    “Giữ vững truyền thống – Đổi mới sáng tạo – Làm chủ công nghệ – Vươn tới tương lai”
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Mọi đóng góp gửi tới: Lê Văn Vinh · ĐT: 0915.968.366
                  </p>
                </div>
              </div>

              {!isGeminiConnected && (
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Kết nối Gemini API Key</span>
                </button>
              )}
            </section>

            <UnifiedArchitectureOverview
              ploData={ploData}
              templateData={templateData}
              selectedCourse={selectedCourse}
              materials={allMaterials}
              hasSourceText={hasSourceText}
              onFocusLeftTier={onFocusLeftTier}
              onOpenCenterTab={onChangeCenterTab}
            />

            <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-lg flex items-center gap-3 text-xs text-slate-700">
              <ClipboardCheck className="w-4 h-4 text-[#1E3A8A] shrink-0" />
              <span>
                Mọi dữ liệu của Thầy/Cô (Mẫu 3, Mẫu 4, Ma trận, Lịch giảng dạy, Quy tắc AI & Học liệu) được lưu bền vững ngay trên trình duyệt (IndexedDB). Dùng nút{" "}
                <strong>Sao lưu</strong> trên thanh tiêu đề để chuyển máy bất cứ lúc nào.
              </span>
            </div>
          </div>
        ) : null}
        </>
        )}
      </div>
    </main>
  );
};
