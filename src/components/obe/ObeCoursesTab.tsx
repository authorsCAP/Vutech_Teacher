import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { aiExtractCourseSyllabus, isAiConfigured } from "../../obe/aiService";
import { downloadBlankTemplateFormDocx } from "../../obe/exporters";
import {
  heuristicExtractCourseFromText,
  parseObeDocumentFile,
} from "../../obe/fileParsers";
import { canPerform } from "../../obe/permissions";
import {
  createCourseVersion,
  deleteCourseOutcome,
  updateCourseVersion,
  upsertCourseOutcome,
} from "../../obe/repository";
import type {
  AssessmentWeight,
  ObeActor,
  ObeStudioState,
} from "../../obe/types";
import { validateAssessmentWeights } from "../../obe/validation";

interface ObeCoursesTabProps {
  state: ObeStudioState;
  actor: ObeActor;
  selectedCourseVersionId: string;
  onSelectCourseVersionId: (id: string) => void;
  onChangeState: (next: ObeStudioState) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const ObeCoursesTab: React.FC<ObeCoursesTabProps> = ({
  state,
  actor,
  selectedCourseVersionId,
  onSelectCourseVersionId,
  onChangeState,
  onNotify,
}) => {
  const canEdit = canPerform(actor, "manage_courses");
  const tplM4 = state.templates.find((t) => t.kind === "syllabus_m4");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [programVersionId, setProgramVersionId] = useState(
    () => state.programVersions[0]?.id || ""
  );
  const [courseCode, setCourseCode] = useState("");
  const [courseName, setCourseName] = useState("");
  const [faculty, setFaculty] = useState(actor.orgUnit);
  const [versionLabel, setVersionLabel] = useState("v1.0");
  const [credits, setCredits] = useState(3);
  const [theory, setTheory] = useState(30);
  const [practice, setPractice] = useState(15);
  const [discussion, setDiscussion] = useState(0);
  const [selfStudy, setSelfStudy] = useState(0);
  const [prerequisitesText, setPrerequisitesText] = useState("");
  const [chaptersText, setChaptersText] = useState("");
  const [rawSyllabus, setRawSyllabus] = useState("");
  const [syllabusFileName, setSyllabusFileName] = useState("");
  const [isParsing, setIsParsing] = useState(false);

  // CLO form
  const [cloCode, setCloCode] = useState("");
  const [cloDesc, setCloDesc] = useState("");
  const [cloBloom, setCloBloom] = useState("Vận dụng");
  const [cloEvidence, setCloEvidence] = useState("");

  // Trọng số đánh giá form
  const [weightName, setWeightName] = useState("");
  const [weightMethod, setWeightMethod] = useState("");
  const [weightPercent, setWeightPercent] = useState(20);
  const [weightClos, setWeightClos] = useState("");

  const activeCourse =
    state.courseVersions.find((c) => c.id === selectedCourseVersionId) ||
    state.courseVersions[0] ||
    null;

  const activeClos = useMemo(
    () =>
      activeCourse
        ? state.courseOutcomes.filter((c) => c.courseVersionId === activeCourse.id)
        : [],
    [state.courseOutcomes, activeCourse]
  );

  const weightIssues = useMemo(
    () =>
      activeCourse
        ? validateAssessmentWeights(activeCourse.id, activeCourse.assessmentWeights)
        : [],
    [activeCourse]
  );

  const totalWeightPct = activeCourse
    ? activeCourse.assessmentWeights.reduce((sum, w) => sum + (Number(w.percent) || 0), 0)
    : 0;

  const handleUploadSyllabus = async (file: File) => {
    setIsParsing(true);
    try {
      const parsed = await parseObeDocumentFile(file);
      setRawSyllabus(parsed.rawText);
      setSyllabusFileName(parsed.fileName);
      const quick = heuristicExtractCourseFromText(parsed.rawText, parsed.fileName);
      if (quick.chapters.length > 0) {
        setChaptersText(quick.chapters.join("\n"));
      }
      onNotify(
        `Đã đọc tệp Mẫu 4 (${parsed.fileName}). Tìm nhanh ${quick.clos.length} CLO và ${quick.chapters.length} chương.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsParsing(false);
    }
  };

  const handleAiParseSyllabus = async () => {
    if (!rawSyllabus.trim()) {
      onNotify("Hãy tải tệp Mẫu 4 hoặc dán nội dung Đề cương chi tiết trước.", true);
      return;
    }
    if (!isAiConfigured()) {
      onNotify(
        "Chưa cấu hình Gemini API Key — bạn vẫn có thể nhập thông tin học phần & CLO thủ công đầy đủ.",
        true
      );
      return;
    }
    setIsParsing(true);
    try {
      const res = await aiExtractCourseSyllabus(rawSyllabus, syllabusFileName);
      if (res.courseCode) setCourseCode(res.courseCode);
      if (res.courseName) setCourseName(res.courseName);
      if (res.credits) setCredits(res.credits);
      if (res.periodBreakdown) {
        setTheory(res.periodBreakdown.theory || 0);
        setPractice(res.periodBreakdown.practice || 0);
        setDiscussion(res.periodBreakdown.discussion || 0);
        setSelfStudy(res.periodBreakdown.selfStudy || 0);
      }
      if (res.prerequisites.length > 0) {
        setPrerequisitesText(res.prerequisites.join(", "));
      }
      if (res.chapters.length > 0) {
        setChaptersText(res.chapters.join("\n"));
      }

      // Nếu đã chọn 1 học phần đang mở, tự động nạp CLO gợi ý (verified = false để giảng viên duyệt)
      if (activeCourse && res.clos.length > 0) {
        let next = state;
        for (const c of res.clos) {
          try {
            const added = upsertCourseOutcome(next, actor, {
              courseVersionId: activeCourse.id,
              code: c.code,
              description: c.description,
              bloomLevel: c.bloomLevel,
              expectedEvidence: c.expectedEvidence,
              sourceRef: {
                sourceId: activeCourse.id,
                fileName: syllabusFileName || "Đề cương Mẫu 4",
                pageOrSection: c.pageOrSection || undefined,
              },
              origin: "ai_suggested",
              verified: false,
            });
            next = added.state;
          } catch {
            // Bỏ qua nếu trùng mã
          }
        }
        onChangeState(next);
      }

      const missingNote =
        res.missingFields.length > 0
          ? ` Các trường chưa tìm thấy (cần bổ sung tay): ${res.missingFields.join(", ")}.`
          : "";
      onNotify(`AI đã phân tích đề cương thành công.${missingNote}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsParsing(false);
    }
  };

  const handleCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    const targetPv = programVersionId || state.programVersions[0]?.id || "";
    try {
      const res = createCourseVersion(state, actor, {
        programVersionId: targetPv,
        courseCode,
        courseName,
        faculty,
        version: versionLabel,
        credits: Number(credits) || 0,
        periodBreakdown: {
          theory: Number(theory) || 0,
          practice: Number(practice) || 0,
          discussion: Number(discussion) || 0,
          selfStudy: Number(selfStudy) || 0,
        },
        prerequisites: prerequisitesText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        objectives: [],
        chapters: chaptersText
          .split(/\n+/)
          .map((s) => s.trim())
          .filter(Boolean),
        assessmentWeights: [],
        sourceFileName: syllabusFileName || undefined,
        sourceRawText: rawSyllabus || undefined,
      });

      let next = res.state;
      // Nếu có văn bản Mẫu 4, trích nhanh các dòng CLO bằng regex
      if (rawSyllabus.trim()) {
        const quick = heuristicExtractCourseFromText(rawSyllabus, syllabusFileName);
        for (const c of quick.clos) {
          try {
            const added = upsertCourseOutcome(next, actor, {
              courseVersionId: res.courseVersion.id,
              code: c.code,
              description: c.description,
              bloomLevel: c.bloomLevel,
              expectedEvidence: c.expectedEvidence,
              sourceRef: c.sourceRef,
              origin: "extracted",
              verified: false,
            });
            next = added.state;
          } catch {
            // skip dup
          }
        }
      }

      onChangeState(next);
      onSelectCourseVersionId(res.courseVersion.id);
      setCourseCode("");
      setCourseName("");
      onNotify(`Đã tạo đề cương học phần ${res.courseVersion.courseCode} (${res.courseVersion.version}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleAddClo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    try {
      const res = upsertCourseOutcome(state, actor, {
        courseVersionId: activeCourse.id,
        code: cloCode,
        description: cloDesc,
        bloomLevel: cloBloom,
        expectedEvidence: cloEvidence,
        sourceRef: {
          sourceId: activeCourse.id,
          fileName: activeCourse.sourceFileName || "Nhập thủ công",
        },
        origin: "manual",
        verified: true,
      });
      onChangeState(res.state);
      setCloCode("");
      setCloDesc("");
      setCloEvidence("");
      onNotify(`Đã lưu ${res.clo.code}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleToggleVerifyClo = (cloId: string) => {
    const target = activeClos.find((c) => c.id === cloId);
    if (!target || !activeCourse) return;
    try {
      const res = upsertCourseOutcome(state, actor, {
        id: target.id,
        courseVersionId: activeCourse.id,
        code: target.code,
        description: target.description,
        bloomLevel: target.bloomLevel,
        expectedEvidence: target.expectedEvidence,
        sourceRef: target.sourceRef,
        origin: target.origin,
        verified: !target.verified,
      });
      onChangeState(res.state);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleAddAssessmentWeight = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || !weightName.trim()) return;
    const item: AssessmentWeight = {
      id: `aw_${Date.now().toString(36)}`,
      name: weightName.trim(),
      method: weightMethod.trim() || "Bài kiểm tra",
      percent: Number(weightPercent) || 0,
      cloCodes: weightClos
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    };
    const next = updateCourseVersion(state, actor, activeCourse.id, {
      assessmentWeights: [...activeCourse.assessmentWeights, item],
    });
    onChangeState(next);
    setWeightName("");
    setWeightMethod("");
    setWeightClos("");
  };

  const handleRemoveWeight = (id: string) => {
    if (!activeCourse) return;
    const next = updateCourseVersion(state, actor, activeCourse.id, {
      assessmentWeights: activeCourse.assessmentWeights.filter((w) => w.id !== id),
    });
    onChangeState(next);
  };

  return (
    <div className="space-y-5">
      {/* Form tạo Học phần mới + Upload Mẫu 4 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
            M02 · Thêm Phiên bản Học phần & Đề cương (Mẫu 4)
          </h3>
          <form onSubmit={handleCreateCourse} className="space-y-2.5 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Liên kết phiên bản CTĐT *
              </label>
              <select
                value={programVersionId || state.programVersions[0]?.id || ""}
                onChange={(e) => setProgramVersionId(e.target.value)}
                disabled={!canEdit}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
              >
                {state.programVersions.length === 0 && (
                  <option value="">-- Tạo CTĐT ở M01 trước --</option>
                )}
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

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mã HP *</label>
                <input
                  type="text"
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="KTPM101"
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phiên bản</label>
                <input
                  type="text"
                  value={versionLabel}
                  onChange={(e) => setVersionLabel(e.target.value)}
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tín chỉ</label>
                <input
                  type="number"
                  min={0}
                  max={12}
                  value={credits}
                  onChange={(e) => setCredits(Number(e.target.value))}
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên học phần *</label>
                <input
                  type="text"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="Kiểm thử phần mềm"
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Khoa</label>
                <input
                  type="text"
                  value={faculty}
                  onChange={(e) => setFaculty(e.target.value)}
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tiết LT</label>
                <input
                  type="number"
                  min={0}
                  value={theory}
                  onChange={(e) => setTheory(Number(e.target.value))}
                  disabled={!canEdit}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tiết TH</label>
                <input
                  type="number"
                  min={0}
                  value={practice}
                  onChange={(e) => setPractice(Number(e.target.value))}
                  disabled={!canEdit}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Thảo luận</label>
                <input
                  type="number"
                  min={0}
                  value={discussion}
                  onChange={(e) => setDiscussion(Number(e.target.value))}
                  disabled={!canEdit}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tự học</label>
                <input
                  type="number"
                  min={0}
                  value={selfStudy}
                  onChange={(e) => setSelfStudy(Number(e.target.value))}
                  disabled={!canEdit}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Học phần tiên quyết (ngăn cách dấu phẩy)
              </label>
              <input
                type="text"
                value={prerequisitesText}
                onChange={(e) => setPrerequisitesText(e.target.value)}
                placeholder="VD: Nhập môn Lập trình, Công nghệ phần mềm"
                disabled={!canEdit}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Danh mục Chương / Mục (mỗi dòng 1 chương)
              </label>
              <textarea
                rows={3}
                value={chaptersText}
                onChange={(e) => setChaptersText(e.target.value)}
                placeholder="Chương 1: ...\nChương 2: ..."
                disabled={!canEdit}
                className="w-full p-2 border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={!canEdit}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tạo phiên bản học phần</span>
            </button>
          </form>
        </div>

        {/* Upload Đề cương Mẫu 4 */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
                Trích xuất Đề cương chi tiết (Mẫu 4)
              </h3>
              <p className="text-[11px] text-slate-500">
                Thiếu dữ liệu sẽ được đánh dấu cần bổ sung; hệ thống không tự bịa số tiết hoặc trọng số.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {tplM4 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      void downloadBlankTemplateFormDocx(tplM4).then((f) =>
                        onNotify(`Đã tải form Mẫu 4 chuẩn (.docx): ${f}`)
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Form Mẫu 4</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => {
                      setSyllabusFileName("Mau4_DeCuong_ThamKhao.txt");
                      setRawSyllabus(tplM4.content);
                      onNotify("Đã chèn khung Mẫu 4 chuẩn vào ô Đề cương.");
                    }}
                    className="px-2.5 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                  >
                    Chèn khung
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={!canEdit || isParsing}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg"
              >
                {isParsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>Tải Mẫu 4</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.txt,.md"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadSyllabus(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                disabled={!canEdit || isParsing || !rawSyllabus.trim()}
                onClick={() => void handleAiParseSyllabus()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>AI Trích xuất</span>
              </button>
            </div>
          </div>

          <textarea
            rows={12}
            value={rawSyllabus}
            onChange={(e) => setRawSyllabus(e.target.value)}
            placeholder="Dán nội dung Đề cương chi tiết học phần tại đây để tự điền vào biểu mẫu bên trái và trích xuất CLO..."
            className="w-full p-2.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {/* Quản lý Học phần đang chọn: CLO & Trọng số đánh giá */}
      {activeCourse && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#1E3A8A]">Học phần đang chỉnh sửa:</span>
              <select
                value={activeCourse.id}
                onChange={(e) => onSelectCourseVersionId(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-semibold"
              >
                {state.courseVersions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.courseCode} — {c.courseName} ({c.version})
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-600 tabular-nums">
                {activeCourse.credits} TC · LT {activeCourse.periodBreakdown.theory} / TH{" "}
                {activeCourse.periodBreakdown.practice} / TL {activeCourse.periodBreakdown.discussion} / Tự học{" "}
                {activeCourse.periodBreakdown.selfStudy}
              </span>
            </div>

            {activeCourse.missingFields.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-amber-100 text-amber-900 rounded-lg">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Cần bổ sung: {activeCourse.missingFields.join(", ")}</span>
              </span>
            )}
          </div>

          {/* Danh sách CLO */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide">
              1. Danh sách Chuẩn đầu ra Học phần (CLO) — {activeClos.length} CLO
            </h4>

            {canEdit && (
              <form
                onSubmit={handleAddClo}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
              >
                <input
                  type="text"
                  value={cloCode}
                  onChange={(e) => setCloCode(e.target.value)}
                  placeholder="Mã CLO (VD: CLO1)"
                  className="sm:col-span-2 px-2 py-1.5 bg-white border border-slate-300 rounded font-semibold"
                />
                <input
                  type="text"
                  value={cloDesc}
                  onChange={(e) => setCloDesc(e.target.value)}
                  placeholder="Nội dung nguyên văn CLO..."
                  className="sm:col-span-4 px-2 py-1.5 bg-white border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={cloBloom}
                  onChange={(e) => setCloBloom(e.target.value)}
                  placeholder="Mức Bloom (Hiểu/Vận dụng...)"
                  className="sm:col-span-2 px-2 py-1.5 bg-white border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={cloEvidence}
                  onChange={(e) => setCloEvidence(e.target.value)}
                  placeholder="Minh chứng dự kiến..."
                  className="sm:col-span-3 px-2 py-1.5 bg-white border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="sm:col-span-1 px-2.5 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded"
                >
                  Thêm
                </button>
              </form>
            )}

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="py-2 px-3">Mã CLO</th>
                    <th className="py-2 px-3">Nội dung nguyên văn</th>
                    <th className="py-2 px-3">Bloom</th>
                    <th className="py-2 px-3">Minh chứng dự kiến</th>
                    <th className="py-2 px-3">Nguồn / Duyệt</th>
                    <th className="py-2 px-3 text-right">Xóa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeClos.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-5 text-center text-slate-500">
                        Chưa có CLO nào. Hãy thêm thủ công hoặc dùng AI trích xuất từ đề cương.
                      </td>
                    </tr>
                  ) : (
                    activeClos.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-bold text-[#1E3A8A] whitespace-nowrap">
                          {c.code} <span className="text-[10px] font-normal text-slate-400">v{c.version}</span>
                        </td>
                        <td className="py-2 px-3 text-slate-800">{c.description}</td>
                        <td className="py-2 px-3 whitespace-nowrap">{c.bloomLevel || "-"}</td>
                        <td className="py-2 px-3 text-slate-600">{c.expectedEvidence || "-"}</td>
                        <td className="py-2 px-3 whitespace-nowrap space-x-1.5">
                          <span className="px-1.5 py-0.5 text-[10px] rounded bg-slate-100 border border-slate-200">
                            {c.origin === "ai_suggested"
                              ? "AI gợi ý"
                              : c.origin === "extracted"
                                ? "Trích xuất"
                                : "Thủ công"}
                          </span>
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => handleToggleVerifyClo(c.id)}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded ${
                              c.verified
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{c.verified ? "Đã xác nhận" : "Chưa xác nhận"}</span>
                          </button>
                        </td>
                        <td className="py-2 px-3 text-right">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() =>
                                onChangeState(deleteCourseOutcome(state, actor, c.id))
                              }
                              className="p-1 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bảng trọng số đánh giá = 100% */}
          <div className="space-y-3 pt-3 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide">
                2. Bảng trọng số đánh giá học phần (Tổng phải bằng 100%)
              </h4>
              <span
                className={`text-xs font-bold tabular-nums px-2 py-0.5 rounded ${
                  totalWeightPct === 100
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-900"
                }`}
              >
                Tổng hiện tại: {totalWeightPct}%
              </span>
            </div>

            {weightIssues.map((iss) => (
              <div
                key={iss.id}
                className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900"
              >
                ⚠ {iss.message} — {iss.suggestion}
              </div>
            ))}

            {canEdit && (
              <form
                onSubmit={handleAddAssessmentWeight}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
              >
                <input
                  type="text"
                  value={weightName}
                  onChange={(e) => setWeightName(e.target.value)}
                  placeholder="Thành phần (VD: Giữa kỳ)"
                  className="sm:col-span-3 px-2 py-1.5 bg-white border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={weightMethod}
                  onChange={(e) => setWeightMethod(e.target.value)}
                  placeholder="Hình thức (Thực hành / Trắc nghiệm)"
                  className="sm:col-span-3 px-2 py-1.5 bg-white border border-slate-300 rounded"
                />
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={weightPercent}
                  onChange={(e) => setWeightPercent(Number(e.target.value))}
                  placeholder="%"
                  className="sm:col-span-2 px-2 py-1.5 bg-white border border-slate-300 rounded tabular-nums"
                />
                <input
                  type="text"
                  value={weightClos}
                  onChange={(e) => setWeightClos(e.target.value)}
                  placeholder="CLO (VD: CLO1, CLO2)"
                  className="sm:col-span-3 px-2 py-1.5 bg-white border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="sm:col-span-1 px-2 py-1.5 font-semibold text-white bg-[#1E3A8A] rounded"
                >
                  Thêm
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              {activeCourse.assessmentWeights.map((w) => (
                <div
                  key={w.id}
                  className="p-2.5 bg-white border border-slate-200 rounded-lg flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {w.name} ({w.percent}%)
                    </div>
                    <div className="text-[11px] text-slate-600">{w.method}</div>
                    <div className="text-[11px] text-[#1E3A8A] font-medium mt-0.5">
                      CLO: {w.cloCodes.join(", ") || "-"}
                    </div>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleRemoveWeight(w.id)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
