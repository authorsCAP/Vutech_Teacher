import React, { useMemo, useState } from "react";
import {
  Archive,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  Presentation,
} from "lucide-react";
import {
  buildObeExportFileName,
  downloadObeArtifactDocx,
  downloadObeCourseBundleZip,
  downloadObeMatrixXlsx,
  downloadObeScheduleDocx,
  downloadObeScheduleXlsx,
  downloadObeSlidesPptx,
  downloadQuestionBankXlsx,
} from "../../obe/exporters";
import { canAccessArtifact, canPerform } from "../../obe/permissions";
import type { ObeActor, ObeStudioState } from "../../obe/types";

interface ObeExportTabProps {
  state: ObeStudioState;
  actor: ObeActor;
  selectedCourseVersionId: string;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const ObeExportTab: React.FC<ObeExportTabProps> = ({
  state,
  actor,
  selectedCourseVersionId,
  onNotify,
}) => {
  const canExportTeacher = canPerform(actor, "export_teacher_bundle");
  const [audience, setAudience] = useState<"teacher" | "student">(
    canExportTeacher ? "teacher" : "student"
  );
  const [fontSizePt, setFontSizePt] = useState(13);
  const [includeMatrix, setIncludeMatrix] = useState(true);
  const [includeSchedule, setIncludeSchedule] = useState(true);
  const [includeQuestionBank, setIncludeQuestionBank] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const effectiveAudience: "teacher" | "student" = canExportTeacher
    ? audience
    : "student";

  const activeCourse =
    state.courseVersions.find((c) => c.id === selectedCourseVersionId) ||
    state.courseVersions[0] ||
    null;

  const activePv = activeCourse
    ? state.programVersions.find((v) => v.id === activeCourse.programVersionId)
    : undefined;

  const plos = activeCourse
    ? state.programOutcomes.filter(
        (p) => p.programVersionId === activeCourse.programVersionId
      )
    : [];
  const clos = activeCourse
    ? state.courseOutcomes.filter((c) => c.courseVersionId === activeCourse.id)
    : [];
  const activePlan = activeCourse
    ? state.teachingPlans.find((p) => p.courseVersionId === activeCourse.id)
    : undefined;
  const sessions = activePlan
    ? state.teachingSessions.filter((s) => s.planId === activePlan.id)
    : [];

  const visibleArtifacts = useMemo(() => {
    if (!activeCourse) return [];
    return state.artifacts.filter((art) => {
      if (art.courseVersionId !== activeCourse.id) return false;
      const rev = state.revisions.find((r) => r.id === art.currentRevisionId);
      if (effectiveAudience === "student") {
        return art.publishedToStudents && rev?.status === "approved";
      }
      return canAccessArtifact(actor, art, rev);
    });
  }, [state.artifacts, state.revisions, activeCourse, effectiveAudience, actor]);

  const courseBank = activeCourse
    ? state.assessmentBank.filter((q) => q.courseVersionId === activeCourse.id)
    : [];

  const handleExportZip = async () => {
    if (!activeCourse) return;
    setIsExporting(true);
    try {
      const name = await downloadObeCourseBundleZip({
        programVersion: activePv,
        courseVersion: activeCourse,
        plos,
        clos,
        mappings: state.outcomeMappings,
        plan: activePlan,
        sessions,
        artifacts: visibleArtifacts,
        revisions: state.revisions,
        templates: state.templates,
        assessmentBank: courseBank,
        audience: effectiveAudience,
        includeMatrix: effectiveAudience === "teacher" && includeMatrix,
        includeSchedule,
        includeQuestionBank,
        fontSizePt,
      });
      onNotify(`Đã đóng gói và tải bộ hồ sơ ZIP kèm manifest.json: ${name}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsExporting(false);
    }
  };

  if (!activeCourse) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        Hãy chọn Học phần (M02) để xuất bộ hồ sơ giảng dạy.
      </div>
    );
  }

  const sampleZipName = buildObeExportFileName({
    courseCode: activeCourse.courseCode,
    docTypeSlug: "BOHOSO_OBE",
    version: activeCourse.version,
    audience: effectiveAudience,
    ext: "zip",
  });

  return (
    <div className="space-y-4 text-xs">
      {/* Cấu hình Xuất & Đóng gói ZIP */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
              M09 · Xuất Bộ Hồ sơ Giảng dạy ({activeCourse.courseCode} — {activeCourse.courseName})
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Định dạng chuẩn có thể chỉnh sửa trực tiếp (DOCX Times New Roman, PPTX, XLSX) và gói ZIP kèm <code className="font-mono">manifest.json</code>.
            </p>
          </div>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleExportZip()}
            className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-50 rounded-lg"
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Archive className="w-4 h-4 text-amber-300" />
            )}
            <span>Xuất toàn bộ gói ZIP + Manifest</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
          <div className="space-y-1.5">
            <div className="font-bold text-slate-800">Đối tượng phát hành</div>
            <div className="flex gap-2">
              {canExportTeacher && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="obe_audience"
                    checked={effectiveAudience === "teacher"}
                    onChange={() => setAudience("teacher")}
                    className="accent-[#1E3A8A]"
                  />
                  <span>Bản Giảng viên (đầy đủ)</span>
                </label>
              )}
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="obe_audience"
                  checked={effectiveAudience === "student"}
                  onChange={() => setAudience("student")}
                  className="accent-emerald-700"
                />
                <span>Bản Sinh viên (ẩn đáp án & bản nháp)</span>
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-bold text-slate-800">Cỡ chữ DOCX (Times New Roman)</div>
            <select
              value={fontSizePt}
              onChange={(e) => setFontSizePt(Number(e.target.value))}
              className="px-2.5 py-1 bg-white border border-slate-300 rounded"
            >
              {[11, 12, 13, 14].map((pt) => (
                <option key={pt} value={pt}>
                  {pt} pt
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <div className="font-bold text-slate-800">Thành phần kèm trong ZIP</div>
            <div className="flex flex-wrap gap-2">
              {effectiveAudience === "teacher" && (
                <label className="inline-flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={includeMatrix}
                    onChange={(e) => setIncludeMatrix(e.target.checked)}
                    className="accent-[#1E3A8A]"
                  />
                  <span>Ma trận XLSX</span>
                </label>
              )}
              <label className="inline-flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={includeSchedule}
                  onChange={(e) => setIncludeSchedule(e.target.checked)}
                  className="accent-[#1E3A8A]"
                />
                <span>Lịch trình</span>
              </label>
              <label className="inline-flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={includeQuestionBank}
                  onChange={(e) => setIncludeQuestionBank(e.target.checked)}
                  className="accent-[#1E3A8A]"
                />
                <span>Ngân hàng câu hỏi</span>
              </label>
            </div>
          </div>
        </div>

        <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg text-[11px] text-slate-700 flex items-start gap-2">
          <Info className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div>
              <strong>Quy tắc tên file chuẩn:</strong>{" "}
              <code className="font-mono text-[#1E3A8A]">{sampleZipName}</code> (Hồ sơ chưa duyệt sẽ có nhãn <strong>[BẢN NHÁP — CHƯA PHÊ DUYỆT]</strong> ở đầu trang).
            </div>
            <div>
              <strong>Ghi chú định dạng PDF:</strong> Để bảo toàn 100% nội dung có thể chỉnh sửa và không xuất toàn bộ thành ảnh, phân hệ OBE ưu tiên xuất <strong>DOCX / PPTX / XLSX chuẩn Unicode tiếng Việt</strong> (có thể lưu sang PDF trực tiếp từ Word/LibreOffice khi cần bản in cứng).
            </div>
          </div>
        </div>
      </div>

      {/* Xuất lẻ các tài liệu quản lý học phần */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {effectiveAudience === "teacher" && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                <span>Ma trận Chuẩn đầu ra</span>
              </div>
              <div className="text-[11px] text-slate-500">3 sheet: PLO–CLO, Buổi học, Đánh giá</div>
            </div>
            <button
              type="button"
              onClick={() =>
                void downloadObeMatrixXlsx({
                  courseVersion: activeCourse,
                  plos,
                  clos,
                  mappings: state.outcomeMappings,
                  sessions,
                  assessmentBank: courseBank,
                })
              }
              className="px-2.5 py-1.5 font-semibold text-white bg-[#1E3A8A] rounded-lg shrink-0"
            >
              XLSX
            </button>
          </div>
        )}

        {activePlan && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#1E3A8A]" />
                <span>Lịch trình Giảng dạy</span>
              </div>
              <div className="text-[11px] text-slate-500">
                {activePlan.term} · {sessions.length} buổi
              </div>
            </div>
            <div className="flex gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  void downloadObeScheduleXlsx({
                    plan: activePlan,
                    sessions,
                    courseVersion: activeCourse,
                    clos,
                  })
                }
                className="px-2.5 py-1.5 font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 rounded-lg"
              >
                XLSX
              </button>
              <button
                type="button"
                onClick={() =>
                  void downloadObeScheduleDocx({
                    plan: activePlan,
                    sessions,
                    courseVersion: activeCourse,
                    clos,
                  })
                }
                className="px-2.5 py-1.5 font-semibold text-white bg-[#1E3A8A] rounded-lg"
              >
                DOCX
              </button>
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-2">
          <div>
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4 text-amber-600" />
              <span>Ngân hàng câu hỏi</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {courseBank.length} câu ({effectiveAudience === "student" ? "ẩn đáp án" : "đủ đáp án/rubric"})
            </div>
          </div>
          <button
            type="button"
            disabled={courseBank.length === 0}
            onClick={() =>
              void downloadQuestionBankXlsx({
                items: courseBank,
                clos,
                courseVersion: activeCourse,
                audience: effectiveAudience,
              })
            }
            className="px-2.5 py-1.5 font-semibold text-white bg-[#1E3A8A] disabled:opacity-40 rounded-lg shrink-0"
          >
            XLSX
          </button>
        </div>
      </div>

      {/* Xuất lẻ từng hồ sơ buổi học */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="font-bold text-[#1E3A8A]">
          Xuất từng hồ sơ giảng dạy ({visibleArtifacts.length} hồ sơ khả dụng cho{" "}
          {effectiveAudience === "student" ? "Sinh viên" : "Giảng viên"})
        </div>

        {visibleArtifacts.length === 0 ? (
          <p className="text-slate-500 py-4 text-center">
            {effectiveAudience === "student"
              ? "Chưa có hồ sơ nào được phê duyệt và phát hành cho Sinh viên."
              : "Chưa có hồ sơ nào được tạo cho học phần này."}
          </p>
        ) : (
          <div className="space-y-2">
            {visibleArtifacts.map((art) => {
              const rev = state.revisions.find((r) => r.id === art.currentRevisionId);
              if (!rev) return null;
              const sess = art.sessionId
                ? sessions.find((s) => s.id === art.sessionId)
                : undefined;
              const tpl = art.templateId
                ? state.templates.find((t) => t.id === art.templateId)
                : undefined;
              return (
                <div
                  key={art.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-slate-900">{art.title}</div>
                    <div className="text-[11px] text-slate-500">
                      v{rev.version} · Trạng thái:{" "}
                      <strong>{rev.status === "approved" ? "Đã phê duyệt" : "Bản nháp"}</strong>
                      {sess ? ` · Tuần ${sess.week}, Buổi ${sess.order}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void downloadObeArtifactDocx({
                          artifact: art,
                          revision: rev,
                          courseVersion: activeCourse,
                          clos,
                          session: sess,
                          template: tpl,
                          audience: effectiveAudience,
                          fontSizePt,
                        }).then((f) => onNotify(`Đã tải ${f}`))
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Tải DOCX</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadObeSlidesPptx({
                          artifact: art,
                          revision: rev,
                          courseVersion: activeCourse,
                          session: sess,
                          audience: effectiveAudience,
                        }).then((f) => onNotify(`Đã tải ${f}`))
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                    >
                      <Presentation className="w-3.5 h-3.5" />
                      <span>Tải PPTX</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
