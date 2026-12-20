import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Database,
  FileCheck2,
  FlaskConical,
  Layers,
  RotateCcw,
} from "lucide-react";
import { canPerform } from "../../obe/permissions";
import type { ObeActor, ObeStudioState, ValidationIssue } from "../../obe/types";
import {
  computeCloCoverage,
  validateArtifactRevision,
  validateAssessmentWeights,
  validateTeachingPlan,
} from "../../obe/validation";
import { ObeArchitectureFlow } from "./ObeArchitectureFlow";

export type ObeTabKey =
  | "dashboard"
  | "programs"
  | "courses"
  | "matrix"
  | "resources"
  | "templates"
  | "schedule"
  | "studio"
  | "review"
  | "export";

interface ObeDashboardTabProps {
  state: ObeStudioState;
  actor: ObeActor;
  selectedCourseVersionId: string;
  onSelectCourseVersionId: (id: string) => void;
  onNavigateTab: (tab: ObeTabKey) => void;
  onLoadDemoFixture: () => void;
  onSyncLegacyWorkspace: () => void;
  onRollbackObeStore: () => void;
  hasLegacyData: boolean;
}

export const ObeDashboardTab: React.FC<ObeDashboardTabProps> = ({
  state,
  actor,
  selectedCourseVersionId,
  onSelectCourseVersionId,
  onNavigateTab,
  onLoadDemoFixture,
  onSyncLegacyWorkspace,
  onRollbackObeStore,
  hasLegacyData,
}) => {
  const [facultyFilter, setFacultyFilter] = useState("");
  const [programFilter, setProgramFilter] = useState("");
  const [termFilter, setTermFilter] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  const faculties = useMemo(
    () => Array.from(new Set(state.courseVersions.map((c) => c.faculty))).filter(Boolean),
    [state.courseVersions]
  );

  const filteredCourses = useMemo(() => {
    return state.courseVersions.filter((c) => {
      if (facultyFilter && c.faculty !== facultyFilter) return false;
      if (programFilter && c.programVersionId !== programFilter) return false;
      return true;
    });
  }, [state.courseVersions, facultyFilter, programFilter]);

  const activeCourse =
    filteredCourses.find((c) => c.id === selectedCourseVersionId) ||
    filteredCourses[0] ||
    null;

  const activePlans = useMemo(
    () =>
      state.teachingPlans.filter((p) => {
        if (activeCourse && p.courseVersionId !== activeCourse.id) return false;
        if (termFilter && p.term !== termFilter) return false;
        return true;
      }),
    [state.teachingPlans, activeCourse, termFilter]
  );
  const activePlan = activePlans[0] || null;

  const activeSessions = useMemo(
    () =>
      activePlan
        ? state.teachingSessions.filter((s) => s.planId === activePlan.id)
        : [],
    [state.teachingSessions, activePlan]
  );

  const activeArtifacts = useMemo(
    () =>
      activeCourse
        ? state.artifacts.filter((a) => a.courseVersionId === activeCourse.id)
        : [],
    [state.artifacts, activeCourse]
  );

  const approvedArtifactsCount = useMemo(
    () =>
      activeArtifacts.filter((a) => {
        const rev = state.revisions.find((r) => r.id === a.currentRevisionId);
        return rev?.status === "approved";
      }).length,
    [activeArtifacts, state.revisions]
  );

  const coverage = useMemo(() => {
    if (!activeCourse) return null;
    return computeCloCoverage({
      courseVersionId: activeCourse.id,
      clos: state.courseOutcomes,
      mappings: state.outcomeMappings,
      sessions: activeSessions,
      artifacts: activeArtifacts,
      revisions: state.revisions,
      assessmentBank: state.assessmentBank,
    });
  }, [
    activeCourse,
    state.courseOutcomes,
    state.outcomeMappings,
    activeSessions,
    activeArtifacts,
    state.revisions,
    state.assessmentBank,
  ]);

  const warnings: ValidationIssue[] = useMemo(() => {
    const list: ValidationIssue[] = [];
    if (!activeCourse) return list;

    list.push(...validateAssessmentWeights(activeCourse.id, activeCourse.assessmentWeights));

    if (activePlan) {
      list.push(
        ...validateTeachingPlan({
          plan: activePlan,
          sessions: activeSessions,
          courseVersion: activeCourse,
          clos: state.courseOutcomes,
        })
      );
    }

    for (const art of activeArtifacts) {
      const rev = state.revisions.find((r) => r.id === art.currentRevisionId);
      if (!rev) continue;
      const sess = art.sessionId
        ? state.teachingSessions.find((s) => s.id === art.sessionId)
        : undefined;
      const tpl = art.templateId
        ? state.templates.find((t) => t.id === art.templateId)
        : undefined;
      list.push(
        ...validateArtifactRevision({
          revision: rev,
          courseVersion: activeCourse,
          clos: state.courseOutcomes,
          session: sess,
          resources: state.resources,
          template: tpl,
        })
      );
    }

    const activeResources = state.resources.filter(
      (r) => !r.deletedAt && r.scopeCourseVersionId === activeCourse.id
    );
    if (activeResources.length === 0) {
      list.push({
        id: "dash_no_res",
        targetType: "course",
        targetId: activeCourse.id,
        rule: "NO_COURSE_RESOURCE",
        severity: "warning",
        blockingApproval: false,
        location: "Kho giáo trình & học liệu",
        message: `Học phần ${activeCourse.courseCode} chưa có giáo trình/tài liệu nguồn nào.`,
        suggestion: "Vào tab Kho học liệu (M05) để tải lên giáo trình làm căn cứ trích dẫn.",
      });
    }

    if (coverage && coverage.unmappedPloCloIds.length > 0) {
      list.push({
        id: "dash_unmapped_clo",
        targetType: "matrix",
        targetId: activeCourse.id,
        rule: "CLO_UNMAPPED_PLO",
        severity: "warning",
        blockingApproval: false,
        location: "Ma trận PLO–CLO",
        message: `Còn ${coverage.unmappedPloCloIds.length} CLO chưa ánh xạ tới PLO nào.`,
        suggestion: "Mở tab Ma trận chuẩn đầu ra (M03) để hoàn thiện ánh xạ.",
      });
    }

    return list;
  }, [
    activeCourse,
    activePlan,
    activeSessions,
    activeArtifacts,
    state.courseOutcomes,
    state.revisions,
    state.teachingSessions,
    state.templates,
    state.resources,
    coverage,
  ]);

  const ploCount = activeCourse
    ? state.programOutcomes.filter(
        (p) => p.programVersionId === activeCourse.programVersionId
      ).length
    : state.programOutcomes.length;

  const terms = Array.from(new Set(state.teachingPlans.map((p) => p.term))).filter(Boolean);

  return (
    <div className="space-y-5">
      {/* Thanh hành động nhanh & Bộ lọc */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#1E3A8A]">
              Tổng quan OBE Teaching Studio
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Theo dõi độ bao phủ thiết kế chuẩn đầu ra, tiến độ lịch trình và trạng thái phê duyệt hồ sơ giảng dạy.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canPerform(actor, "manage_programs") && (
              <>
                <button
                  type="button"
                  onClick={onLoadDemoFixture}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>Nạp Demo Kiểm thử phần mềm (Minh họa)</span>
                </button>
                {hasLegacyData && (
                  <button
                    type="button"
                    onClick={onSyncLegacyWorkspace}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Đồng bộ từ Tài nguyên 3 Tầng</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Bộ lọc Khoa / CTĐT / Học phần / Học kỳ */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Khoa / Đơn vị
            </label>
            <select
              value={facultyFilter}
              onChange={(e) => setFacultyFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
            >
              <option value="">Tất cả các khoa</option>
              {faculties.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Phiên bản CTĐT
            </label>
            <select
              value={programFilter}
              onChange={(e) => setProgramFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
            >
              <option value="">Tất cả CTĐT</option>
              {state.programVersions.map((pv) => {
                const prog = state.programs.find((p) => p.id === pv.programId);
                return (
                  <option key={pv.id} value={pv.id}>
                    {prog ? `${prog.code} - ${prog.name}` : pv.id} ({pv.version})
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Học phần đang theo dõi
            </label>
            <select
              value={activeCourse?.id || ""}
              onChange={(e) => onSelectCourseVersionId(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-medium"
            >
              {filteredCourses.length === 0 && (
                <option value="">-- Chưa có học phần --</option>
              )}
              {filteredCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.courseCode} — {c.courseName} ({c.version})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Học kỳ
            </label>
            <select
              value={termFilter}
              onChange={(e) => setTermFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
            >
              <option value="">Tất cả học kỳ</option>
              {terms.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Sơ đồ Kiến trúc OBE 6 tầng trực quan & tương tác */}
      <ObeArchitectureFlow
        state={state}
        activeCourse={activeCourse}
        onNavigateTab={onNavigateTab}
      />

      {/* Empty State */}
      {!activeCourse ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <Layers className="w-10 h-10 text-[#1E3A8A] mx-auto opacity-80" />
          <div className="space-y-1">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Chưa có dữ liệu CTĐT & Học phần OBE
            </h3>
            <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
              Thầy/Cô có thể tạo mới CTĐT (Mẫu 3) & Đề cương học phần (Mẫu 4), đồng bộ dữ liệu sẵn có từ Tài nguyên 3 Tầng, hoặc nạp nhanh bộ dữ liệu <strong>Demo Kiểm thử phần mềm (Minh họa)</strong> để trải nghiệm toàn bộ quy trình 10 bước.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab("programs")}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
            >
              Bắt đầu từ M01: CTĐT & PLO
            </button>
            <button
              type="button"
              onClick={onLoadDemoFixture}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg"
            >
              Nạp Demo Kiểm thử phần mềm (Minh họa)
            </button>
          </div>
        </div>
      ) : (
        <>
          {activeCourse.isDemoData && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 flex items-center justify-between gap-3">
              <span>
                <strong>Chế độ Dữ liệu Minh họa:</strong> Học phần{" "}
                <strong>{activeCourse.courseCode}</strong> được gắn nhãn{" "}
                <em>“Minh họa”</em> phục vụ kiểm thử quy trình OBE — không phải chương trình đào tạo chính thức của trường.
              </span>
              <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-amber-200 rounded shrink-0">
                Minh họa
              </span>
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Chuẩn đầu ra PLO</div>
              <div className="text-2xl font-bold text-[#1E3A8A] tabular-nums mt-1">
                {ploCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Phiên bản CTĐT liên kết</div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Chuẩn đầu ra CLO</div>
              <div className="text-2xl font-bold text-[#1E3A8A] tabular-nums mt-1">
                {coverage?.totalClos ?? 0}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {activeCourse.courseCode} ({activeCourse.version})
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Buổi học đã lập lịch</div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {activeSessions.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {activePlan ? `${activePlan.term} · v${activePlan.version}` : "Chưa có lịch"}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Hồ sơ đã sinh / đã duyệt</div>
              <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                {approvedArtifactsCount} / {activeArtifacts.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Giáo án, Slide, Lab, Đề</div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
              <div className="text-[11px] font-semibold text-slate-500">Cảnh báo cần xử lý</div>
              <div
                className={`text-2xl font-bold tabular-nums mt-1 ${
                  warnings.some((w) => w.severity === "error")
                    ? "text-red-600"
                    : warnings.length > 0
                      ? "text-amber-600"
                      : "text-emerald-700"
                }`}
              >
                {warnings.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {warnings.filter((w) => w.blockingApproval).length} lỗi chặn duyệt
              </div>
            </div>
          </div>

          {/* Tiến độ bao phủ thiết kế CLO (tách dạy học và đánh giá) */}
          {coverage && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
                  Tiến độ bao phủ thiết kế CLO (Dạy học vs Đánh giá)
                </h3>
                <span className="text-[11px] text-slate-500 italic">
                  {coverage.note}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Bao phủ hoạt động dạy học</span>
                    <span className="tabular-nums text-[#1E3A8A]">
                      {coverage.teachingCoveragePct === null
                        ? "N/A"
                        : `${coverage.teachingCoveragePct}% (${coverage.taughtCloIds.length}/${coverage.totalClos})`}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1E3A8A] rounded-full transition-all"
                      style={{ width: `${coverage.teachingCoveragePct ?? 0}%` }}
                    />
                  </div>
                  {coverage.untaughtCloIds.length > 0 && (
                    <div className="text-[11px] text-amber-800">
                      CLO chưa có buổi dạy:{" "}
                      {coverage.untaughtCloIds
                        .map((id) => state.courseOutcomes.find((c) => c.id === id)?.code || id)
                        .join(", ")}
                    </div>
                  )}
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Bao phủ hoạt động đánh giá</span>
                    <span className="tabular-nums text-emerald-700">
                      {coverage.assessmentCoveragePct === null
                        ? "N/A"
                        : `${coverage.assessmentCoveragePct}% (${coverage.assessedCloIds.length}/${coverage.totalClos})`}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full transition-all"
                      style={{ width: `${coverage.assessmentCoveragePct ?? 0}%` }}
                    />
                  </div>
                  {coverage.unassessedCloIds.length > 0 && (
                    <div className="text-[11px] text-amber-800">
                      CLO chưa có câu hỏi/bài đánh giá:{" "}
                      {coverage.unassessedCloIds
                        .map((id) => state.courseOutcomes.find((c) => c.id === id)?.code || id)
                        .join(", ")}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Danh sách cảnh báo + Tiếp tục công việc dang dở */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <span>Cảnh báo kiểm định thiết kế OBE ({warnings.length})</span>
              </h3>
              {warnings.length === 0 ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Không phát hiện lỗi hay cảnh báo thiết kế nào cho học phần {activeCourse.courseCode}.
                  </span>
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {warnings.map((w) => (
                    <div
                      key={w.id}
                      className={`p-3 rounded-lg border text-xs space-y-1 ${
                        w.severity === "error"
                          ? "bg-red-50 border-red-200 text-red-900"
                          : "bg-amber-50 border-amber-200 text-amber-950"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>
                          [{w.rule}] {w.location}
                        </span>
                        {w.blockingApproval && (
                          <span className="px-1.5 py-0.5 text-[10px] bg-red-600 text-white rounded">
                            Chặn duyệt
                          </span>
                        )}
                      </div>
                      <p>{w.message}</p>
                      <p className="text-[11px] opacity-85">Hướng sửa: {w.suggestion}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#1E3A8A] flex items-center gap-2">
                <BookOpen className="w-4 h-4" />
                <span>Tiếp tục công việc</span>
              </h3>
              <div className="space-y-2 text-xs">
                {(
                  [
                    { tab: "matrix", label: "Hoàn thiện Ma trận PLO–CLO (M03)" },
                    { tab: "resources", label: "Quản lý Kho giáo trình & chỉ mục (M05)" },
                    { tab: "schedule", label: "Lập & kiểm tra Lịch trình giảng dạy (M06)" },
                    { tab: "studio", label: "Mở AI Teaching Studio soạn hồ sơ (M07)" },
                    { tab: "review", label: "Chạy Kiểm tra chất lượng & Phê duyệt (M08)" },
                    { tab: "export", label: "Xuất bộ hồ sơ DOCX/PPTX/XLSX/ZIP (M09)" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.tab}
                    type="button"
                    onClick={() => onNavigateTab(item.tab)}
                    className="w-full px-3 py-2 text-left bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-[#1E3A8A] rounded-lg flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="font-medium text-slate-800">{item.label}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                  </button>
                ))}
              </div>

              {canPerform(actor, "manage_programs") && (
                <div className="pt-3 border-t border-slate-100">
                  {confirmReset ? (
                    <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg space-y-2 text-[11px] text-red-800">
                      <p>
                        Đặt lại chỉ dữ liệu phân hệ OBE Studio (không ảnh hưởng dữ liệu 6 AI Agents cũ)?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onRollbackObeStore();
                            setConfirmReset(false);
                          }}
                          className="px-2.5 py-1 bg-red-600 text-white font-semibold rounded"
                        >
                          Xác nhận đặt lại OBE
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="px-2 py-1 text-slate-600"
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-red-600"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Rollback / Đặt lại kho OBE Studio</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Ghi chú kiểm định gần nhất */}
          {state.reviewRecords.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A]">
                <FileCheck2 className="w-4 h-4" />
                <span>Lịch sử Phê duyệt gần đây</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                {state.reviewRecords.slice(0, 3).map((rec) => (
                  <div
                    key={rec.id}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <div className="font-semibold text-slate-900">
                      {rec.action === "approve"
                        ? "Đã phê duyệt"
                        : rec.action === "submit_review"
                          ? "Gửi duyệt"
                          : "Yêu cầu sửa"}{" "}
                      · {rec.reviewerName}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {rec.comment || "(Không có ghi chú)"}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
