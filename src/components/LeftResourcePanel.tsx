import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Layers,
  Loader2,
  PencilLine,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { downloadBlankTemplateFormDocx } from "../obe/exporters";
import { createDefaultReferenceTemplates } from "../obe/storage";
import type { TemplateKind } from "../obe/types";
import type {
  CourseItem,
  PloMatrixData,
  VutechTemplateData,
} from "../types/vutech";
import { extractTextFromUploadedFile } from "../utils/fileReader";

const VUTECH_FACULTIES = [
  "Khoa Công nghệ Thông tin",
  "Khoa Điện",
  "Khoa Điện tử",
  "Khoa Cơ khí Chế tạo",
  "Khoa Cơ khí Động lực",
  "Khoa Kinh tế",
  "Khoa Sư phạm Kỹ thuật",
  "Khoa Lý luận Chính trị",
  "Khoa Ngoại ngữ",
  "Khoa Giáo dục Đại cương",
];

interface LeftResourcePanelProps {
  ploData: PloMatrixData | null;
  templateData: VutechTemplateData | null;
  courses: CourseItem[];
  selectedCourseId: string;
  lessonTitle: string;
  sourceText: string;
  sourceFileName?: string;
  lecturerNote: string;
  requestedTier?: { tier: 1 | 2 | 3; nonce: number } | null;
  isDesigningTemplate: boolean;
  isAddingCourse: boolean;
  isPipelineRunning: boolean;
  onSavePlo: (rawText: string, fileName?: string) => Promise<void>;
  onUploadTemplate: (content: string, fileName?: string) => void;
  onDesignTemplateWithAI: () => Promise<void>;
  onUpdateTemplateText: (content: string) => void;
  onUpdateTemplateInstructions: (aiInstructions: string) => void;
  onOpenTemplateModal: (kind?: TemplateKind) => void;
  onAddCourse: (payload: {
    id?: string;
    name: string;
    code: string;
    credits: number;
    faculty: string;
    syllabusText: string;
    syllabusFileName?: string;
  }) => Promise<void>;
  onDeleteCourse: (courseId: string) => void;
  onSelectCourseId: (courseId: string) => void;
  onLessonTitleChange: (val: string) => void;
  onSourceChange: (text: string, fileName?: string) => void;
  onLecturerNoteChange: (val: string) => void;
  onLaunchAgents: () => void;
  onNotifyError: (message: string) => void;
}

