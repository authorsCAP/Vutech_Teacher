import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  Filter,
  Loader2,
  Sparkles,
} from "lucide-react";
import { aiSuggestPloCloMappings, isAiConfigured } from "../../obe/aiService";
import { downloadObeMatrixXlsx } from "../../obe/exporters";
import { canPerform } from "../../obe/permissions";
import { upsertOutcomeMapping } from "../../obe/repository";
import type { ObeActor, ObeStudioState, OutcomeMapping } from "../../obe/types";
import { computeCloCoverage } from "../../obe/validation";

interface ObeMatrixTabProps {
  state: ObeStudioState;
  actor: ObeActor;
  selectedCourseVersionId: string;
  onChangeState: (next: ObeStudioState) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const ObeMatrixTab: React.FC<ObeMatrixTabProps> = ({
  state,
  actor,
  selectedCourseVersionId,
  onChangeState,
  onNotify,
}) => {
  const canEdit = canPerform(actor, "manage_courses");
  const [subView, setSubView] = useState<"plo_clo" | "clo_session" | "clo_assessment">(
    "plo_clo"
  );
  const [onlyUnmapped, setOnlyUnmapped] = useState(false);
  const [editingCell, setEditingCell] = useState<{
    cloId: string;
    ploId: string;
  } | null>(null);
  const [cellLevel, setCellLevel] = useState("");
  const [cellNote, setCellNote] = useState("");
  const [cellEvidence, setCellEvidence] = useState("");
  const [cellApprove, setCellApprove] = useState(false);
  const [isSuggesting, setIsSuggesting] = useState(false);

  const activeCourse =
    state.courseVersions.find((c) => c.id === selectedCourseVersionId) ||
    state.courseVersions[0] ||
    null;

  const activePv = activeCourse
    ? state.programVersions.find((v) => v.id === activeCourse.programVersionId) || null
    : null;

  const plos = useMemo(
    () =>
      activeCourse
        ? state.programOutcomes.filter(
            (p) => p.programVersionId === activeCourse.programVersionId
          )
        : [],
    [state.programOutcomes, activeCourse]
  );

  const clos = useMemo(
    () =>
      activeCourse
        ? state.courseOutcomes.filter((c) => c.courseVersionId === activeCourse.id)
        : [],
    [state.courseOutcomes, activeCourse]
  );

  const courseMappings = useMemo(
    () =>
      activeCourse
        ? state.outcomeMappings.filter((m) => m.courseVersionId === activeCourse.id)
        : [],
    [state.outcomeMappings, activeCourse]
  );

  const activePlan = activeCourse
    ? state.teachingPlans.find((p) => p.courseVersionId === activeCourse.id) || null
    : null;

  const sessions = useMemo(
    () =>
      activePlan
        ? state.teachingSessions
            .filter((s) => s.planId === activePlan.id)
            .sort((a, b) => a.week - b.week || a.order - b.order)
        : [],
    [state.teachingSessions, activePlan]
  );

  const courseBank = useMemo(
    () =>
      activeCourse
        ? state.assessmentBank.filter((q) => q.courseVersionId === activeCourse.id)
        : [],
    [state.assessmentBank, activeCourse]
  );

  const coverage = useMemo(() => {
    if (!activeCourse) return null;
    return computeCloCoverage({
      courseVersionId: activeCourse.id,
      clos,
      mappings: courseMappings,
      sessions,
      artifacts: state.artifacts.filter((a) => a.courseVersionId === activeCourse.id),
      revisions: state.revisions,
      assessmentBank: courseBank,
    });
  }, [activeCourse, clos, courseMappings, sessions, state.artifacts, state.revisions, courseBank]);

  const mappingScale = activePv?.mappingScale || "IRM";
  const levelOptions =
    mappingScale === "IRM" ? ["", "I", "R", "M"] : ["", "1", "2", "3"];

  const visibleClos = useMemo(() => {
    if (!onlyUnmapped) return clos;
    return clos.filter(
      (c) => !courseMappings.some((m) => m.cloId === c.id && m.level.trim())
    );
  }, [clos, courseMappings, onlyUnmapped]);

  const getCellMapping = (cloId: string, ploId: string): OutcomeMapping | undefined =>
    courseMappings.find((m) => m.cloId === cloId && m.ploId === ploId);

  const openCellEditor = (cloId: string, ploId: string) => {
    const existing = getCellMapping(cloId, ploId);
    setEditingCell({ cloId, ploId });
    setCellLevel(existing?.level || levelOptions[1]);
    setCellNote(existing?.note || "");
    setCellEvidence(existing?.evidence || "");
    setCellApprove(existing?.approvalStatus === "approved");
  };

  const handleSaveCell = () => {
    if (!activeCourse || !editingCell) return;
    try {
      const next = upsertOutcomeMapping(state, actor, {
        courseVersionId: activeCourse.id,
        cloId: editingCell.cloId,
        ploId: editingCell.ploId,
        level: cellLevel,
        note: cellNote,
        evidence: cellEvidence,
        origin: "manual",
        approvalStatus: cellApprove ? "approved" : "draft",
      });
      onChangeState(next);
      setEditingCell(null);
      onNotify("Đã cập nhật ô ma trận PLO–CLO.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleAiSuggest = async () => {
    if (!activeCourse || plos.length === 0 || clos.length === 0) {
      onNotify("Cần có đủ PLO (M01) và CLO (M02) trước khi AI gợi ý ma trận.", true);
      return;
    }
    if (!isAiConfigured()) {
      onNotify("Chưa kết nối Gemini API Key. Thầy/Cô có thể nhấp trực tiếp từng ô để chọn mức thủ công.", true);
      return;
    }
    setIsSuggesting(true);
    try {
      const suggestions = await aiSuggestPloCloMappings({
        plos,
        clos,
        mappingScale,
        existingMappings: courseMappings,
      });
      let next = state;
      let applied = 0;
      for (const s of suggestions) {
        next = upsertOutcomeMapping(next, actor, {
          courseVersionId: activeCourse.id,
          cloId: s.cloId,
          ploId: s.ploId,
          level: s.level,
          note: s.note,
          evidence: s.evidence,
          origin: "ai_suggested",
          approvalStatus: "draft",
        });
        applied += 1;
      }
      onChangeState(next);
      onNotify(
        `AI đã gợi ý ${applied} liên kết (các ô đã duyệt chính thức được giữ nguyên không bị ghi đè).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsSuggesting(false);
    }
  };

  const handleExportXlsx = async () => {
    if (!activeCourse) return;
    try {
      const name = await downloadObeMatrixXlsx({
        courseVersion: activeCourse,
        plos,
        clos,
        mappings: courseMappings,
        sessions,
        assessmentBank: courseBank,
      });
      onNotify(`Đã xuất ma trận chuẩn đầu ra: ${name}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  if (!activeCourse) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        Hãy tạo hoặc chọn Học phần ở M02 để cấu hình Ma trận chuẩn đầu ra.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
              M03 · Ma trận Chuẩn đầu ra ({activeCourse.courseCode} — {activeCourse.courseName})
            </h3>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Thang mức CTĐT: <strong>{mappingScale}</strong>. Lưu ý: PLO không map ở riêng học phần này không nhất thiết là lỗi (có thể đáp ứng ở học phần khác).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                type="button"
                disabled={isSuggesting}
                onClick={() => void handleAiSuggest()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
              >
                {isSuggesting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                )}
                <span>AI gợi ý liên kết (giữ nguyên ô đã duyệt)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleExportXlsx()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất XLSX (3 sheet)</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { k: "plo_clo", l: "1. Ma trận PLO – CLO" },
                { k: "clo_session", l: "2. CLO – Buổi học / Chương" },
                { k: "clo_assessment", l: "3. CLO – Đánh giá / Rubric" },
              ] as const
            ).map((t) => (
              <button
                key={t.k}
                type="button"
                onClick={() => setSubView(t.k)}
                className={`px-3 py-1 rounded-md font-medium transition-colors ${
                  subView === t.k
                    ? "bg-white text-[#1E3A8A] font-semibold shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.l}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <input
              type="checkbox"
              checked={onlyUnmapped}
              onChange={(e) => setOnlyUnmapped(e.target.checked)}
              className="accent-[#1E3A8A]"
            />
            <span>Chỉ hiện CLO chưa liên kết PLO</span>
          </label>
        </div>

        {/* Ghi chú phân biệt độ bao phủ thiết kế vs kết quả SV */}
        {coverage && (
          <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Độ bao phủ thiết kế:</strong> Dạy học{" "}
              <strong className="text-[#1E3A8A]">
                {coverage.teachingCoveragePct === null ? "N/A" : `${coverage.teachingCoveragePct}%`}
              </strong>{" "}
              · Đánh giá{" "}
              <strong className="text-emerald-700">
                {coverage.assessmentCoveragePct === null ? "N/A" : `${coverage.assessmentCoveragePct}%`}
              </strong>
            </span>
            <span className="italic text-slate-500">{coverage.note}</span>
          </div>
        )}
      </div>

      {/* Subview 1: Ma trận tương tác CLO x PLO */}
      {subView === "plo_clo" && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#1E3A8A] text-white">
                <tr>
                  <th className="py-2.5 px-3 min-w-[220px]">CLO \ PLO</th>
                  {plos.map((p) => (
                    <th key={p.id} className="py-2.5 px-3 text-center min-w-[90px]" title={p.description}>
                      <div>{p.code}</div>
                      <div className="text-[10px] font-normal text-blue-200 truncate max-w-[110px]">
                        {p.description}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleClos.length === 0 ? (
                  <tr>
                    <td colSpan={plos.length + 1} className="py-6 text-center text-slate-500">
                      Không có CLO nào khớp điều kiện lọc.
                    </td>
                  </tr>
                ) : (
                  visibleClos.map((clo) => (
                    <tr key={clo.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 border-r border-slate-200">
                        <div className="font-bold text-[#1E3A8A]">{clo.code}</div>
                        <div className="text-[11px] text-slate-600 line-clamp-2">
                          {clo.description}
                        </div>
                      </td>
                      {plos.map((plo) => {
                        const cell = getCellMapping(clo.id, plo.id);
                        return (
                          <td key={plo.id} className="p-1.5 text-center border-r border-slate-100">
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() => openCellEditor(clo.id, plo.id)}
                              className={`w-full py-2 px-1 rounded-lg border text-xs font-bold transition-colors ${
                                cell
                                  ? cell.approvalStatus === "approved"
                                    ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                                    : "bg-amber-50 border-amber-300 text-amber-900"
                                  : "bg-white border-dashed border-slate-300 text-slate-400 hover:border-[#1E3A8A]"
                              }`}
                            >
                              {cell ? (
                                <div className="flex flex-col items-center">
                                  <span>{cell.level}</span>
                                  <span className="text-[9px] font-normal">
                                    {cell.approvalStatus === "approved"
                                      ? "Đã duyệt"
                                      : cell.origin === "ai_suggested"
                                        ? "AI gợi ý"
                                        : "Nháp"}
                                  </span>
                                </div>
                              ) : (
                                "+"
                              )}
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

          {editingCell && (
            <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-3 text-xs">
              <div className="font-bold text-[#1E3A8A]">
                Chỉnh sửa liên kết:{" "}
                {clos.find((c) => c.id === editingCell.cloId)?.code} →{" "}
                {plos.find((p) => p.id === editingCell.ploId)?.code}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Mức đóng góp ({mappingScale})
                  </label>
                  <select
                    value={cellLevel}
                    onChange={(e) => setCellLevel(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold"
                  >
                    {levelOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt || "(Bỏ liên kết)"}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ghi chú đóng góp</label>
                  <input
                    type="text"
                    value={cellNote}
                    onChange={(e) => setCellNote(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Minh chứng</label>
                  <input
                    type="text"
                    value={cellEvidence}
                    onChange={(e) => setCellEvidence(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <label className="inline-flex items-center gap-1.5 pb-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cellApprove}
                      onChange={(e) => setCellApprove(e.target.checked)}
                      className="accent-emerald-700"
                    />
                    <span className="font-semibold text-emerald-800">Duyệt chính thức</span>
                  </label>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="px-3 py-1.5 text-slate-600 hover:text-slate-900"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={handleSaveCell}
                  className="inline-flex items-center gap-1 px-4 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Lưu ô ma trận</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Subview 2: Ma trận CLO x Buổi học */}
      {subView === "clo_session" && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="py-2 px-3">CLO</th>
                {sessions.map((s) => (
                  <th key={s.id} className="py-2 px-2 text-center" title={s.title}>
                    T{s.week}-B{s.order}
                  </th>
                ))}
                <th className="py-2 px-3 text-center">Tổng buổi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {clos.map((clo) => {
                const count = sessions.filter((s) => s.cloIds.includes(clo.id)).length;
                return (
                  <tr key={clo.id}>
                    <td className="py-2 px-3 font-bold text-[#1E3A8A]">{clo.code}</td>
                    {sessions.map((s) => (
                      <td key={s.id} className="py-2 px-2 text-center">
                        {s.cloIds.includes(clo.id) ? (
                          <span className="inline-block w-5 h-5 leading-5 rounded bg-emerald-100 text-emerald-800 font-bold">
                            ✓
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    ))}
                    <td
                      className={`py-2 px-3 text-center font-bold tabular-nums ${
                        count === 0 ? "text-amber-700" : "text-emerald-700"
                      }`}
                    >
                      {count}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Subview 3: Ma trận CLO x Đánh giá */}
      {subView === "clo_assessment" && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="py-2 px-3">CLO</th>
                <th className="py-2 px-3">Trọng số đề cương gắn CLO</th>
                <th className="py-2 px-3">Câu hỏi trong Ngân hàng & Hồ sơ</th>
                <th className="py-2 px-3">Trạng thái bao phủ đánh giá</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {clos.map((clo) => {
                const weights = activeCourse.assessmentWeights.filter((w) =>
                  w.cloCodes.includes(clo.code)
                );
                const bankCount = courseBank.filter((q) => q.cloId === clo.id).length;
                const artifactCount = state.artifacts
                  .filter((a) => a.courseVersionId === activeCourse.id)
                  .reduce((acc, a) => {
                    const rev = state.revisions.find((r) => r.id === a.currentRevisionId);
                    return (
                      acc +
                      (rev?.structuredContent.assessments.filter((q) => q.cloId === clo.id)
                        .length || 0)
                    );
                  }, 0);
                const totalItems = bankCount + artifactCount;
                return (
                  <tr key={clo.id}>
                    <td className="py-2.5 px-3 font-bold text-[#1E3A8A]">{clo.code}</td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {weights.length > 0
                        ? weights.map((w) => `${w.name} (${w.percent}%)`).join(", ")
                        : "Chưa gắn trọng số"}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums font-semibold">
                      {totalItems} câu hỏi/bài đánh giá
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          totalItems > 0
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {totalItems > 0 ? "Đã có bài đánh giá" : "Thiếu hoạt động đánh giá"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
