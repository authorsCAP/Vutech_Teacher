import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Bot,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Grid3X3,
  Loader2,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Unlock,
} from "lucide-react";
import {
  downloadBlankTemplateFormDocx,
  downloadBlankTemplateFormXlsx,
} from "../obe/exporters";
import { createDefaultReferenceTemplates } from "../obe/storage";
import type { TemplateKind } from "../obe/types";
import {
  suggestCoursePloCloMatrixWithAI,
  suggestCourseScheduleWithAI,
} from "../services/geminiService";
import type {
  CenterWorkspaceTab,
  CourseItem,
  CoursePloCloCell,
  CourseScheduleSession,
  DigitalMaterial,
  PloMatrixData,
  TemplateSectionGuidance,
  VutechTemplateData,
} from "../types/vutech";
import {
  exportClassicCourseMatrixXlsx,
  exportClassicCourseScheduleXlsx,
} from "../utils/exporters";

const FORM_KIND_LABELS: Record<string, string> = {
  program_m3: "Mẫu 3 · CTĐT (PLO)",
  syllabus_m4: "Mẫu 4 · Đề cương (CLO)",
  plo_clo_matrix: "Ma trận PLO – CLO",
  lesson_plan: "Mẫu Giáo án bài giảng",
  slide: "Mẫu Slide bài giảng",
  schedule: "Mẫu Lịch giảng dạy",
  lab: "Mẫu Bài tập thực hành / Lab",
  question_bank: "Mẫu Ngân hàng câu hỏi",
  rubric: "Mẫu Ma trận đánh giá / Rubric",
};

const XLSX_FORM_KINDS = new Set([
  "plo_clo_matrix",
  "schedule",
  "question_bank",
  "rubric",
]);

/* ============================================================================
 * 1. SƠ ĐỒ KIẾN TRÚC QUY TRÌNH OBE 6 TẦNG (NHÚNG TRỰC TIẾP VÀO MÀN HÌNH CHÍNH)
 * ============================================================================ */
export interface UnifiedArchitectureOverviewProps {
  ploData: PloMatrixData | null;
  templateData: VutechTemplateData | null;
  selectedCourse: CourseItem | null;
  materials: DigitalMaterial[];
  hasSourceText: boolean;
  onFocusLeftTier: (tier: 1 | 2 | 3) => void;
  onOpenCenterTab: (tab: CenterWorkspaceTab) => void;
}

export const UnifiedArchitectureOverview: React.FC<
  UnifiedArchitectureOverviewProps
