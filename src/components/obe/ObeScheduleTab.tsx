import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { aiSuggestTeachingSchedule, isAiConfigured } from "../../obe/aiService";
import {
  downloadBlankTemplateFormXlsx,
  downloadObeScheduleDocx,
  downloadObeScheduleXlsx,
} from "../../obe/exporters";
import { canPerform } from "../../obe/permissions";
import {
  createTeachingPlan,
  deleteTeachingSession,
  reviewTeachingPlanWorkflow,
  upsertTeachingSession,
} from "../../obe/repository";
import type { ObeActor, ObeStudioState, TeachingSession } from "../../obe/types";
import { sumClassPeriods, validateTeachingPlan } from "../../obe/validation";

interface ObeScheduleTabProps {
  state: ObeStudioState;
  actor: ObeActor;
  selectedCourseVersionId: string;
  onChangeState: (next: ObeStudioState) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const ObeScheduleTab: React.FC<ObeScheduleTabProps> = ({
  state,
  actor,
  selectedCourseVersionId,
  onChangeState,
  onNotify,
}) => {
  const canEdit = canPerform(actor, "manage_schedule");
  const canApprove = canPerform(actor, "approve_review");

  const activeCourse =
    state.courseVersions.find((c) => c.id === selectedCourseVersionId) ||
    state.courseVersions[0] ||
    null;

  const coursePlans = useMemo(
    () =>
      activeCourse
        ? state.teachingPlans.filter((p) => p.courseVersionId === activeCourse.id)
        : [],
    [state.teachingPlans, activeCourse]
  );

  const [selectedPlanId, setSelectedPlanId] = useState("");
  const activePlan =
    coursePlans.find((p) => p.id === selectedPlanId) || coursePlans[0] || null;

  const courseClos = useMemo(
    () =>
      activeCourse
        ? state.courseOutcomes.filter((c) => c.courseVersionId === activeCourse.id)
        : [],
    [state.courseOutcomes, activeCourse]
  );

  const sessions = useMemo(
    () =>
      activePlan
        ? state.teachingSessions
            .filter((s) => s.planId === activePlan.id)
            .sort((a, b) => a.week - b.week || a.order - b.order)
        : [],
    [state.teachingSessions, activePlan]
  );

  const planIssues = useMemo(() => {
    if (!activePlan || !activeCourse) return [];
    return validateTeachingPlan({
      plan: activePlan,
      sessions,
      courseVersion: activeCourse,
      clos: courseClos,
    });
  }, [activePlan, activeCourse, sessions, courseClos]);

  // Form tạo kế hoạch lịch trình mới
  const [term, setTerm] = useState("HK1 2026-2027");
  const [totalWeeks, setTotalWeeks] = useState(15);
  const [startDate, setStartDate] = useState("2026-09-07");
  const [minutesPerPeriod, setMinutesPerPeriod] = useState(50);
  const [periodsPerSession, setPeriodsPerSession] = useState(3);
  const [holidaysInput, setHolidaysInput] = useState("");

  // Form thêm buổi học
  const [week, setWeek] = useState(1);
  const [order, setOrder] = useState(1);
  const [sessionDate, setSessionDate] = useState("");
  const [title, setTitle] = useState("");
  const [chapterRef, setChapterRef] = useState("");
  const [sTheory, setSTheory] = useState(2);
  const [sPractice, setSPractice] = useState(1);
  const [sDiscussion, setSDiscussion] = useState(0);
  const [sSelfStudy, setSSelfStudy] = useState(0);
  const [selectedCloIds, setSelectedCloIds] = useState<string[]>([]);
  const [mainContent, setMainContent] = useState("");
  const [teachingMethods, setTeachingMethods] = useState("Thuyết giảng + Thực hành");
  const [assessmentNotes, setAssessmentNotes] = useState("");
  const [deviationNote, setDeviationNote] = useState("");
  const [isAiBuilding, setIsAiBuilding] = useState(false);

  const scheduledTotals = useMemo(() => {
    return sessions.reduce(
      (acc, s) => ({
        theory: acc.theory + (Number(s.periodBreakdown.theory) || 0),
        practice: acc.practice + (Number(s.periodBreakdown.practice) || 0),
        discussion: acc.discussion + (Number(s.periodBreakdown.discussion) || 0),
        selfStudy: acc.selfStudy + (Number(s.periodBreakdown.selfStudy) || 0),
      }),
      { theory: 0, practice: 0, discussion: 0, selfStudy: 0 }
    );
  }, [sessions]);

  const handleCreatePlan = (cloneFromId?: string) => {
    if (!activeCourse) return;
    try {
      const res = createTeachingPlan(state, actor, {
        courseVersionId: activeCourse.id,
        term,
        totalWeeks,
        startDate,
        minutesPerPeriod,
        defaultPeriodsPerSession: periodsPerSession,
        holidays: holidaysInput
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        cloneFromPlanId: cloneFromId,
      });
      onChangeState(res.state);
      setSelectedPlanId(res.plan.id);
      onNotify(
        cloneFromId
          ? `Đã sao chép lịch trình sang phiên bản v${res.plan.version} (${res.clonedSessions.length} buổi).`
          : `Đã tạo lịch trình giảng dạy v${res.plan.version} (${res.plan.minutesPerPeriod} phút/tiết).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleAddSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || !title.trim()) {
      onNotify("Cần nhập tên buổi học.", true);
      return;
    }
    try {
      const res = upsertTeachingSession(state, actor, {
        planId: activePlan.id,
        week,
        order,
        date: sessionDate,
        title: title.trim(),
        chapterRef: chapterRef.trim(),
        periodBreakdown: {
          theory: sTheory,
          practice: sPractice,
          discussion: sDiscussion,
          selfStudy: sSelfStudy,
        },
        cloIds: selectedCloIds,
        objectives: "",
        mainContent: mainContent.trim(),
        teachingMethods: teachingMethods.trim(),
        resourceIds: [],
        preClassTasks: "",
        inClassTasks: "",
        postClassTasks: "",
        assessmentNotes: assessmentNotes.trim(),
      });
      onChangeState(res.state);
      setTitle("");
      setMainContent("");
      setOrder(sessions.length + 2);
      setWeek(sessions.length + 2);
      if (res.impactedArtifactCount > 0) {
        onNotify(
          `Đã lưu buổi học. Cảnh báo: có ${res.impactedArtifactCount} bài giảng gắn với buổi này có thể cần rà soát lại.`
        );
      } else {
        onNotify(`Đã thêm Buổi ${res.session.order} (${res.session.durationMinutes} phút).`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleSwapOrder = (index: number, dir: -1 | 1) => {
    if (!activePlan) return;
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= sessions.length) return;
    const a: TeachingSession = sessions[index];
    const b: TeachingSession = sessions[targetIdx];

    let next = upsertTeachingSession(state, actor, { ...a, order: b.order }).state;
    next = upsertTeachingSession(next, actor, { ...b, order: a.order }).state;
    onChangeState(next);
  };

  const handleAiBuildSchedule = async () => {
    if (!activeCourse || !activePlan) return;
    if (!isAiConfigured()) {
      onNotify("Chưa cấu hình Gemini API Key. Thầy/Cô có thể thêm các buổi học thủ công ngay bên dưới.", true);
      return;
    }
    setIsAiBuilding(true);
    try {
      const scheduleTemplate = state.templates.find(
        (t) => t.kind === "schedule"
      );
      const suggested = await aiSuggestTeachingSchedule({
        courseVersion: activeCourse,
        clos: courseClos,
        plan: activePlan,
        template: scheduleTemplate,
      });
      let next = state;
      for (const s of suggested) {
        next = upsertTeachingSession(next, actor, {
          planId: activePlan.id,
          week: s.week,
          order: s.order,
          date: "",
          title: s.title,
          chapterRef: s.chapterRef,
          periodBreakdown: s.periodBreakdown,
          cloIds: s.cloIds,
          objectives: s.objectives,
          mainContent: s.mainContent,
          teachingMethods: s.teachingMethods,
          resourceIds: [],
          preClassTasks: s.preClassTasks,
          inClassTasks: s.inClassTasks,
          postClassTasks: s.postClassTasks,
          assessmentNotes: s.assessmentNotes,
        }).state;
      }
      onChangeState(next);
      onNotify(`AI đã đề xuất ${suggested.length} buổi học. Vui lòng kiểm tra đối chiếu tổng tiết với đề cương.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsAiBuilding(false);
    }
  };

  const handleSaveDeviationNote = () => {
    if (!activePlan) return;
    onChangeState({
      ...state,
      teachingPlans: state.teachingPlans.map((p) =>
        p.id === activePlan.id
          ? { ...p, periodDeviationNote: deviationNote.trim(), updatedAt: Date.now() }
          : p
      ),
    });
    onNotify("Đã lưu ghi nhận ngoại lệ chênh lệch số tiết (đề cương gốc vẫn giữ nguyên).");
  };

  const handleReviewPlan = (action: "submit_review" | "approve" | "request_changes") => {
    if (!activePlan) return;
    try {
      const res = reviewTeachingPlanWorkflow(state, actor, {
        planId: activePlan.id,
        action,
        comment:
          action === "approve"
            ? "Phê duyệt lịch trình giảng dạy khớp chuẩn đầu ra."
            : "Gửi rà soát lịch trình.",
      });
      onChangeState(res.state);
      onNotify(`Cập nhật trạng thái lịch trình thành công (${action}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  if (!activeCourse) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        Hãy tạo hoặc chọn Học phần ở M02 trước khi lập Lịch trình giảng dạy.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Khởi tạo / chọn phiên bản lịch trình */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-[#1E3A8A] flex items-center gap-1.5">
              <Calendar className="w-4 h-4" />
              <span>M06 · Lịch trình Giảng dạy ({activeCourse.courseCode})</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Hệ thống kiểm tra đối chiếu số tiết với đề cương và KHÔNG tự động sửa số tiết chính thức của đề cương.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void downloadBlankTemplateFormXlsx("schedule")}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Form lịch mẫu (.xlsx)</span>
            </button>
            {activePlan && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    void downloadObeScheduleXlsx({
                      plan: activePlan,
                      sessions,
                      courseVersion: activeCourse,
                      clos: courseClos,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>XLSX</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadObeScheduleDocx({
                      plan: activePlan,
                      sessions,
                      courseVersion: activeCourse,
                      clos: courseClos,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>DOCX</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Học kỳ</label>
            <input
              type="text"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Số tuần</label>
            <input
              type="number"
              min={1}
              max={30}
              value={totalWeeks}
              onChange={(e) => setTotalWeeks(Number(e.target.value))}
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Ngày bắt đầu</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Phút / 1 tiết (cấu hình)
            </label>
            <input
              type="number"
              min={15}
              max={120}
              value={minutesPerPeriod}
              onChange={(e) => setMinutesPerPeriod(Number(e.target.value))}
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums font-semibold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tiết / buổi</label>
            <input
              type="number"
              min={1}
              max={10}
              value={periodsPerSession}
              onChange={(e) => setPeriodsPerSession(Number(e.target.value))}
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Ngày nghỉ (YYYY-MM-DD)</label>
            <input
              type="text"
              value={holidaysInput}
              onChange={(e) => setHolidaysInput(e.target.value)}
              placeholder="2026-09-02"
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => handleCreatePlan()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tạo phiên bản lịch mới</span>
                </button>
                {activePlan && (
                  <button
                    type="button"
                    onClick={() => handleCreatePlan(activePlan.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Sao chép từ v{activePlan.version}</span>
                  </button>
                )}
              </>
            )}
          </div>

          {coursePlans.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-600">Đang xem:</span>
              <select
                value={activePlan?.id || ""}
                onChange={(e) => setSelectedPlanId(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold"
              >
                {coursePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.term} · v{p.version} ({p.status}) · {p.minutesPerPeriod}p/tiết
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {activePlan && (
        <>
          {/* Đối chiếu tổng số tiết & Cảnh báo */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                <span className="font-bold text-[#1E3A8A]">Đối chiếu tiết (Lịch / Đề cương):</span>
                <span>
                  LT: <strong>{scheduledTotals.theory}</strong>/{activeCourse.periodBreakdown.theory}
                </span>
                <span>
                  TH: <strong>{scheduledTotals.practice}</strong>/{activeCourse.periodBreakdown.practice}
                </span>
                <span>
                  TL: <strong>{scheduledTotals.discussion}</strong>/{activeCourse.periodBreakdown.discussion}
                </span>
                <span>
                  Tự học: <strong>{scheduledTotals.selfStudy}</strong>/{activeCourse.periodBreakdown.selfStudy}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canEdit && (
                  <button
                    type="button"
                    disabled={isAiBuilding}
                    onClick={() => void handleAiBuildSchedule()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
                  >
                    {isAiBuilding ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    )}
                    <span>AI đề xuất lịch</span>
                  </button>
                )}
                {activePlan.status === "draft" && canEdit && (
                  <button
                    type="button"
                    onClick={() => handleReviewPlan("submit_review")}
                    className="px-2.5 py-1.5 font-semibold text-amber-950 bg-amber-300 hover:bg-amber-400 rounded-lg"
                  >
                    Gửi duyệt lịch
                  </button>
                )}
                {activePlan.status !== "approved" && canApprove && (
                  <button
                    type="button"
                    onClick={() => handleReviewPlan("approve")}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Phê duyệt lịch</span>
                  </button>
                )}
              </div>
            </div>

            {planIssues.length > 0 && (
              <div className="space-y-1.5">
                {planIssues.map((iss) => (
                  <div
                    key={iss.id}
                    className={`p-2 rounded-lg border flex items-start gap-2 ${
                      iss.severity === "error"
                        ? "bg-red-50 border-red-200 text-red-800"
                        : "bg-amber-50 border-amber-200 text-amber-900"
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      <strong>[{iss.rule}]</strong> {iss.message} — {iss.suggestion}
                    </span>
                  </div>
                ))}
                {planIssues.some((i) => i.rule === "PERIOD_MISMATCH") && canEdit && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={deviationNote}
                      onChange={(e) => setDeviationNote(e.target.value)}
                      placeholder="Ghi nhận lý do ngoại lệ chênh lệch số tiết (nếu có sự đồng ý của đơn vị)..."
                      className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleSaveDeviationNote}
                      className="px-3 py-1.5 font-semibold bg-slate-800 text-white rounded-lg"
                    >
                      Ghi ngoại lệ
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Form thêm buổi học */}
          {canEdit && (
            <form
              onSubmit={handleAddSession}
              className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs"
            >
              <div className="font-bold text-[#1E3A8A]">Thêm buổi giảng mới vào v{activePlan.version}</div>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <input
                  type="number"
                  min={1}
                  value={week}
                  onChange={(e) => setWeek(Number(e.target.value))}
                  placeholder="Tuần"
                  className="px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums"
                />
                <input
                  type="number"
                  min={1}
                  value={order}
                  onChange={(e) => setOrder(Number(e.target.value))}
                  placeholder="Buổi"
                  className="px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums"
                />
                <input
                  type="date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="px-2 py-1.5 border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={chapterRef}
                  onChange={(e) => setChapterRef(e.target.value)}
                  placeholder="Chương/Mục"
                  className="px-2 py-1.5 border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Tên buổi học *"
                  className="col-span-2 px-2 py-1.5 border border-slate-300 rounded-lg font-medium"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <label className="text-[11px]">
                  LT
                  <input
                    type="number"
                    min={0}
                    value={sTheory}
                    onChange={(e) => setSTheory(Number(e.target.value))}
                    className="w-full mt-0.5 px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
                <label className="text-[11px]">
                  TH
                  <input
                    type="number"
                    min={0}
                    value={sPractice}
                    onChange={(e) => setSPractice(Number(e.target.value))}
                    className="w-full mt-0.5 px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
                <label className="text-[11px]">
                  TL
                  <input
                    type="number"
                    min={0}
                    value={sDiscussion}
                    onChange={(e) => setSDiscussion(Number(e.target.value))}
                    className="w-full mt-0.5 px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
                <label className="text-[11px]">
                  Tự học
                  <input
                    type="number"
                    min={0}
                    value={sSelfStudy}
                    onChange={(e) => setSSelfStudy(Number(e.target.value))}
                    className="w-full mt-0.5 px-2 py-1 border border-slate-300 rounded tabular-nums"
                  />
                </label>
                <input
                  type="text"
                  value={teachingMethods}
                  onChange={(e) => setTeachingMethods(e.target.value)}
                  placeholder="Phương pháp giảng dạy"
                  className="col-span-2 self-end px-2 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-700">Gắn CLO:</span>
                {courseClos.map((c) => {
                  const checked = selectedCloIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded border cursor-pointer ${
                        checked
                          ? "bg-blue-50 border-[#1E3A8A] text-[#1E3A8A] font-semibold"
                          : "bg-white border-slate-300 text-slate-600"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedCloIds((prev) =>
                            prev.includes(c.id)
                              ? prev.filter((x) => x !== c.id)
                              : [...prev, c.id]
                          )
                        }
                        className="accent-[#1E3A8A]"
                      />
                      <span>{c.code}</span>
                    </label>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={mainContent}
                  onChange={(e) => setMainContent(e.target.value)}
                  placeholder="Nội dung chính của buổi học"
                  className="sm:col-span-2 px-2 py-1.5 border border-slate-300 rounded-lg"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={assessmentNotes}
                    onChange={(e) => setAssessmentNotes(e.target.value)}
                    placeholder="Đánh giá trong buổi"
                    className="flex-1 px-2 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg shrink-0"
                  >
                    Thêm buổi
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Bảng lịch các buổi học */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#1E3A8A] text-white">
                <tr>
                  <th className="py-2 px-2.5">Tuần/Buổi</th>
                  <th className="py-2 px-2.5">Tên buổi & Nội dung</th>
                  <th className="py-2 px-2.5">Tiết (LT/TH/TL)</th>
                  <th className="py-2 px-2.5">Thời lượng</th>
                  <th className="py-2 px-2.5">CLO</th>
                  <th className="py-2 px-2.5">Phương pháp & Đánh giá</th>
                  <th className="py-2 px-2.5 text-right">Sắp xếp / Xóa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-500">
                      Chưa có buổi học nào trong lịch trình.
                    </td>
                  </tr>
                ) : (
                  sessions.map((s, idx) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-2 px-2.5 font-bold text-[#1E3A8A] whitespace-nowrap">
                        T{s.week} · B{s.order}
                        {s.date && (
                          <div className="text-[10px] font-normal text-slate-500">
                            {s.date}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2.5">
                        <div className="font-semibold text-slate-900">{s.title}</div>
                        <div className="text-[11px] text-slate-600">{s.mainContent}</div>
                      </td>
                      <td className="py-2 px-2.5 tabular-nums whitespace-nowrap">
                        {s.periodBreakdown.theory}/{s.periodBreakdown.practice}/
                        {s.periodBreakdown.discussion} (
                        <strong>{sumClassPeriods(s.periodBreakdown)}</strong> tiết)
                      </td>
                      <td className="py-2 px-2.5 tabular-nums whitespace-nowrap">
                        {s.durationMinutes} phút
                      </td>
                      <td className="py-2 px-2.5 font-semibold text-[#1E3A8A]">
                        {s.cloIds
                          .map((id) => courseClos.find((c) => c.id === id)?.code || id)
                          .join(", ") || "-"}
                      </td>
                      <td className="py-2 px-2.5 text-[11px] text-slate-600">
                        <div>{s.teachingMethods}</div>
                        {s.assessmentNotes && (
                          <div className="text-slate-500">ĐG: {s.assessmentNotes}</div>
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-right whitespace-nowrap">
                        {canEdit && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSwapOrder(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 text-slate-500 hover:text-[#1E3A8A] disabled:opacity-30"
                              title="Chuyển lên"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSwapOrder(idx, 1)}
                              disabled={idx === sessions.length - 1}
                              className="p-1 text-slate-500 hover:text-[#1E3A8A] disabled:opacity-30"
                              title="Chuyển xuống"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onChangeState(deleteTeachingSession(state, actor, s.id))
                              }
                              className="p-1 text-slate-400 hover:text-red-600"
                              title="Xóa buổi"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
