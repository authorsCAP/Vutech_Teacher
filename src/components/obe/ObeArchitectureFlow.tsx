import React from "react";
import {
  ArrowDown,
  BookOpen,
  Bot,
  Calendar,
  CheckCircle2,
  Circle,
  Download,
  FileText,
  Sparkles,
} from "lucide-react";
import {
  downloadBlankTemplateFormDocx,
  downloadBlankTemplateFormXlsx,
} from "../../obe/exporters";
import type { CourseVersion, ObeStudioState } from "../../obe/types";
import type { ObeTabKey } from "./ObeDashboardTab";

interface ObeArchitectureFlowProps {
  state: ObeStudioState;
  activeCourse: CourseVersion | null;
  onNavigateTab: (tab: ObeTabKey) => void;
}

export const ObeArchitectureFlow: React.FC<ObeArchitectureFlowProps> = ({
  state,
  activeCourse,
  onNavigateTab,
}) => {
  const tplM3 = state.templates.find((t) => t.kind === "program_m3");
  const tplM4 = state.templates.find((t) => t.kind === "syllabus_m4");

  const ploCount = activeCourse
    ? state.programOutcomes.filter(
        (p) => p.programVersionId === activeCourse.programVersionId
      ).length
    : state.programOutcomes.length;

  const cloCount = activeCourse
    ? state.courseOutcomes.filter((c) => c.courseVersionId === activeCourse.id).length
    : state.courseOutcomes.length;

  const mappingCount = activeCourse
    ? state.outcomeMappings.filter(
        (m) => m.courseVersionId === activeCourse.id && m.level.trim()
      ).length
    : state.outcomeMappings.length;

  const templatesWithAiRules = state.templates.filter(
    (t) => Boolean(t.aiInstructions?.trim()) || t.sectionRules.length > 0
  ).length;

  const activeResources = activeCourse
    ? state.resources.filter(
        (r) => !r.deletedAt && r.scopeCourseVersionId === activeCourse.id
      )
    : state.resources.filter((r) => !r.deletedAt);

  const activePlan = activeCourse
    ? state.teachingPlans.find((p) => p.courseVersionId === activeCourse.id) || null
    : state.teachingPlans[0] || null;
  const sessionCount = activePlan
    ? state.teachingSessions.filter((s) => s.planId === activePlan.id).length
    : 0;

  const courseArtifacts = activeCourse
    ? state.artifacts.filter((a) => a.courseVersionId === activeCourse.id)
    : state.artifacts;

  const hasSchedule = sessionCount > 0;
  const hasLessonPlan = courseArtifacts.some((a) => a.kind === "lesson_plan");
  const hasSlides = courseArtifacts.some((a) => {
    if (a.kind === "slide") return true;
    const rev = state.revisions.find((r) => r.id === a.currentRevisionId);
    return (rev?.structuredContent.slides?.length || 0) > 0;
  });
  const hasLab = courseArtifacts.some((a) => a.kind === "lab");
  const hasQuestionBank =
    (activeCourse
      ? state.assessmentBank.some((q) => q.courseVersionId === activeCourse.id)
      : state.assessmentBank.length > 0) ||
    courseArtifacts.some((a) => {
      const rev = state.revisions.find((r) => r.id === a.currentRevisionId);
      return (rev?.structuredContent.assessments.length || 0) > 0;
    });
  const hasAssessmentMatrix = Boolean(
    activeCourse &&
      (activeCourse.assessmentWeights.length > 0 || mappingCount > 0)
  );

  const deliverableItems: Array<{
    label: string;
    ready: boolean;
    tab: ObeTabKey;
  }> = [
    { label: "Lịch trình giảng dạy", ready: hasSchedule, tab: "schedule" },
    { label: "Giáo án từng buổi", ready: hasLessonPlan, tab: "studio" },
    { label: "Slide bài giảng", ready: hasSlides, tab: "studio" },
    { label: "Bài tập thực hành", ready: hasLab, tab: "studio" },
    { label: "Ngân hàng câu hỏi", ready: hasQuestionBank, tab: "studio" },
    { label: "Ma trận đánh giá", ready: hasAssessmentMatrix, tab: "matrix" },
  ];

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
            Kiến trúc Luồng Xây dựng Bài giảng Chuẩn OBE (Bấm vào từng khối để thao tác)
          </h3>
          <p className="text-[11px] text-slate-500">
            Mỗi biểu mẫu đều có sẵn form tải về (.docx/.xlsx) và phần mô tả chi tiết từng mục để AI hiểu và sinh đúng cấu trúc.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab("templates")}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Quản lý {state.templates.length} biểu mẫu & Quy tắc cho AI</span>
        </button>
      </div>

      <div className="max-w-3xl mx-auto flex flex-col items-center gap-2">
        {/* Tầng 1: Chương trình đào tạo – Mẫu 3 */}
        <div className="w-full rounded-xl border border-blue-200 bg-gradient-to-b from-blue-50 to-indigo-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3 hover:border-[#1E3A8A] transition-colors">
          <button
            type="button"
            onClick={() => onNavigateTab("programs")}
            className="text-left flex-1 min-w-[200px]"
          >
            <div className="font-display text-sm font-bold text-slate-900">
              Chương trình đào tạo – Mẫu 3
            </div>
            <div className="text-xs text-slate-600 mt-0.5">
              Chuẩn đầu ra chương trình (PLO) ·{" "}
              <strong className="text-[#1E3A8A] tabular-nums">{ploCount} PLO</strong> đã nạp
            </div>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            {tplM3 && (
              <button
                type="button"
                onClick={() => void downloadBlankTemplateFormDocx(tplM3)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#1E3A8A] bg-white hover:bg-blue-100 border border-blue-200 rounded-lg"
                title="Tải form Mẫu 3 (.docx) kèm mô tả hướng dẫn"
              >
                <Download className="w-3 h-3" />
                <span>Form Mẫu 3</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateTab("programs")}
              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
            >
              Mở M01
            </button>
          </div>
        </div>

        <ArrowDown className="w-4 h-4 text-slate-400" />

        {/* Tầng 2: Đề cương học phần – Mẫu 4 */}
        <div className="w-full rounded-xl border border-blue-200 bg-gradient-to-b from-blue-50 to-sky-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3 hover:border-[#1E3A8A] transition-colors">
          <button
            type="button"
            onClick={() => onNavigateTab("courses")}
            className="text-left flex-1 min-w-[200px]"
          >
            <div className="font-display text-sm font-bold text-slate-900">
              Đề cương học phần – Mẫu 4
            </div>
            <div className="text-xs text-slate-600 mt-0.5">
              Chuẩn đầu ra học phần (CLO) ·{" "}
              <strong className="text-[#1E3A8A] tabular-nums">{cloCount} CLO</strong>
              {activeCourse ? ` (${activeCourse.courseCode} · ${activeCourse.credits} TC)` : ""}
            </div>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            {tplM4 && (
              <button
                type="button"
                onClick={() => void downloadBlankTemplateFormDocx(tplM4)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#1E3A8A] bg-white hover:bg-blue-100 border border-blue-200 rounded-lg"
                title="Tải form Mẫu 4 (.docx) kèm mô tả hướng dẫn"
              >
                <Download className="w-3 h-3" />
                <span>Form Mẫu 4</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateTab("courses")}
              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
            >
              Mở M02
            </button>
          </div>
        </div>

        <ArrowDown className="w-4 h-4 text-slate-400" />

        {/* Tầng 3: Ma trận liên kết PLO – CLO */}
        <div className="w-full rounded-xl border-2 border-slate-800 bg-slate-900 text-white p-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigateTab("matrix")}
            className="text-left flex-1 min-w-[200px]"
          >
            <div className="font-display text-sm font-bold">
              Ma trận liên kết PLO – CLO
            </div>
            <div className="text-[11px] text-slate-300 mt-0.5 tabular-nums">
              {mappingCount} liên kết CLO–PLO đã thiết lập
            </div>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void downloadBlankTemplateFormXlsx("plo_clo_matrix")}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-900 bg-white hover:bg-slate-100 rounded-lg"
            >
              <Download className="w-3 h-3" />
              <span>Form .xlsx</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("matrix")}
              className="px-2.5 py-1 text-[11px] font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg"
            >
              Mở M03
            </button>
          </div>
        </div>

        <ArrowDown className="w-4 h-4 text-slate-400" />

        {/* Tầng 4: 3 Khối đầu vào song song */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateTab("templates")}
            className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50/70 hover:border-[#1E3A8A] text-center space-y-1 transition-colors"
          >
            <FileText className="w-5 h-5 text-[#1E3A8A] mx-auto" />
            <div className="text-xs font-bold text-slate-900">Mẫu bài giảng</div>
            <div className="text-[11px] text-slate-600 tabular-nums">
              {state.templates.length} mẫu ({templatesWithAiRules} có mô tả cho AI)
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("resources")}
            className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50/70 hover:border-[#1E3A8A] text-center space-y-1 transition-colors"
          >
            <BookOpen className="w-5 h-5 text-[#1E3A8A] mx-auto" />
            <div className="text-xs font-bold text-slate-900">Giáo trình, tài liệu</div>
            <div className="text-[11px] text-slate-600 tabular-nums">
              {activeResources.length} tài liệu nguồn
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("schedule")}
            className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50/70 hover:border-[#1E3A8A] text-center space-y-1 transition-colors"
          >
            <Calendar className="w-5 h-5 text-[#1E3A8A] mx-auto" />
            <div className="text-xs font-bold text-slate-900">Lịch giảng dạy</div>
            <div className="text-[11px] text-slate-600 tabular-nums">
              {sessionCount} buổi đã lập lịch
            </div>
          </button>
        </div>

        <ArrowDown className="w-4 h-4 text-slate-400" />

        {/* Tầng 5: AI xây dựng bài giảng */}
        <div className="w-full rounded-xl border border-purple-200 bg-gradient-to-b from-purple-50 to-indigo-50 p-4 text-center space-y-2">
          <Bot className="w-6 h-6 text-purple-700 mx-auto" />
          <div className="font-display text-sm font-bold text-slate-900">
            AI xây dựng bài giảng
          </div>
          <div className="text-xs text-slate-600">
            Phân tích – Lập kế hoạch – Sinh nội dung theo mô tả biểu mẫu – Kiểm tra chuẩn đầu ra
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onNavigateTab("studio")}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
            >
              Mở AI Studio (M07)
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("review")}
              className="px-3.5 py-1.5 text-xs font-semibold text-purple-900 bg-white hover:bg-purple-100 border border-purple-200 rounded-lg"
            >
              Kiểm tra & Phê duyệt (M08)
            </button>
          </div>
        </div>

        <ArrowDown className="w-4 h-4 text-slate-400" />

        {/* Tầng 6: Bộ hồ sơ giảng dạy hoàn chỉnh (6 đầu ra) */}
        <div className="w-full rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-display text-sm font-bold text-emerald-950">
              Bộ hồ sơ giảng dạy hoàn chỉnh
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("export")}
              className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất bộ hồ sơ (M09)</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {deliverableItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigateTab(item.tab)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/85 hover:bg-white border border-emerald-200/80 text-left transition-colors"
              >
                {item.ready ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                )}
                <span
                  className={
                    item.ready
                      ? "font-semibold text-slate-900"
                      : "text-slate-600"
                  }
                >
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