export const LeftResourcePanel: React.FC<LeftResourcePanelProps> = ({
  ploData,
  templateData,
  courses,
  selectedCourseId,
  lessonTitle,
  sourceText,
  sourceFileName,
  lecturerNote,
  requestedTier,
  isDesigningTemplate,
  isAddingCourse,
  isPipelineRunning,
  onSavePlo,
  onUploadTemplate,
  onDesignTemplateWithAI,
  onUpdateTemplateText,
  onUpdateTemplateInstructions,
  onOpenTemplateModal,
  onAddCourse,
  onDeleteCourse,
  onSelectCourseId,
  onLessonTitleChange,
  onSourceChange,
  onLecturerNoteChange,
  onLaunchAgents,
  onNotifyError,
}) => {
  const defaultForms = useMemo(() => createDefaultReferenceTemplates("vutech"), []);
  const m3Template = defaultForms.find((t) => t.kind === "program_m3");
  const m4Template = defaultForms.find((t) => t.kind === "syllabus_m4");
  const lpDefaultTemplate = defaultForms.find((t) => t.kind === "lesson_plan");

  const [openTier, setOpenTier] = useState<1 | 2 | 3>(1);
  const [ploDraft, setPloDraft] = useState(ploData?.rawText || "");
  const [ploFileDraft, setPloFileDraft] = useState<string | undefined>(ploData?.fileName);
  const [isSavingPlo, setIsSavingPlo] = useState(false);
  const [showTemplatePreview, setShowTemplatePreview] = useState(false);

  const [showCourseForm, setShowCourseForm] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | undefined>(undefined);
  const [courseName, setCourseName] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [courseCredits, setCourseCredits] = useState(3);
  const [courseFaculty, setCourseFaculty] = useState(VUTECH_FACULTIES[0]);
  const [syllabusText, setSyllabusText] = useState("");
  const [syllabusFileName, setSyllabusFileName] = useState<string | undefined>();

  const [readingFileTarget, setReadingFileTarget] = useState<string | null>(null);

  const ploFileRef = useRef<HTMLInputElement | null>(null);
  const templateFileRef = useRef<HTMLInputElement | null>(null);
  const syllabusFileRef = useRef<HTMLInputElement | null>(null);
  const sourceFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (requestedTier) setOpenTier(requestedTier.tier);
  }, [requestedTier]);

  useEffect(() => {
    if (ploData?.rawText && !ploDraft) setPloDraft(ploData.rawText);
    if (ploData?.fileName && !ploFileDraft) setPloFileDraft(ploData.fileName);
  }, [ploData, ploDraft, ploFileDraft]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || null;

  const handleFileRead = async (
    file: File,
    target: "plo" | "template" | "syllabus" | "source"
  ) => {
    setReadingFileTarget(target);
    try {
      const text = await extractTextFromUploadedFile(file);
      if (target === "plo") {
        setPloDraft(text);
        setPloFileDraft(file.name);
      } else if (target === "template") {
        onUploadTemplate(text, file.name);
      } else if (target === "syllabus") {
        setSyllabusText(text);
        setSyllabusFileName(file.name);
      } else if (target === "source") {
        onSourceChange(text, file.name);
      }
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : String(err));
    } finally {
      setReadingFileTarget(null);
    }
  };

  const handleSavePloClick = async () => {
    const clean = ploDraft.trim();
    if (!clean) {
      onNotifyError("Vui lòng tải tệp hoặc dán nội dung Mẫu 3 (PLO).");
      return;
    }
    setIsSavingPlo(true);
    try {
      await onSavePlo(clean, ploFileDraft);
    } finally {
      setIsSavingPlo(false);
    }
  };

  const handleCreateCourseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseName.trim() || !courseCode.trim() || !syllabusText.trim()) {
      onNotifyError("Vui lòng nhập Mã môn, Tên môn và Đề cương (Mẫu 4).");
      return;
    }
    try {
      await onAddCourse({
        id: editingCourseId,
        name: courseName.trim(),
        code: courseCode.trim().toUpperCase(),
        credits: Math.max(1, Number(courseCredits) || 2),
        faculty: courseFaculty,
        syllabusText: syllabusText.trim(),
        syllabusFileName,
      });
      setEditingCourseId(undefined);
      setCourseName("");
      setCourseCode("");
      setCourseCredits(3);
      setSyllabusText("");
      setSyllabusFileName(undefined);
      setShowCourseForm(false);
      setOpenTier(3);
    } catch {
      // Handled by parent
    }
  };

  const handleStartEditCourse = (c: CourseItem) => {
    setEditingCourseId(c.id);
    setCourseCode(c.code);
    setCourseName(c.name);
    setCourseCredits(c.credits);
    setCourseFaculty(c.faculty || VUTECH_FACULTIES[0]);
    setSyllabusText(c.syllabusText);
    setSyllabusFileName(c.syllabusFileName);
    setShowCourseForm(true);
  };

  return (
    <aside
      aria-label="Quản lý tài nguyên 3 tầng"
      className="w-full lg:w-[340px] xl:w-[365px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col overflow-y-auto"
    >
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#1E3A8A]" />
          <h2 className="font-display text-sm font-bold text-slate-900">
            Tài nguyên 3 Tầng
          </h2>
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          {courses.length} môn
        </span>
      </div>

      {/* TẦNG 1: MẪU 3 (PLO) & MẪU BÀI GIẢNG */}
      <section className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => setOpenTier(openTier === 1 ? 3 : 1)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50"
        >
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#1E3A8A] flex items-center gap-1.5">
              <span>Tầng 1: Mẫu 3 (PLO) & Mẫu bài giảng</span>
              {ploData && (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              )}
            </div>
          </div>
          {openTier === 1 ? (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openTier === 1 && (
          <div className="px-4 pb-4 space-y-3">
            {/* 1A: Mẫu 3 (PLO) */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  1. CTĐT – Mẫu 3 (PLO)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => ploFileRef.current?.click()}
                    disabled={readingFileTarget === "plo"}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded"
                  >
                    {readingFileTarget === "plo" ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Upload className="w-3 h-3" />
                    )}
                    <span>Tải lên</span>
                  </button>
                  {m3Template && (
                    <button
                      type="button"
                      onClick={() => void downloadBlankTemplateFormDocx(m3Template)}
                      title="Tải form trắng Mẫu 3 (.docx)"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded"
                    >
                      <Download className="w-3 h-3" />
                      <span>Mẫu 3</span>
                    </button>
                  )}
                </div>
                <input
                  ref={ploFileRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileRead(f, "plo");
                    e.target.value = "";
                  }}
                />
              </div>

              <textarea
                rows={3}
                value={ploDraft}
                onChange={(e) => setPloDraft(e.target.value)}
                placeholder="Dán hoặc tải lên danh sách PLO (Mẫu 3)..."
                className="w-full p-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  {ploData ? `${ploData.ploItems.length} PLO đã lưu` : "Chưa lưu"}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSavePloClick()}
                  disabled={isSavingPlo || !ploDraft.trim()}
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-md"
                >
                  {isSavingPlo && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>Lưu PLO</span>
                </button>
              </div>
            </div>

            {/* 1B: Mẫu bài giảng & Lời mô tả cho AI */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  2. Mẫu bài giảng & Mô tả AI
                </span>
                <button
                  type="button"
                  onClick={() => onOpenTemplateModal("lesson_plan")}
                  className="text-[11px] font-semibold text-[#1E3A8A] hover:underline"
                >
                  Tất cả mẫu →
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => templateFileRef.current?.click()}
                  disabled={readingFileTarget === "template" || isDesigningTemplate}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md"
                >
                  {readingFileTarget === "template" ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Upload className="w-3 h-3" />
                  )}
                  <span>Tải mẫu lên</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onDesignTemplateWithAI()}
                  disabled={isDesigningTemplate}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-50 rounded-md"
                >
                  {isDesigningTemplate ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3 text-amber-300" />
                  )}
                  <span>AI tạo mẫu</span>
                </button>
                <input
                  ref={templateFileRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileRead(f, "template");
                    e.target.value = "";
                  }}
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Mô tả cho AI làm theo:
                </label>
                <textarea
                  rows={3}
                  value={
                    templateData?.aiInstructions ??
                    lpDefaultTemplate?.aiInstructions ??
                    ""
                  }
                  onChange={(e) => onUpdateTemplateInstructions(e.target.value)}
                  placeholder="Ghi ngắn quy tắc văn phong, bố cục, cách gắn CLO/PLO để AI chạy ổn định..."
                  className="w-full p-2 text-xs bg-white border border-slate-300 rounded-md text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                />
              </div>

              {templateData && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowTemplatePreview(!showTemplatePreview)}
                    className="text-[11px] text-slate-500 hover:text-[#1E3A8A]"
                  >
                    {showTemplatePreview ? "Ẩn khung mẫu" : "Xem / sửa khung mẫu"}
                  </button>
                  {showTemplatePreview && (
                    <textarea
                      rows={4}
                      value={templateData.content}
                      onChange={(e) => onUpdateTemplateText(e.target.value)}
                      className="w-full mt-1.5 p-2 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* TẦNG 2: HỌC PHẦN – MẪU 4 (CLO) */}
      <section className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => setOpenTier(openTier === 2 ? 3 : 2)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50"
        >
          <div className="text-xs font-bold text-[#1E3A8A] flex items-center gap-1.5">
            <span>Tầng 2: Học phần – Mẫu 4 (CLO)</span>
            {courses.length > 0 && (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            )}
          </div>
          {openTier === 2 ? (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openTier === 2 && (
          <div className="px-4 pb-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                {courses.length} học phần
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditingCourseId(undefined);
                  setShowCourseForm(!showCourseForm);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-md"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm môn</span>
              </button>
            </div>

            {showCourseForm && (
              <form
                onSubmit={(e) => void handleCreateCourseSubmit(e)}
                className="p-3 bg-blue-50/60 border border-blue-200 rounded-lg space-y-2"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={courseCode}
                    onChange={(e) => setCourseCode(e.target.value)}
                    placeholder="Mã môn (VD: CNTT301) *"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  />
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={courseCredits}
                    onChange={(e) => setCourseCredits(Number(e.target.value))}
                    placeholder="Tín chỉ"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md tabular-nums"
                  />
                </div>

                <input
                  type="text"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="Tên học phần *"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                />

                <select
                  value={courseFaculty}
                  onChange={(e) => setCourseFaculty(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {VUTECH_FACULTIES.map((fac) => (
                    <option key={fac} value={fac}>
                      {fac}
                    </option>
                  ))}
                </select>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11px] font-medium text-slate-700">
                      Đề cương – Mẫu 4 *
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => syllabusFileRef.current?.click()}
                        disabled={readingFileTarget === "syllabus"}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded"
                      >
                        {readingFileTarget === "syllabus" ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Upload className="w-3 h-3" />
                        )}
                        <span>Tải lên</span>
                      </button>
                      {m4Template && (
                        <button
                          type="button"
                          onClick={() =>
                            void downloadBlankTemplateFormDocx(m4Template)
                          }
                          title="Tải form trắng Mẫu 4 (.docx)"
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-[#1E3A8A] bg-white border border-blue-200 hover:bg-blue-50 rounded"
                        >
                          <Download className="w-3 h-3" />
                          <span>Mẫu 4</span>
                        </button>
                      )}
                    </div>
                    <input
                      ref={syllabusFileRef}
                      type="file"
                      accept=".pdf,.docx,.txt,.md"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFileRead(f, "syllabus");
                        e.target.value = "";
                      }}
                    />
                  </div>
                  {syllabusFileName && (
                    <div className="text-[11px] text-slate-500 truncate">
                      {syllabusFileName}
                    </div>
                  )}
                  <textarea
                    rows={3}
                    value={syllabusText}
                    onChange={(e) => setSyllabusText(e.target.value)}
                    placeholder="Dán nội dung Đề cương Mẫu 4 (CLO & các chương)..."
                    className="w-full p-2 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCourseForm(false);
                      setEditingCourseId(undefined);
                    }}
                    className="px-2.5 py-1 text-xs text-slate-600"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isAddingCourse}
                    className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-50 rounded-md"
                  >
                    {isAddingCourse && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>{editingCourseId ? "Cập nhật" : "Lưu môn"}</span>
                  </button>
                </div>
              </form>
            )}

            {courses.length === 0 ? (
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500">
                Chưa có học phần. Bấm <strong>Thêm môn</strong> để nạp Mẫu 4.
              </div>
            ) : (
              <div className="space-y-1.5">
                {courses.map((c) => {
                  const isSelected = c.id === selectedCourseId;
                  return (
                    <div
                      key={c.id}
                      className={`p-2.5 rounded-lg border flex items-start justify-between gap-2 transition-colors ${
                        isSelected
                          ? "bg-blue-50/70 border-[#1E3A8A]"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCourseId(c.id);
                          setOpenTier(3);
                        }}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="text-xs font-bold text-[#1E3A8A] truncate">
                          {c.code} · {c.name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {c.credits} TC · {c.clos.length} CLO · {c.chapters.length} chương
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditCourse(c)}
                          title="Sửa môn học"
                          className="p-1 text-slate-400 hover:text-[#1E3A8A] rounded"
                        >
                          <PencilLine className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCourse(c.id)}
                          title="Xóa môn học"
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* TẦNG 3: SOẠN BÀI GIẢNG */}
      <section className="flex-1">
        <button
          type="button"
          onClick={() => setOpenTier(3)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50"
        >
          <div className="text-xs font-bold text-[#1E3A8A]">
            Tầng 3: Soạn bài giảng
          </div>
          {openTier === 3 ? (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openTier === 3 && (
          <div className="px-4 pb-5 space-y-2.5">
            <select
              aria-label="Chọn Học phần"
              value={selectedCourseId}
              onChange={(e) => onSelectCourseId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="">-- Chọn học phần (Tầng 2) --</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>

            {selectedCourse && selectedCourse.chapters.length > 0 && (
              <select
                aria-label="Chọn nhanh chương"
                value={
                  selectedCourse.chapters.includes(lessonTitle) ? lessonTitle : ""
                }
                onChange={(e) => {
                  if (e.target.value) onLessonTitleChange(e.target.value);
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg"
              >
                <option value="">-- Chọn nhanh chương từ Mẫu 4 --</option>
                {selectedCourse.chapters.map((ch, idx) => (
                  <option key={idx} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            )}

            <input
              type="text"
              value={lessonTitle}
              onChange={(e) => onLessonTitleChange(e.target.value)}
              placeholder="Tên bài / chương cần soạn *"
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">
                  Giáo trình / Tài liệu nguồn *
                </span>
                <button
                  type="button"
                  onClick={() => sourceFileRef.current?.click()}
                  disabled={readingFileTarget === "source"}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded"
                >
                  {readingFileTarget === "source" ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <FileText className="w-3 h-3" />
                  )}
                  <span>Tải file</span>
                </button>
                <input
                  ref={sourceFileRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileRead(f, "source");
                    e.target.value = "";
                  }}
                />
              </div>
              {sourceFileName && (
                <div className="text-[11px] text-slate-500 truncate">
                  {sourceFileName}
                </div>
              )}
              <textarea
                rows={4}
                value={sourceText}
                onChange={(e) => onSourceChange(e.target.value, sourceFileName)}
                placeholder="Tải file hoặc dán nội dung giáo trình..."
                className="w-full p-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <input
              type="text"
              value={lecturerNote}
              onChange={(e) => onLecturerNoteChange(e.target.value)}
              placeholder="Ghi chú thêm cho AI (tùy chọn)..."
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
            />

            {/* Nhắc ngắn nếu thiếu Tầng 1/2 */}
            {(!ploData || !selectedCourse) && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-amber-800">
                {!ploData && (
                  <button
                    type="button"
                    onClick={() => setOpenTier(1)}
                    className="underline font-semibold"
                  >
                    + Nạp Mẫu 3 (PLO)
                  </button>
                )}
                {!selectedCourse && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenTier(2);
                      if (courses.length === 0) setShowCourseForm(true);
                    }}
                    className="underline font-semibold"
                  >
                    + Thêm Mẫu 4 (Môn học)
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onLaunchAgents}
              disabled={isPipelineRunning}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-50 rounded-lg shadow-xs"
            >
              {isPipelineRunning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current text-amber-300" />
              )}
              <span>
                {isPipelineRunning ? "Đang chạy 6 AI Agents..." : "Khởi chạy 6 AI Agents"}
              </span>
            </button>
          </div>
        )}
      </section>
    </aside>
  );
};