> = ({
  ploData,
  templateData,
  selectedCourse,
  materials,
  hasSourceText,
  onFocusLeftTier,
  onOpenCenterTab,
}) => {
  const defaults = useMemo(() => createDefaultReferenceTemplates("vutech"), []);
  const m3Tpl = defaults.find((t) => t.kind === "program_m3");
  const m4Tpl = defaults.find((t) => t.kind === "syllabus_m4");
  const lpTpl = defaults.find((t) => t.kind === "lesson_plan");

  const courseMaterials = selectedCourse
    ? materials.filter((m) => m.courseId === selectedCourse.id)
    : materials;

  const hasSchedule = (selectedCourse?.schedule?.length || 0) > 0;
  const hasLesson = courseMaterials.length > 0;
  const hasSlides = courseMaterials.some((m) => (m.slides?.length || 0) > 0);
  const hasLab = courseMaterials.some(
    (m) => (m.assessments.labExercises?.length || 0) > 0
  );
  const hasQuestions = courseMaterials.some(
    (m) =>
      m.assessments.mcqQuestions.length + m.assessments.essayQuestions.length > 0
  );
  const hasRubric = courseMaterials.some(
    (m) =>
      (m.assessments.assessmentMatrix?.length || 0) > 0 ||
      m.rubric.criteria.length > 0
  );

  const ploCount = ploData?.ploItems.length || 0;
  const cloCount = selectedCourse?.clos.length || 0;
  const matrixCount = selectedCourse?.ploCloMatrix?.length || 0;
  const rulesCount =
    templateData?.sectionRules?.length || lpTpl?.sectionRules.length || 0;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div>
          <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
            Kiến trúc Quy trình Chuyển đổi số Học liệu OBE (Nhấn từng khối để thực hiện)
          </h3>
          <p className="text-[11px] text-slate-500">
            Chuẩn hóa từ Mẫu 3 & Mẫu 4, kèm bộ 9 biểu mẫu có mô tả chi tiết cho 6 AI Agents tuân thủ.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenCenterTab("templates")}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg"
        >
          <Sparkles className="w-3.5 h-3.5 text-purple-700" />
          <span>Mở Bộ 9 Biểu mẫu & Mô tả AI</span>
        </button>
      </div>

      {/* Tầng 1: Chương trình đào tạo – Mẫu 3 */}
      <div className="rounded-xl border border-slate-300 bg-gradient-to-b from-slate-100 to-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onFocusLeftTier(1)}
          className="text-left flex-1 min-w-[200px] hover:opacity-80"
        >
          <div className="text-sm font-bold text-slate-900">
            1. Chương trình đào tạo – Mẫu 3
          </div>
          <div className="text-[11px] text-slate-600">
            Chuẩn đầu ra chương trình (PLO) ·{" "}
            <strong className={ploCount > 0 ? "text-emerald-700" : "text-amber-700"}>
              {ploCount > 0 ? `Đã lưu ${ploCount} PLO` : "Chưa nạp ở Tầng 1"}
            </strong>
          </div>
        </button>
        <div className="flex items-center gap-1.5 shrink-0">
          {m3Tpl && (
            <button
              type="button"
              onClick={() => void downloadBlankTemplateFormDocx(m3Tpl)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg"
            >
              <Download className="w-3 h-3" />
              <span>Tải Mẫu 3</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onFocusLeftTier(1)}
            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
          >
            Nạp ở Tầng 1
          </button>
        </div>
      </div>

      <div className="flex justify-center text-slate-400">
        <ArrowDown className="w-4 h-4" />
      </div>

      {/* Tầng 2: Đề cương học phần – Mẫu 4 */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onFocusLeftTier(2)}
          className="text-left flex-1 min-w-[200px] hover:opacity-80"
        >
          <div className="text-sm font-bold text-[#1E3A8A]">
            2. Đề cương học phần – Mẫu 4
          </div>
          <div className="text-[11px] text-slate-600">
            Chuẩn đầu ra học phần (CLO) & phân bổ tiết ·{" "}
            <strong className={selectedCourse ? "text-emerald-700" : "text-amber-700"}>
              {selectedCourse
                ? `${selectedCourse.code} (${cloCount} CLO · ${selectedCourse.chapters.length} chương)`
                : "Chưa chọn học phần ở Tầng 2"}
            </strong>
          </div>
        </button>
        <div className="flex items-center gap-1.5 shrink-0">
          {m4Tpl && (
            <button
              type="button"
              onClick={() => void downloadBlankTemplateFormDocx(m4Tpl)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#1E3A8A] bg-white hover:bg-blue-100 border border-blue-200 rounded-lg"
            >
              <Download className="w-3 h-3" />
              <span>Tải Mẫu 4</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onFocusLeftTier(2)}
            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
          >
            Nạp ở Tầng 2
          </button>
        </div>
      </div>

      <div className="flex justify-center text-slate-400">
        <ArrowDown className="w-4 h-4" />
      </div>

      {/* Tầng 3: Ma trận liên kết PLO – CLO */}
      <div className="rounded-xl border border-slate-800 bg-slate-900 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenCenterTab("matrix")}
          className="text-left flex-1 min-w-[200px] hover:opacity-90"
        >
          <div className="text-sm font-bold flex items-center gap-1.5">
            <Grid3X3 className="w-4 h-4 text-amber-300" />
            <span>3. Ma trận liên kết PLO – CLO</span>
          </div>
          <div className="text-[11px] text-slate-300 mt-0.5">
            {matrixCount > 0
              ? `Đã ánh xạ ${matrixCount} ô (${ploData?.mappingScale || "IRM"}) — tự động đưa vào Agent 2`
              : "Lập ma trận đóng góp I/R/M giữa CLO và PLO (có AI gợi ý)"}
          </div>
        </button>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void downloadBlankTemplateFormXlsx("plo_clo_matrix")}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-900 bg-slate-200 hover:bg-white rounded-lg"
          >
            <Download className="w-3 h-3" />
            <span>Form .xlsx</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenCenterTab("matrix")}
            className="px-2.5 py-1 text-[11px] font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg"
          >
            Mở Ma trận
          </button>
        </div>
      </div>

      <div className="flex justify-center text-slate-400">
        <ArrowDown className="w-4 h-4" />
      </div>

      {/* Tầng 4: 3 khối song song */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => onOpenCenterTab("templates")}
          className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:border-[#1E3A8A] hover:bg-blue-50/40 text-center space-y-1 transition-colors"
        >
          <FileText className="w-5 h-5 text-[#1E3A8A] mx-auto" />
          <div className="text-xs font-bold text-slate-900">Mẫu bài giảng & Quy tắc AI</div>
          <div className="text-[11px] text-slate-600">
            9 biểu mẫu chuẩn ·{" "}
            <strong className="text-purple-700">{rulesCount} mục mô tả AI</strong>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onFocusLeftTier(3)}
          className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:border-[#1E3A8A] hover:bg-blue-50/40 text-center space-y-1 transition-colors"
        >
          <BookOpen className="w-5 h-5 text-[#1E3A8A] mx-auto" />
          <div className="text-xs font-bold text-slate-900">Giáo trình, tài liệu</div>
          <div className="text-[11px] text-slate-600">
            {hasSourceText ? (
              <strong className="text-emerald-700">Đã nạp tài liệu nguồn</strong>
            ) : (
              "Tải .pdf / .docx / .txt ở Tầng 3"
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenCenterTab("schedule")}
          className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:border-[#1E3A8A] hover:bg-blue-50/40 text-center space-y-1 transition-colors"
        >
          <Calendar className="w-5 h-5 text-[#1E3A8A] mx-auto" />
          <div className="text-xs font-bold text-slate-900">Lịch giảng dạy</div>
          <div className="text-[11px] text-slate-600">
            {hasSchedule ? (
              <strong className="text-emerald-700">
                {selectedCourse?.schedule?.length} buổi đã lập
              </strong>
            ) : (
              "Lập lịch theo tuần / tiết Mẫu 4"
            )}
          </div>
        </button>
      </div>

      <div className="flex justify-center text-slate-400">
        <ArrowDown className="w-4 h-4" />
      </div>

      {/* Tầng 5: AI xây dựng bài giảng */}
      <div className="rounded-xl border border-purple-200 bg-purple-50/80 px-4 py-3 text-center space-y-1">
        <Bot className="w-5 h-5 text-purple-700 mx-auto" />
        <div className="text-sm font-bold text-purple-950">
          AI xây dựng bài giảng (6 AI Agents + Cổng kiểm soát 1)
        </div>
        <div className="text-[11px] text-purple-900/80">
          Phân tích 3 tầng – Ánh xạ PLO/CLO – Trích xuất giáo trình – Sinh nội dung theo Mẫu & Quy tắc AI – Đánh giá Rubric 28đ
        </div>
      </div>

      <div className="flex justify-center text-slate-400">
        <ArrowDown className="w-4 h-4" />
      </div>

      {/* Tầng 6: Bộ hồ sơ giảng dạy hoàn chỉnh */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 space-y-2">
        <div className="text-center text-xs font-bold text-emerald-950">
          Bộ hồ sơ giảng dạy hoàn chỉnh (Xuất bản tại Panel 3)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
          {[
            { label: "Lịch trình giảng dạy", done: hasSchedule },
            { label: "Giáo án từng buổi (GV & SV)", done: hasLesson },
            { label: "Slide bài giảng (.pptx)", done: hasSlides },
            { label: "Bài tập thực hành / Lab", done: hasLab },
            { label: "Ngân hàng câu hỏi", done: hasQuestions },
            { label: "Ma trận đánh giá / Rubric", done: hasRubric },
          ].map((item) => (
            <div
              key={item.label}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
                item.done
                  ? "bg-white border-emerald-300 text-emerald-900 font-semibold"
                  : "bg-white/60 border-emerald-200/70 text-slate-600"
              }`}
            >
              <CheckCircle2
                className={`w-3.5 h-3.5 shrink-0 ${
                  item.done ? "text-emerald-600" : "text-slate-300"
                }`}
              />
              <span className="truncate">{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. BỘ 9 BIỂU MẪU CHUẨN & MÔ TẢ CHI TIẾT ĐỂ AI HIỂU VÀ LÀM THEO
 * ============================================================================ */
export interface UnifiedTemplatesViewProps {
  templateData: VutechTemplateData | null;
  onSaveTemplateData: (next: VutechTemplateData) => void;
  onBackToWorkbench: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const UnifiedTemplatesView: React.FC<UnifiedTemplatesViewProps> = ({
  templateData,
  onSaveTemplateData,
  onBackToWorkbench,
  onNotify,
}) => {
  const defaultTemplates = useMemo(
    () => createDefaultReferenceTemplates("vutech"),
    []
  );
  const [selectedKind, setSelectedKind] = useState<TemplateKind>("lesson_plan");

  const activeDefault =
    defaultTemplates.find((t) => t.kind === selectedKind) || defaultTemplates[0];

  const getInitialForKind = (kind: TemplateKind) => {
    const def =
      defaultTemplates.find((t) => t.kind === kind) || defaultTemplates[0];
    const custom = templateData?.customTemplates?.[kind];
    if (custom) {
      return {
        content: custom.content,
        aiInstructions: custom.aiInstructions,
        sectionRules: custom.sectionRules,
      };
    }
    if (kind === "lesson_plan" && templateData) {
      return {
        content: templateData.content || def.content,
        aiInstructions: templateData.aiInstructions ?? def.aiInstructions,
        sectionRules:
          templateData.sectionRules && templateData.sectionRules.length > 0
            ? templateData.sectionRules
            : def.sectionRules,
      };
    }
    return {
      content: def.content,
      aiInstructions: def.aiInstructions,
      sectionRules: def.sectionRules,
    };
  };

  const [content, setContent] = useState(() => getInitialForKind("lesson_plan").content);
  const [aiInstructions, setAiInstructions] = useState(
    () => getInitialForKind("lesson_plan").aiInstructions
  );
  const [sectionRules, setSectionRules] = useState<TemplateSectionGuidance[]>(
    () => getInitialForKind("lesson_plan").sectionRules
  );

  useEffect(() => {
    const init = getInitialForKind(selectedKind);
    setContent(init.content);
    setAiInstructions(init.aiInstructions);
    setSectionRules(init.sectionRules);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKind]);

  const handleSave = () => {
    const cleanRules = sectionRules.filter(
      (r) => r.title.trim() || r.requirement.trim()
    );
    const now = Date.now();
    const prevCustoms = templateData?.customTemplates || {};
    const nextCustoms = {
      ...prevCustoms,
      [selectedKind]: {
        content: content.trim(),
        aiInstructions: aiInstructions.trim(),
        sectionRules: cleanRules,
        updatedAt: now,
      },
    };

    const nextTemplateData: VutechTemplateData = {
      content:
        selectedKind === "lesson_plan"
          ? content.trim()
          : templateData?.content ||
            defaultTemplates.find((t) => t.kind === "lesson_plan")?.content ||
            content.trim(),
      source: templateData?.source || "upload",
      fileName: templateData?.fileName,
      aiInstructions:
        selectedKind === "lesson_plan"
          ? aiInstructions.trim()
          : templateData?.aiInstructions ||
            defaultTemplates.find((t) => t.kind === "lesson_plan")
              ?.aiInstructions ||
            "",
      sectionRules:
        selectedKind === "lesson_plan"
          ? cleanRules
          : templateData?.sectionRules ||
            defaultTemplates.find((t) => t.kind === "lesson_plan")
              ?.sectionRules ||
            [],
      customTemplates: nextCustoms,
      updatedAt: now,
    };

    onSaveTemplateData(nextTemplateData);
    onNotify(
      `Đã lưu "${FORM_KIND_LABELS[selectedKind] || selectedKind}" kèm mô tả chi tiết cho AI (${cleanRules.length} đặc tả mục).`
    );
  };

  const handleResetDefault = () => {
    setContent(activeDefault.content);
    setAiInstructions(activeDefault.aiInstructions);
    setSectionRules(activeDefault.sectionRules);
    onNotify("Đã khôi phục nội dung mặc định cho biểu mẫu đang chọn (bấm Lưu để áp dụng).");
  };

  const handleDownloadDocx = async () => {
    const fileName = await downloadBlankTemplateFormDocx({
      ...activeDefault,
      content,
      aiInstructions,
      sectionRules,
    });
    onNotify(`Đã tải form trắng Word kèm bảng quy tắc AI: ${fileName}`);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h3 className="font-display text-sm font-bold text-[#1E3A8A] flex items-center gap-1.5">
            <FileText className="w-4 h-4" />
            <span>Bộ 9 Biểu mẫu Chuẩn OBE & Mô tả chi tiết để AI làm theo</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Chọn từng biểu mẫu để tải form trắng (.docx / .xlsx) hoặc viết quy tắc cụ thể — 6 AI Agents sẽ tự động đọc và tuân thủ khi soạn bài.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToWorkbench}
          className="px-3 py-1.5 font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
        >
          ← Quay lại Soạn bài
        </button>
      </div>

      {/* Chọn 1 trong 9 biểu mẫu */}
      <div className="flex flex-wrap gap-1.5">
        {defaultTemplates.map((tpl) => {
          const active = tpl.kind === selectedKind;
          const customized = Boolean(templateData?.customTemplates?.[tpl.kind]);
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => setSelectedKind(tpl.kind)}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                active
                  ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50"
              }`}
            >
              <span>{FORM_KIND_LABELS[tpl.kind] || tpl.name}</span>
              {customized && (
                <span
                  className={`ml-1 text-[10px] ${active ? "text-amber-300" : "text-emerald-700"}`}
                >
                  •
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Thanh hành động tải form & lưu */}
      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-bold text-slate-900">{activeDefault.name}</div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            {activeDefault.description}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleDownloadDocx()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#1E3A8A] bg-white hover:bg-blue-50 border border-blue-200 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tải form .docx</span>
          </button>
          {XLSX_FORM_KINDS.has(selectedKind) && (
            <button
              type="button"
              onClick={() =>
                void downloadBlankTemplateFormXlsx(
                  selectedKind as
                    | "plo_clo_matrix"
                    | "schedule"
                    | "question_bank"
                    | "rubric"
                ).then((f) => onNotify(`Đã tải form Excel chuẩn: ${f}`))
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Tải form .xlsx</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-600 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg"
            title="Khôi phục mẫu gốc"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Mặc định</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1 px-3 py-1.5 font-bold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Lưu quy tắc cho AI</span>
          </button>
        </div>
      </div>

      {/* KHUNG MÔ TẢ CHI TIẾT & QUY TẮC CHO AI */}
      <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xl space-y-3">
        <div>
          <label className="block font-bold text-purple-950 mb-1 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-purple-700" />
            <span>
              Mô tả chi tiết & Quy tắc bắt buộc để AI hiểu và làm theo đúng form này
            </span>
          </label>
          <textarea
            rows={4}
            value={aiInstructions}
            onChange={(e) => setAiInstructions(e.target.value)}
            placeholder="VD: Văn phong học thuật kỹ thuật, mỗi mục phải gắn mã CLO cụ thể, tổng thời lượng khớp lịch giảng dạy, không bịa tài liệu ngoài giáo trình..."
            className="w-full p-2.5 bg-white border border-purple-200 rounded-lg text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>

        {/* Đặc tả từng mục trong form */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-purple-950">
              Đặc tả chi tiết từng phần trong form ({sectionRules.length} mục)
            </span>
            <button
              type="button"
              onClick={() =>
                setSectionRules((prev) => [
                  ...prev,
                  {
                    id: `rule_${Date.now()}`,
                    title: "",
                    requirement: "",
                    example: "",
                  },
                ])
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-purple-900 bg-white hover:bg-purple-100 border border-purple-300 rounded-lg"
            >
              <Plus className="w-3 h-3" />
              <span>Thêm mô tả mục</span>
            </button>
          </div>

          <div className="space-y-2">
            {sectionRules.map((rule, idx) => (
              <div
                key={rule.id}
                className="p-2.5 bg-white border border-purple-200/80 rounded-lg grid grid-cols-1 md:grid-cols-12 gap-2 items-start"
              >
                <input
                  type="text"
                  value={rule.title}
                  onChange={(e) =>
                    setSectionRules((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, title: e.target.value } : r
                      )
                    )
                  }
                  placeholder="Tên phần/mục (VD: I. Mục tiêu)"
                  className="md:col-span-3 px-2 py-1.5 border border-slate-300 rounded font-semibold text-slate-900"
                />
                <input
                  type="text"
                  value={rule.requirement}
                  onChange={(e) =>
                    setSectionRules((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, requirement: e.target.value } : r
                      )
                    )
                  }
                  placeholder="Yêu cầu chi tiết để AI hiểu và viết đúng chuẩn..."
                  className="md:col-span-5 px-2 py-1.5 border border-slate-300 rounded text-slate-800"
                />
                <input
                  type="text"
                  value={rule.example || ""}
                  onChange={(e) =>
                    setSectionRules((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, example: e.target.value } : r
                      )
                    )
                  }
                  placeholder="Ví dụ minh họa (tùy chọn)"
                  className="md:col-span-3 px-2 py-1.5 border border-slate-300 rounded text-slate-600"
                />
                <div className="md:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setSectionRules((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                    title="Xóa mục mô tả"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Khung văn bản mẫu */}
      <div>
        <label className="block font-bold text-slate-800 mb-1">
          Khung cấu trúc biểu mẫu (kèm placeholder để AI bám sát)
        </label>
        <textarea
          rows={9}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-full p-2.5 font-mono text-[11px] bg-white border border-slate-300 rounded-lg text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
        />
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. MA TRẬN LIÊN KẾT PLO – CLO (TÍCH HỢP NGAY CHO HỌC PHẦN TẦNG 2)
 * ============================================================================ */
export interface UnifiedMatrixViewProps {
  ploData: PloMatrixData | null;
  course: CourseItem | null;
  isGeminiConnected: boolean;
  onUpdateCourse: (updated: CourseItem) => void;
  onUpdatePloScale: (scale: "IRM" | "0-3") => void;
  onBackToWorkbench: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const UnifiedMatrixView: React.FC<UnifiedMatrixViewProps> = ({
  ploData,
  course,
  isGeminiConnected,
  onUpdateCourse,
  onUpdatePloScale,
  onBackToWorkbench,
  onNotify,
}) => {
  const [isSuggesting, setIsSuggesting] = useState(false);

  if (!ploData || ploData.ploItems.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-2 text-xs">
        <p className="font-bold text-slate-800">
          Chưa có danh sách PLO từ Mẫu 3 (Tầng 1)
        </p>
        <p className="text-slate-500">
          Thầy/Cô nạp Chương trình đào tạo – Mẫu 3 ở Tầng 1 (cột trái) trước khi lập Ma trận PLO–CLO.
        </p>
        <button
          type="button"
          onClick={onBackToWorkbench}
          className="px-3 py-1.5 font-semibold text-white bg-[#1E3A8A] rounded-lg"
        >
          ← Quay lại
        </button>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-2 text-xs">
        <p className="font-bold text-slate-800">
          Chưa chọn Học phần ở Tầng 2 (Mẫu 4)
        </p>
        <p className="text-slate-500">
          Thầy/Cô thêm hoặc chọn 1 học phần ở Tầng 2 (cột trái) để lập Ma trận liên kết PLO–CLO.
        </p>
        <button
          type="button"
          onClick={onBackToWorkbench}
          className="px-3 py-1.5 font-semibold text-white bg-[#1E3A8A] rounded-lg"
        >
          ← Quay lại
        </button>
      </div>
    );
  }

  const scale = ploData.mappingScale || "IRM";
  const cycleLevels = scale === "IRM" ? ["", "I", "R", "M"] : ["", "1", "2", "3"];
  const cells = course.ploCloMatrix || [];

  const getCell = (cloCode: string, ploCode: string) =>
    cells.find((c) => c.cloCode === cloCode && c.ploCode === ploCode);

  const handleCycleCell = (cloCode: string, ploCode: string) => {
    const existing = getCell(cloCode, ploCode);
    const currentIdx = cycleLevels.indexOf(existing?.level || "");
    const nextLevel = cycleLevels[(currentIdx + 1) % cycleLevels.length];

    let nextCells: CoursePloCloCell[];
    if (!nextLevel) {
      nextCells = cells.filter(
        (c) => !(c.cloCode === cloCode && c.ploCode === ploCode)
      );
    } else if (existing) {
      nextCells = cells.map((c) =>
        c.cloCode === cloCode && c.ploCode === ploCode
          ? { ...c, level: nextLevel, origin: "manual", approved: true }
          : c
      );
    } else {
      nextCells = [
        ...cells,
        {
          cloCode,
          ploCode,
          level: nextLevel,
          origin: "manual",
          approved: true,
        },
      ];
    }
    onUpdateCourse({ ...course, ploCloMatrix: nextCells });
  };

  const handleToggleApproveAll = () => {
    const nextCells = cells.map((c) => ({ ...c, approved: true }));
    onUpdateCourse({ ...course, ploCloMatrix: nextCells });
    onNotify(`Đã xác nhận khóa ${nextCells.length} ô Ma trận PLO–CLO (AI sẽ không ghi đè).`);
  };

  const handleAiSuggest = async () => {
    if (!isGeminiConnected) {
      onNotify("Thầy/Cô kết nối Gemini API Key để dùng AI gợi ý, hoặc bấm trực tiếp vào từng ô trên bảng để chọn mức I/R/M.", true);
      return;
    }
    setIsSuggesting(true);
    try {
      const suggestions = await suggestCoursePloCloMatrixWithAI({
        ploItems: ploData.ploItems,
        course,
        mappingScale: scale,
      });
      const merged = [...cells];
      let added = 0;
      for (const s of suggestions) {
        const idx = merged.findIndex(
          (c) => c.cloCode === s.cloCode && c.ploCode === s.ploCode
        );
        if (idx >= 0) {
          // Bảo vệ tuyệt đối các ô đã duyệt khỏi AI ghi đè
          if (merged[idx].approved) continue;
          merged[idx] = s;
          added++;
        } else {
          merged.push(s);
          added++;
        }
      }
      onUpdateCourse({ ...course, ploCloMatrix: merged });
      onNotify(`AI đã đề xuất ${added} ô ánh xạ mới (giữ nguyên toàn bộ các ô đã duyệt).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsSuggesting(false);
    }
  };

  const mappedCloCount = course.clos.filter((clo) =>
    cells.some((c) => c.cloCode === clo.code)
  ).length;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h3 className="font-display text-sm font-bold text-[#1E3A8A] flex items-center gap-1.5">
            <Grid3X3 className="w-4 h-4" />
            <span>
              Ma trận liên kết PLO – CLO · {course.code} ({course.name})
            </span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Bấm từng ô để chuyển mức ({scale === "IRM" ? "I → R → M" : "1 → 2 → 3"}). Agent 2 (OBE Mapper) sẽ tự động dùng ma trận này khi soạn bài.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={scale}
            onChange={(e) => onUpdatePloScale(e.target.value as "IRM" | "0-3")}
            className="px-2 py-1.5 border border-slate-300 rounded-lg font-semibold bg-white"
          >
            <option value="IRM">Thang I / R / M</option>
            <option value="0-3">Thang 1 / 2 / 3</option>
          </select>
          <button
            type="button"
            disabled={isSuggesting}
            onClick={() => void handleAiSuggest()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
          >
            {isSuggesting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span>AI gợi ý</span>
          </button>
          <button
            type="button"
            onClick={handleToggleApproveAll}
            disabled={cells.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 disabled:opacity-45 rounded-lg"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Duyệt khóa ô</span>
          </button>
          <button
            type="button"
            onClick={() => void exportClassicCourseMatrixXlsx(course, ploData)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất .xlsx</span>
          </button>
          <button
            type="button"
            onClick={onBackToWorkbench}
            className="px-2.5 py-1.5 font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            ← Quay lại
          </button>
        </div>
      </div>

      {/* Thống kê độ phủ CLO */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px]">
        <span>
          Độ phủ ánh xạ CLO:{" "}
          <strong className={mappedCloCount === course.clos.length ? "text-emerald-700" : "text-amber-700"}>
            {mappedCloCount}/{course.clos.length} CLO
          </strong>{" "}
          ({cells.length} ô liên kết · {cells.filter((c) => c.approved).length} ô đã khóa duyệt)
        </span>
        <span className="text-slate-500">
          Chú thích: Ô xanh = đã duyệt (khóa) · Ô vàng = AI gợi ý chưa duyệt
        </span>
      </div>

      {/* Bảng lưới Ma trận */}
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-left border-collapse">
          <thead className="bg-[#1E3A8A] text-white">
            <tr>
              <th className="py-2 px-3 min-w-[210px]">CLO học phần (Mẫu 4)</th>
              {ploData.ploItems.map((plo) => (
                <th
                  key={plo.code}
                  title={plo.description}
                  className="py-2 px-2.5 text-center min-w-[68px]"
                >
                  <div>{plo.code}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {course.clos.length === 0 ? (
              <tr>
                <td
                  colSpan={ploData.ploItems.length + 1}
                  className="py-6 text-center text-slate-500"
                >
                  Học phần chưa có CLO nào. Hãy kiểm tra lại Đề cương Mẫu 4 ở Tầng 2.
                </td>
              </tr>
            ) : (
              course.clos.map((clo) => (
                <tr key={clo.code} className="hover:bg-slate-50">
                  <td className="py-2 px-3 align-top">
                    <div className="font-bold text-[#1E3A8A]">
                      {clo.code}{" "}
                      <span className="font-normal text-[10px] text-slate-500">
                        ({clo.bloomLevel || "Bloom"})
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-700 mt-0.5 leading-snug">
                      {clo.description}
                    </div>
                  </td>
                  {ploData.ploItems.map((plo) => {
                    const cell = getCell(clo.code, plo.code);
                    return (
                      <td key={plo.code} className="p-1.5 text-center align-middle">
                        <button
                          type="button"
                          onClick={() => handleCycleCell(clo.code, plo.code)}
                          title={
                            cell
                              ? `${clo.code} → ${plo.code}: mức ${cell.level} (${cell.approved ? "Đã duyệt" : "AI gợi ý"})`
                              : `Bấm để gắn ${clo.code} với ${plo.code}`
                          }
                          className={`w-11 h-9 rounded-lg border font-bold text-xs transition-colors inline-flex items-center justify-center gap-0.5 ${
                            !cell
                              ? "bg-white border-slate-200 text-slate-300 hover:border-[#1E3A8A]"
                              : cell.approved
                                ? "bg-emerald-100 border-emerald-400 text-emerald-900"
                                : "bg-amber-100 border-amber-400 text-amber-950"
                          }`}
                        >
                          <span>{cell?.level || "·"}</span>
                          {cell &&
                            (cell.approved ? (
                              <Lock className="w-2.5 h-2.5 opacity-60" />
                            ) : (
                              <Unlock className="w-2.5 h-2.5 opacity-60" />
                            ))}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. LỊCH GIẢNG DẠY HỌC PHẦN (TÍCH HỢP NGAY VỚI MẪU 4 & TẦNG 3)
 * ============================================================================ */
export interface UnifiedScheduleViewProps {
  course: CourseItem | null;
  templateData: VutechTemplateData | null;
  isGeminiConnected: boolean;
  onUpdateCourse: (updated: CourseItem) => void;
  onStartLessonForSession: (session: CourseScheduleSession) => void;
  onBackToWorkbench: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const UnifiedScheduleView: React.FC<UnifiedScheduleViewProps> = ({
  course,
  templateData,
  isGeminiConnected,
  onUpdateCourse,
  onStartLessonForSession,
  onBackToWorkbench,
  onNotify,
}) => {
  const [week, setWeek] = useState(1);
  const [order, setOrder] = useState(1);
  const [title, setTitle] = useState("");
  const [chapterRef, setChapterRef] = useState("");
  const [theory, setTheory] = useState(2);
  const [practice, setPractice] = useState(1);
  const [discussion, setDiscussion] = useState(0);
  const [selectedClos, setSelectedClos] = useState<string[]>([]);
  const [teachingMethods, setTeachingMethods] = useState("Thuyết giảng + Thực hành");
  const [assessmentNotes, setAssessmentNotes] = useState("Câu hỏi ngắn & bài tập tại lớp");
  const [isAiBuilding, setIsAiBuilding] = useState(false);

  if (!course) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-2 text-xs">
        <p className="font-bold text-slate-800">Chưa chọn Học phần ở Tầng 2</p>
        <p className="text-slate-500">
          Hãy thêm hoặc chọn 1 học phần (Mẫu 4) ở Tầng 2 trước khi lập Lịch giảng dạy.
        </p>
        <button
          type="button"
          onClick={onBackToWorkbench}
          className="px-3 py-1.5 font-semibold text-white bg-[#1E3A8A] rounded-lg"
        >
          ← Quay lại
        </button>
      </div>
    );
  }

  const sessions = (course.schedule || [])
    .slice()
    .sort((a, b) => a.week - b.week || a.order - b.order);
  const minutesPerPeriod = course.minutesPerPeriod || 50;
  const targetPb = course.periodBreakdown || {
    theory: 0,
    practice: 0,
    discussion: 0,
    selfStudy: 0,
  };
  const totals = sessions.reduce(
    (acc, s) => ({
      theory: acc.theory + s.theory,
      practice: acc.practice + s.practice,
      discussion: acc.discussion + s.discussion,
    }),
    { theory: 0, practice: 0, discussion: 0 }
  );

  const hasTargetPeriods =
    targetPb.theory + targetPb.practice + targetPb.discussion > 0;
  const periodMismatch =
    hasTargetPeriods &&
    (totals.theory !== targetPb.theory ||
      totals.practice !== targetPb.practice ||
      totals.discussion !== targetPb.discussion);

  const handleAddSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onNotify("Thầy/Cô nhập tên buổi học trước khi thêm.", true);
      return;
    }
    const next: CourseScheduleSession = {
      id: `sch_${Date.now()}`,
      week: Math.max(1, week),
      order: Math.max(1, order),
      title: title.trim(),
      chapterRef: chapterRef.trim(),
      theory: Math.max(0, theory),
      practice: Math.max(0, practice),
      discussion: Math.max(0, discussion),
      cloCodes: selectedClos,
      teachingMethods: teachingMethods.trim(),
      assessmentNotes: assessmentNotes.trim(),
    };
    onUpdateCourse({ ...course, schedule: [...sessions, next] });
    setTitle("");
    setWeek(sessions.length + 2);
    setOrder(sessions.length + 2);
    onNotify(`Đã thêm Buổi ${next.order} (${(next.theory + next.practice + next.discussion) * minutesPerPeriod} phút).`);
  };

  const handleMove = (idx: number, dir: -1 | 1) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= sessions.length) return;
    const copy = sessions.slice();
    const aOrder = copy[idx].order;
    const bOrder = copy[swapIdx].order;
    copy[idx] = { ...copy[idx], order: bOrder };
    copy[swapIdx] = { ...copy[swapIdx], order: aOrder };
    onUpdateCourse({ ...course, schedule: copy });
  };

  const handleAiSuggestSchedule = async () => {
    if (!isGeminiConnected) {
      onNotify("Cần kết nối Gemini API Key để AI đề xuất lịch tự động, hoặc thêm buổi học thủ công bên dưới.", true);
      return;
    }
    setIsAiBuilding(true);
    try {
      const suggested = await suggestCourseScheduleWithAI({
        course,
        minutesPerPeriod,
        templateData,
      });
      onUpdateCourse({ ...course, schedule: suggested });
      onNotify(`AI đã đề xuất ${suggested.length} buổi học khớp đề cương Mẫu 4.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsAiBuilding(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h3 className="font-display text-sm font-bold text-[#1E3A8A] flex items-center gap-1.5">
            <Calendar className="w-4 h-4" />
            <span>
              Lịch trình Giảng dạy · {course.code} ({course.name})
            </span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Phân bổ buổi học theo tuần, đối chiếu số tiết Mẫu 4 và bấm <strong>Soạn bài</strong> để đẩy thẳng buổi học sang Tầng 3.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isAiBuilding}
            onClick={() => void handleAiSuggestSchedule()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
          >
            {isAiBuilding ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span>AI đề xuất lịch</span>
          </button>
          <button
            type="button"
            onClick={() =>
              void downloadBlankTemplateFormXlsx("schedule").then((f) =>
                onNotify(`Đã tải form lịch mẫu: ${f}`)
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Form .xlsx</span>
          </button>
          {sessions.length > 0 && (
            <button
              type="button"
              onClick={() => void exportClassicCourseScheduleXlsx(course)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Xuất lịch .xlsx</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBackToWorkbench}
            className="px-2.5 py-1.5 font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            ← Quay lại
          </button>
        </div>
      </div>

      {/* Đối chiếu số tiết với Đề cương Mẫu 4 */}
      <div
        className={`p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums ${
          periodMismatch
            ? "bg-amber-50 border-amber-300 text-amber-950"
            : "bg-slate-50 border-slate-200 text-slate-700"
        }`}
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-[#1E3A8A]">Đối chiếu tiết (Lịch / Mẫu 4):</span>
          <span>
            LT: <strong>{totals.theory}</strong>/{targetPb.theory}
          </span>
          <span>
            TH: <strong>{totals.practice}</strong>/{targetPb.practice}
          </span>
          <span>
            TL: <strong>{totals.discussion}</strong>/{targetPb.discussion}
          </span>
        </div>
        {periodMismatch && (
          <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Tổng tiết chưa khớp Mẫu 4 (Đề cương gốc vẫn giữ nguyên)</span>
          </span>
        )}
      </div>

      {/* Form thêm buổi học */}
      <form
        onSubmit={handleAddSession}
        className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5"
      >
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          <input
            type="number"
            min={1}
            value={week}
            onChange={(e) => setWeek(Number(e.target.value))}
            placeholder="Tuần"
            className="px-2 py-1.5 bg-white border border-slate-300 rounded-lg tabular-nums"
          />
          <input
            type="number"
            min={1}
            value={order}
            onChange={(e) => setOrder(Number(e.target.value))}
            placeholder="Buổi"
            className="px-2 py-1.5 bg-white border border-slate-300 rounded-lg tabular-nums"
          />
          <input
            type="text"
            value={chapterRef}
            onChange={(e) => setChapterRef(e.target.value)}
            placeholder="Chương/Mục"
            className="px-2 py-1.5 bg-white border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tên buổi học *"
            className="col-span-3 px-2 py-1.5 bg-white border border-slate-300 rounded-lg font-medium"
          />
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 items-end">
          <label className="text-[11px] text-slate-600">
            LT (tiết)
            <input
              type="number"
              min={0}
              value={theory}
              onChange={(e) => setTheory(Number(e.target.value))}
              className="w-full mt-0.5 px-2 py-1 bg-white border border-slate-300 rounded tabular-nums"
            />
          </label>
          <label className="text-[11px] text-slate-600">
            TH (tiết)
            <input
              type="number"
              min={0}
              value={practice}
              onChange={(e) => setPractice(Number(e.target.value))}
              className="w-full mt-0.5 px-2 py-1 bg-white border border-slate-300 rounded tabular-nums"
            />
          </label>
          <label className="text-[11px] text-slate-600">
            TL (tiết)
            <input
              type="number"
              min={0}
              value={discussion}
              onChange={(e) => setDiscussion(Number(e.target.value))}
              className="w-full mt-0.5 px-2 py-1 bg-white border border-slate-300 rounded tabular-nums"
            />
          </label>
          <input
            type="text"
            value={teachingMethods}
            onChange={(e) => setTeachingMethods(e.target.value)}
            placeholder="Phương pháp dạy"
            className="col-span-2 px-2 py-1.5 bg-white border border-slate-300 rounded-lg"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm buổi</span>
          </button>
        </div>

        {course.clos.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-600">Gắn CLO:</span>
            {course.clos.map((c) => {
              const checked = selectedClos.includes(c.code);
              return (
                <label
                  key={c.code}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer text-[11px] ${
                    checked
                      ? "bg-blue-50 border-[#1E3A8A] text-[#1E3A8A] font-semibold"
                      : "bg-white border-slate-300 text-slate-600"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedClos((prev) =>
                        prev.includes(c.code)
                          ? prev.filter((x) => x !== c.code)
                          : [...prev, c.code]
                      )
                    }
                    className="accent-[#1E3A8A]"
                  />
                  <span>{c.code}</span>
                </label>
              );
            })}
            <input
              type="text"
              value={assessmentNotes}
              onChange={(e) => setAssessmentNotes(e.target.value)}
              placeholder="Ghi chú đánh giá buổi học..."
              className="flex-1 min-w-[160px] px-2 py-1 bg-white border border-slate-300 rounded"
            />
          </div>
        )}
      </form>

      {/* Bảng lịch trình */}
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-left border-collapse">
          <thead className="bg-[#1E3A8A] text-white">
            <tr>
              <th className="py-2 px-2.5">Tuần/Buổi</th>
              <th className="py-2 px-2.5">Tên buổi & Chương</th>
              <th className="py-2 px-2.5">Tiết (LT/TH/TL)</th>
              <th className="py-2 px-2.5">CLO</th>
              <th className="py-2 px-2.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {sessions.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-500">
                  Chưa có buổi học nào. Bấm <strong>AI đề xuất lịch</strong> hoặc thêm buổi thủ công phía trên.
                </td>
              </tr>
            ) : (
              sessions.map((s, idx) => {
                const totalP = s.theory + s.practice + s.discussion;
                return (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-2 px-2.5 font-bold text-[#1E3A8A] whitespace-nowrap">
                      T{s.week} · B{s.order}
                    </td>
                    <td className="py-2 px-2.5">
                      <div className="font-semibold text-slate-900">{s.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {s.chapterRef} · {s.teachingMethods}
                      </div>
                    </td>
                    <td className="py-2 px-2.5 tabular-nums whitespace-nowrap">
                      {s.theory}/{s.practice}/{s.discussion} ({totalP * minutesPerPeriod}p)
                    </td>
                    <td className="py-2 px-2.5 font-semibold text-[#1E3A8A]">
                      {s.cloCodes.join(", ") || "-"}
                    </td>
                    <td className="py-2 px-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onStartLessonForSession(s)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded"
                          title="Đưa buổi này sang Tầng 3 để AI soạn bài giảng"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Soạn bài</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMove(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 text-slate-400 hover:text-[#1E3A8A] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 1)}
                          disabled={idx === sessions.length - 1}
                          className="p-1 text-slate-400 hover:text-[#1E3A8A] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateCourse({
                              ...course,
                              schedule: sessions.filter((x) => x.id !== s.id),
                            })
                          }
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
