import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCheck2,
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
  requestedTier?: { tier: 1 | 2 | 3; openForm?: boolean; nonce: number } | null;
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
  const [openTier, setOpenTier] = useState<1 | 2 | 3>(1);
  const [isSavingPlo, setIsSavingPlo] = useState(false);
  const [showPloContent, setShowPloContent] = useState(false);
  const [showTemplatePreview, setShowTemplatePreview] = useState(false);

  const [showCourseForm, setShowCourseForm] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | undefined>(undefined);
  const [courseName, setCourseName] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [courseCredits, setCourseCredits] = useState(3);
  const [courseFaculty, setCourseFaculty] = useState(VUTECH_FACULTIES[0]);
  const [syllabusText, setSyllabusText] = useState("");
  const [syllabusFileName, setSyllabusFileName] = useState<string | undefined>();
  const [showSyllabusPreview, setShowSyllabusPreview] = useState(false);

  const [readingFileTarget, setReadingFileTarget] = useState<string | null>(null);

  const ploFileRef = useRef<HTMLInputElement | null>(null);
  const templateFileRef = useRef<HTMLInputElement | null>(null);
  const syllabusFileRef = useRef<HTMLInputElement | null>(null);
  const sourceFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (requestedTier) {
      setOpenTier(requestedTier.tier);
      if (requestedTier.tier === 2 && requestedTier.openForm) {
        setEditingCourseId(undefined);
        setShowCourseForm(true);
      }
    }
  }, [requestedTier]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || null;
  const hasUploadedMau3 = Boolean(ploData?.rawText?.trim());
  const hasUploadedMau4 = Boolean(selectedCourse?.syllabusText?.trim());

  const handleFileRead = async (
    file: File,
    target: "plo" | "template" | "syllabus" | "source"
  ) => {
    setReadingFileTarget(target);
    try {
      const text = await extractTextFromUploadedFile(file);
      if (target === "plo") {
        setIsSavingPlo(true);
        try {
          await onSavePlo(text, file.name);
        } finally {
          setIsSavingPlo(false);
        }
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

  const handleCreateCourseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseCode.trim() || !courseName.trim()) {
      onNotifyError("Vui lòng nhập Mã môn và Tên học phần.");
      return;
    }
    if (!syllabusText.trim() || (!editingCourseId && !syllabusFileName)) {
      onNotifyError("Bắt buộc tải lên tệp Đề cương học phần – Mẫu 4 (.pdf, .docx, .txt).");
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
      setShowSyllabusPreview(false);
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
    setShowSyllabusPreview(false);
    setShowCourseForm(true);
  };

  const inputClass =
    "w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-blue-500/20";
  const textareaClass =
    "w-full p-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 leading-relaxed focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-blue-500/20";

  return (
    <aside
      aria-label="Quản lý tài nguyên 3 tầng"
      className="w-full lg:w-[375px] xl:w-[400px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col overflow-y-auto"
    >
      <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#1E3A8A]" />
          <h2 className="font-display text-[15px] font-bold text-slate-900">
            Tài nguyên 3 Tầng
          </h2>
        </div>
        <span className="text-xs font-medium text-slate-500 tabular-nums">
          {courses.length} môn học
        </span>
      </div>

      {/* TẦNG 1: BẮT BUỘC TẢI LÊN MẪU 3 (PLO) & MẪU BÀI GIẢNG */}
      <section className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => setOpenTier(openTier === 1 ? 3 : 1)}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors"
        >
          <div className="text-sm font-bold text-[#1E3A8A] flex items-center gap-2">
            <span>1. Mẫu 3 (PLO) &amp; Mẫu bài giảng</span>
            {hasUploadedMau3 ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <span className="px-2 py-0.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md">
                Bắt buộc
              </span>
            )}
          </div>
          {openTier === 1 ? (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openTier === 1 && (
          <div className="px-4 pb-4 space-y-4">
            {/* 1A: Tải lên Mẫu 3 (Bắt buộc) */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-bold text-slate-900">
                  CTĐT – Mẫu 3 (PLO)
                </span>
                {hasUploadedMau3 ? (
                  <span className="px-2 py-0.5 text-xs font-semibold text-emerald-800 bg-emerald-100 rounded-md">
                    ✓ {ploData?.ploItems.length || 0} PLO
                  </span>
                ) : (
                  <span className="px-2 py-0.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md">
                    Bắt buộc tải lên
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => ploFileRef.current?.click()}
                disabled={readingFileTarget === "plo" || isSavingPlo}
                className={`w-full h-10 inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold rounded-lg transition-colors ${
                  hasUploadedMau3
                    ? "text-[#1E3A8A] bg-white border border-blue-300 hover:bg-blue-50"
                    : "text-white bg-[#1E3A8A] hover:bg-blue-900"
                } disabled:opacity-50`}
              >
                {readingFileTarget === "plo" || isSavingPlo ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>
                  {readingFileTarget === "plo"
                    ? "Đang đọc tệp Mẫu 3..."
                    : isSavingPlo
                      ? "Đang trích xuất PLO..."
                      : hasUploadedMau3
                        ? "Tải lại tệp Mẫu 3 khác"
                        : "Tải lên tệp Mẫu 3 (.pdf, .docx)"}
                </span>
              </button>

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

              {hasUploadedMau3 && ploData && (
                <div className="p-2.5 bg-emerald-50/80 border border-emerald-200 rounded-lg space-y-1.5">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-emerald-900">
                    <FileCheck2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="truncate">
                      {ploData.fileName || "Đã lưu dữ liệu Mẫu 3"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPloContent(!showPloContent)}
                    className="text-xs font-medium text-[#1E3A8A] hover:underline"
                  >
                    {showPloContent
                      ? "Ẩn nội dung đã đọc"
                      : `Xem ${ploData.ploItems.length} PLO đã trích xuất`}
                  </button>
                  {showPloContent && (
                    <ul className="pt-1 space-y-1 text-xs text-slate-700 max-h-40 overflow-y-auto">
                      {ploData.ploItems.map((p, idx) => (
                        <li key={idx}>
                          <strong className="text-[#1E3A8A]">{p.code}:</strong>{" "}
                          {p.description}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* 1B: Mẫu bài giảng & Mô tả cho AI */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-bold text-slate-900">
                  Mẫu bài giảng &amp; Mô tả AI
                </span>
                <button
                  type="button"
                  onClick={() => onOpenTemplateModal("lesson_plan")}
                  className="text-[13px] font-semibold text-[#1E3A8A] hover:underline"
                >
                  Kho mẫu →
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => templateFileRef.current?.click()}
                  disabled={readingFileTarget === "template" || isDesigningTemplate}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-[13px] font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
                >
                  {readingFileTarget === "template" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>Tải mẫu lên</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onDesignTemplateWithAI()}
                  disabled={isDesigningTemplate}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-[13px] font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-50 rounded-lg"
                >
                  {isDesigningTemplate ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-amber-300" />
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

              <div className="space-y-1.5">
                <label
                  htmlFor="tier1-ai-instructions"
                  className="block text-[13px] font-semibold text-slate-700"
                >
                  Mô tả cho AI làm theo
                </label>
                <textarea
                  id="tier1-ai-instructions"
                  rows={3}
                  value={templateData?.aiInstructions || ""}
                  onChange={(e) => onUpdateTemplateInstructions(e.target.value)}
                  placeholder="Nhập yêu cầu riêng cho AI (bố cục, văn phong, cách gắn CLO/PLO...). Để trống sẽ dùng quy tắc chuẩn."
                  className={textareaClass}
                />
              </div>

              {templateData && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowTemplatePreview(!showTemplatePreview)}
                    className="text-[13px] font-medium text-slate-600 hover:text-[#1E3A8A]"
                  >
                    {showTemplatePreview ? "Ẩn khung mẫu" : "Xem / sửa khung mẫu"}
                  </button>
                  {showTemplatePreview && (
                    <textarea
                      rows={5}
                      value={templateData.content}
                      onChange={(e) => onUpdateTemplateText(e.target.value)}
                      placeholder="Khung cấu trúc mẫu bài giảng..."
                      className={`${textareaClass} mt-2`}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* TẦNG 2: BẮT BUỘC TẢI LÊN MẪU 4 (ĐỀ CƯƠNG HỌC PHẦN - CLO) */}
      <section className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => setOpenTier(openTier === 2 ? 3 : 2)}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors"
        >
          <div className="text-sm font-bold text-[#1E3A8A] flex items-center gap-2">
            <span>2. Học phần – Mẫu 4 (CLO)</span>
            {courses.length > 0 ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <span className="px-2 py-0.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md">
                Bắt buộc
              </span>
            )}
          </div>
          {openTier === 2 ? (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openTier === 2 && (
          <div className="px-4 pb-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] text-slate-600">
                Danh sách ({courses.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditingCourseId(undefined);
                  setShowCourseForm(!showCourseForm);
                }}
                className="h-9 inline-flex items-center gap-1.5 px-3 text-[13px] font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm môn (Mẫu 4)</span>
              </button>
            </div>

            {showCourseForm && (
              <form
                onSubmit={(e) => void handleCreateCourseSubmit(e)}
                className="p-3.5 bg-blue-50/60 border border-blue-200 rounded-xl space-y-3"
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={courseCode}
                    onChange={(e) => setCourseCode(e.target.value)}
                    placeholder="Mã môn (VD: CNTT301)"
                    className={inputClass}
                  />
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={courseCredits}
                    onChange={(e) => setCourseCredits(Number(e.target.value))}
                    placeholder="Số tín chỉ"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>

                <input
                  type="text"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="Tên học phần"
                  className={inputClass}
                />

                <select
                  value={courseFaculty}
                  onChange={(e) => setCourseFaculty(e.target.value)}
                  className={inputClass}
                >
                  {VUTECH_FACULTIES.map((fac) => (
                    <option key={fac} value={fac}>
                      {fac}
                    </option>
                  ))}
                </select>

                {/* Tải tệp Mẫu 4 bắt buộc */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-slate-800">
                      Tệp Đề cương – Mẫu 4
                    </span>
                    <span className="px-2 py-0.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md">
                      Bắt buộc
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => syllabusFileRef.current?.click()}
                    disabled={readingFileTarget === "syllabus"}
                    className={`w-full h-10 inline-flex items-center justify-center gap-2 px-3 text-sm font-semibold rounded-lg transition-colors ${
                      syllabusFileName
                        ? "text-[#1E3A8A] bg-white border border-blue-300 hover:bg-blue-50"
                        : "text-white bg-[#1E3A8A] hover:bg-blue-900"
                    }`}
                  >
                    {readingFileTarget === "syllabus" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>
                      {readingFileTarget === "syllabus"
                        ? "Đang đọc tệp Mẫu 4..."
                        : syllabusFileName
                          ? "Đổi tệp Mẫu 4 khác"
                          : "Tải lên tệp Mẫu 4 (.pdf, .docx)"}
                    </span>
                  </button>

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

                  {syllabusFileName && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg space-y-1">
                      <div className="flex items-center gap-2 text-[13px] font-semibold text-emerald-900">
                        <FileCheck2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span className="truncate">{syllabusFileName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowSyllabusPreview(!showSyllabusPreview)}
                        className="text-xs font-medium text-[#1E3A8A] hover:underline"
                      >
                        {showSyllabusPreview ? "Ẩn nội dung đã đọc" : "Xem nội dung đã đọc"}
                      </button>
                      {showSyllabusPreview && (
                        <textarea
                          rows={4}
                          value={syllabusText}
                          onChange={(e) => setSyllabusText(e.target.value)}
                          className={`${textareaClass} mt-1`}
                        />
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCourseForm(false);
                      setEditingCourseId(undefined);
                    }}
                    className="h-9 px-3 text-[13px] font-medium text-slate-600 hover:text-slate-900 rounded-lg"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isAddingCourse || !syllabusText.trim()}
                    className="h-9 inline-flex items-center gap-1.5 px-4 text-[13px] font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
                  >
                    {isAddingCourse && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{editingCourseId ? "Cập nhật" : "Lưu môn học"}</span>
                  </button>
                </div>
              </form>
            )}

            {courses.length === 0 ? (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-[13px] text-slate-600">
                Chưa có học phần. Bấm <strong>Thêm môn (Mẫu 4)</strong> để tải lên Đề cương học phần.
              </div>
            ) : (
              <div className="space-y-2">
                {courses.map((c) => {
                  const isSelected = c.id === selectedCourseId;
                  return (
                    <div
                      key={c.id}
                      className={`p-3 rounded-xl border flex items-start justify-between gap-2 transition-colors ${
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
                        <div className="text-sm font-bold text-[#1E3A8A] truncate">
                          {c.code} · {c.name}
                        </div>
                        <div className="text-xs text-slate-600 mt-1 tabular-nums">
                          {c.credits} TC · {c.clos.length} CLO · {c.chapters.length} chương
                        </div>
                        {c.syllabusFileName && (
                          <div className="text-xs text-emerald-700 mt-0.5 truncate">
                            ✓ Mẫu 4: {c.syllabusFileName}
                          </div>
                        )}
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditCourse(c)}
                          title="Sửa môn học"
                          className="w-8 h-8 inline-flex items-center justify-center text-slate-500 hover:text-[#1E3A8A] hover:bg-white rounded-lg"
                        >
                          <PencilLine className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCourse(c.id)}
                          title="Xóa môn học"
                          className="w-8 h-8 inline-flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-white rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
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
          className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors"
        >
          <div className="text-sm font-bold text-[#1E3A8A]">
            3. Soạn bài giảng
          </div>
          {openTier === 3 ? (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openTier === 3 && (
          <div className="px-4 pb-5 space-y-3">
            <select
              aria-label="Chọn Học phần"
              value={selectedCourseId}
              onChange={(e) => onSelectCourseId(e.target.value)}
              className={inputClass}
            >
              <option value="">Chọn học phần...</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>

            {selectedCourse && selectedCourse.chapters.length > 0 && (
              <select
                aria-label="Chọn chương từ Mẫu 4"
                value={
                  selectedCourse.chapters.includes(lessonTitle) ? lessonTitle : ""
                }
                onChange={(e) => {
                  if (e.target.value) onLessonTitleChange(e.target.value);
                }}
                className={`${inputClass} bg-slate-50`}
              >
                <option value="">Chọn nhanh chương từ Mẫu 4...</option>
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
              placeholder="Nhập tên bài / chương cần soạn..."
              className={inputClass}
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-slate-700">
                  Giáo trình / Tài liệu nguồn
                </span>
                <button
                  type="button"
                  onClick={() => sourceFileRef.current?.click()}
                  disabled={readingFileTarget === "source"}
                  className="h-9 inline-flex items-center gap-1.5 px-3 text-[13px] font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg"
                >
                  {readingFileTarget === "source" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileText className="w-4 h-4" />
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
                <div className="text-xs text-slate-600 truncate">
                  {sourceFileName}
                </div>
              )}
              <textarea
                rows={4}
                value={sourceText}
                onChange={(e) => onSourceChange(e.target.value, sourceFileName)}
                placeholder="Tải file hoặc dán nội dung giáo trình..."
                className={textareaClass}
              />
            </div>

            <input
              type="text"
              value={lecturerNote}
              onChange={(e) => onLecturerNoteChange(e.target.value)}
              placeholder="Ghi chú riêng cho buổi học này (tùy chọn)..."
              className={inputClass}
            />

            {(!hasUploadedMau3 || !hasUploadedMau4) && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg flex flex-wrap items-center gap-3 text-[13px] text-amber-900">
                {!hasUploadedMau3 && (
                  <button
                    type="button"
                    onClick={() => setOpenTier(1)}
                    className="underline font-semibold"
                  >
                    + Tải lên Mẫu 3 (Bắt buộc)
                  </button>
                )}
                {!hasUploadedMau4 && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenTier(2);
                      if (courses.length === 0) setShowCourseForm(true);
                    }}
                    className="underline font-semibold"
                  >
                    + Tải lên Mẫu 4 (Bắt buộc)
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onLaunchAgents}
              disabled={isPipelineRunning}
              className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 text-sm font-bold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-50 rounded-xl shadow-xs transition-colors"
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
