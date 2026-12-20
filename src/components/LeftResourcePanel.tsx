import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Grid3X3,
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
import type {
  CenterWorkspaceTab,
  CourseItem,
  CoursePeriodBreakdown,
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
  selectedSessionId: string;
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
  onAddCourse: (payload: {
    id?: string;
    name: string;
    code: string;
    credits: number;
    faculty: string;
    syllabusText: string;
    syllabusFileName?: string;
    periodBreakdown?: CoursePeriodBreakdown;
  }) => Promise<void>;
  onDeleteCourse: (courseId: string) => void;
  onSelectCourseId: (courseId: string) => void;
  onSelectSessionId: (sessionId: string) => void;
  onLessonTitleChange: (val: string) => void;
  onSourceChange: (text: string, fileName?: string) => void;
  onLecturerNoteChange: (val: string) => void;
  onOpenCenterTab: (tab: CenterWorkspaceTab) => void;
  onLaunchAgents: () => void;
  onNotifyError: (message: string) => void;
}

export const LeftResourcePanel: React.FC<LeftResourcePanelProps> = ({
  ploData,
  templateData,
  courses,
  selectedCourseId,
  selectedSessionId,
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
  onAddCourse,
  onDeleteCourse,
  onSelectCourseId,
  onSelectSessionId,
  onLessonTitleChange,
  onSourceChange,
  onLecturerNoteChange,
  onOpenCenterTab,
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
  const [showAiGuidanceBox, setShowAiGuidanceBox] = useState(false);

  const [showCourseForm, setShowCourseForm] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | undefined>(undefined);
  const [courseName, setCourseName] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [courseCredits, setCourseCredits] = useState(3);
  const [courseFaculty, setCourseFaculty] = useState(VUTECH_FACULTIES[0]);
  const [periodTheory, setPeriodTheory] = useState(30);
  const [periodPractice, setPeriodPractice] = useState(15);
  const [periodDiscussion, setPeriodDiscussion] = useState(0);
  const [periodSelfStudy, setPeriodSelfStudy] = useState(90);
  const [syllabusText, setSyllabusText] = useState("");
  const [syllabusFileName, setSyllabusFileName] = useState<string | undefined>();

  const [readingFileTarget, setReadingFileTarget] = useState<string | null>(null);

  const ploFileRef = useRef<HTMLInputElement | null>(null);
  const templateFileRef = useRef<HTMLInputElement | null>(null);
  const syllabusFileRef = useRef<HTMLInputElement | null>(null);
  const sourceFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (requestedTier) {
      setOpenTier(requestedTier.tier);
    }
  }, [requestedTier]);

  useEffect(() => {
    if (ploData?.rawText && !ploDraft) {
      setPloDraft(ploData.rawText);
    }
    if (ploData?.fileName && !ploFileDraft) {
      setPloFileDraft(ploData.fileName);
    }
  }, [ploData, ploDraft, ploFileDraft]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || null;
  const courseSessions = selectedCourse?.schedule || [];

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
        setShowTemplatePreview(true);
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
      onNotifyError("Thầy/Cô vui lòng tải tệp hoặc dán nội dung Chuẩn đầu ra PLO trước khi lưu.");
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
      onNotifyError(
        "Thầy/Cô vui lòng nhập Tên môn, Mã môn và tải/dán Đề cương chi tiết (Mẫu 4)."
      );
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
        periodBreakdown: {
          theory: Math.max(0, Number(periodTheory) || 0),
          practice: Math.max(0, Number(periodPractice) || 0),
          discussion: Math.max(0, Number(periodDiscussion) || 0),
          selfStudy: Math.max(0, Number(periodSelfStudy) || 0),
        },
      });
      setEditingCourseId(undefined);
      setCourseName("");
      setCourseCode("");
      setCourseCredits(3);
      setPeriodTheory(30);
      setPeriodPractice(15);
      setPeriodDiscussion(0);
      setPeriodSelfStudy(90);
      setSyllabusText("");
      setSyllabusFileName(undefined);
      setShowCourseForm(false);
    } catch {
      // Error surfaced cleanly by parent handler
    }
  };

  const handleStartEditCourse = (c: CourseItem) => {
    setEditingCourseId(c.id);
    setCourseCode(c.code);
    setCourseName(c.name);
    setCourseCredits(c.credits);
    setCourseFaculty(c.faculty || VUTECH_FACULTIES[0]);
    setPeriodTheory(c.periodBreakdown?.theory ?? 30);
    setPeriodPractice(c.periodBreakdown?.practice ?? 15);
    setPeriodDiscussion(c.periodBreakdown?.discussion ?? 0);
    setPeriodSelfStudy(c.periodBreakdown?.selfStudy ?? 90);
    setSyllabusText(c.syllabusText);
    setSyllabusFileName(c.syllabusFileName);
    setShowCourseForm(true);
  };

  return (
    <aside
      aria-label="Quản lý tài nguyên 3 tầng VUTECH"
      className="w-full lg:w-[350px] xl:w-[375px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col overflow-y-auto"
    >
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#1E3A8A]" />
          <h2 className="font-display text-sm font-bold text-slate-900">
            Quản lý Tài nguyên 3 Tầng
          </h2>
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          {courses.length} học phần
        </span>
      </div>

      {/* TẦNG 1 */}
      <section className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => setOpenTier(openTier === 1 ? 3 : 1)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors"
        >
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#1E3A8A]">
              Tầng 1: Dữ liệu nền tảng toàn trường/ngành
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Chỉ nạp 1 lần duy nhất (PLO & Mẫu VUTECH)
            </div>
          </div>
          {openTier === 1 ? (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {openTier === 1 && (
          <div className="px-4 pb-4 space-y-4">
            {/* 1A: PLO - Mẫu 3 */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  1. Chương trình đào tạo – Mẫu 3 (PLO)
                </span>
                {ploData && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 bg-emerald-100 border border-emerald-200 rounded">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{ploData.ploItems.length} PLO</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => ploFileRef.current?.click()}
                  disabled={readingFileTarget === "plo"}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
                >
                  {readingFileTarget === "plo" ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Upload className="w-3 h-3" />
                  )}
                  <span>Tải file</span>
                </button>
                {m3Template && (
                  <>
                    <button
                      type="button"
                      onClick={() => void downloadBlankTemplateFormDocx(m3Template)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md"
                      title="Tải biểu mẫu trắng Mẫu 3 (.docx) kèm bảng hướng dẫn điền"
                    >
                      <Download className="w-3 h-3" />
                      <span>Form Mẫu 3</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPloDraft(m3Template.content);
                        setPloFileDraft("Mau3_CTDT_Chuan.txt");
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md"
                      title="Chèn sẵn khung Mẫu 3 vào ô nhập để điền nhanh"
                    >
                      <span>Chèn khung</span>
                    </button>
                  </>
                )}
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
              {ploFileDraft && (
                <div className="text-[11px] text-slate-500 truncate">
                  Tệp: {ploFileDraft}
                </div>
              )}

              <textarea
                rows={4}
                value={ploDraft}
                onChange={(e) => setPloDraft(e.target.value)}
                placeholder="Tải Mẫu 3 hoặc dán Danh mục Chuẩn đầu ra PLO (PLO1, PLO2...) tại đây..."
                className="w-full p-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {ploData
                    ? `${ploData.ploItems.length} PLO · Thang ${ploData.mappingScale || "IRM"}`
                    : "Chưa lưu chuẩn PLO"}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSavePloClick()}
                  disabled={isSavingPlo || !ploDraft.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-md transition-colors"
                >
                  {isSavingPlo && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>{isSavingPlo ? "Đang trích xuất..." : "Lưu chuẩn PLO"}</span>
                </button>
              </div>
            </div>

            {/* 1B: Mẫu bài giảng VUTECH & Mô tả chi tiết cho AI */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  2. Mẫu bài giảng & Quy tắc AI
                </span>
                {templateData && (
                  <span className="text-[11px] font-medium text-emerald-700">
                    {templateData.source === "ai" ? "AI chuẩn hóa" : "Đã cấu hình"}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => onOpenCenterTab("templates")}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold text-purple-950 bg-purple-100 hover:bg-purple-200 border border-purple-300 rounded-md transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-700" />
                <span>Mở Bộ 9 Biểu mẫu & Mô tả chi tiết cho AI</span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => templateFileRef.current?.click()}
                  disabled={readingFileTarget === "template" || isDesigningTemplate}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
                >
                  {readingFileTarget === "template" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>Tải lên mẫu có sẵn</span>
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

                <button
                  type="button"
                  onClick={() => {
                    void onDesignTemplateWithAI().then(() => setShowTemplatePreview(true));
                  }}
                  disabled={isDesigningTemplate}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-50 rounded-md transition-colors"
                >
                  {isDesigningTemplate ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  )}
                  <span>
                    {isDesigningTemplate ? "Đang thiết kế..." : "AI tạo mẫu VUTECH"}
                  </span>
                </button>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setShowAiGuidanceBox(!showAiGuidanceBox)}
                  className="text-[11px] font-semibold text-purple-800 hover:underline flex items-center gap-1"
                >
                  <span>
                    {showAiGuidanceBox
                      ? "Thu gọn Mô tả chi tiết cho AI"
                      : `Chỉnh nhanh Mô tả cho AI (${
                          templateData?.aiInstructions?.trim()
                            ? "Đã có quy tắc"
                            : "Dùng mặc định"
                        })`}
                  </span>
                </button>
                {showAiGuidanceBox && (
                  <textarea
                    rows={4}
                    value={
                      templateData?.aiInstructions ??
                      lpDefaultTemplate?.aiInstructions ??
                      ""
                    }
                    onChange={(e) => onUpdateTemplateInstructions(e.target.value)}
                    placeholder="Nhập mô tả chi tiết, bố cục bắt buộc, văn phong hoặc quy định riêng của Khoa để 6 AI Agents hiểu và làm theo..."
                    className="w-full p-2 text-xs bg-white border border-purple-300 rounded-md text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                )}
              </div>

              {templateData && (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setShowTemplatePreview(!showTemplatePreview)}
                    className="text-[11px] font-medium text-[#1E3A8A] hover:underline"
                  >
                    {showTemplatePreview
                      ? "Thu gọn khung mẫu bài giảng"
                      : "Xem / sửa nhanh khung mẫu bài giảng"}
                  </button>
                  {showTemplatePreview && (
                    <textarea
                      rows={5}
                      value={templateData.content}
                      onChange={(e) => onUpdateTemplateText(e.target.value)}
                      className="w-full p-2 text-xs bg-white border border-slate-300 rounded-md text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* TẦNG 2 */}
      <section className="border-b border-slate-200">
        <button
          type="button"
          onClick={() => setOpenTier(openTier === 2 ? 3 : 2)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors"
        >
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#1E3A8A]">
              Tầng 2: Học phần – Mẫu 4, Ma trận & Lịch giảng
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Nạp Đề cương Mẫu 4 (CLO), lập Ma trận PLO–CLO & Lịch trình
            </div>
          </div>
          {openTier === 2 ? (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {openTier === 2 && (
          <div className="px-4 pb-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-600 tabular-nums">
                Danh sách môn ({courses.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditingCourseId(undefined);
                  setShowCourseForm(!showCourseForm);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-md transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Thêm môn (Mẫu 4)</span>
              </button>
            </div>

            {showCourseForm && (
              <form
                onSubmit={(e) => void handleCreateCourseSubmit(e)}
                className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg space-y-2.5"
              >
                <div className="text-[11px] font-bold text-[#1E3A8A]">
                  {editingCourseId
                    ? "Cập nhật Học phần & Đề cương Mẫu 4"
                    : "Thêm Học phần mới theo Đề cương Mẫu 4"}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Mã học phần *
                    </label>
                    <input
                      type="text"
                      value={courseCode}
                      onChange={(e) => setCourseCode(e.target.value)}
                      placeholder="VD: CNTT301"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Số tín chỉ *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={courseCredits}
                      onChange={(e) => setCourseCredits(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Tên học phần *
                  </label>
                  <input
                    type="text"
                    value={courseName}
                    onChange={(e) => setCourseName(e.target.value)}
                    placeholder="VD: Kỹ thuật Vi điều khiển & Hệ thống nhúng"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Khoa chuyên môn VUTECH
                  </label>
                  <select
                    value={courseFaculty}
                    onChange={(e) => setCourseFaculty(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                  >
                    {VUTECH_FACULTIES.map((fac) => (
                      <option key={fac} value={fac}>
                        {fac}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Phân bổ số tiết theo Mẫu 4 */}
                <div className="grid grid-cols-4 gap-1.5">
                  <label className="text-[10px] font-medium text-slate-700">
                    LT (tiết)
                    <input
                      type="number"
                      min={0}
                      value={periodTheory}
                      onChange={(e) => setPeriodTheory(Number(e.target.value))}
                      className="w-full mt-0.5 px-1.5 py-1 text-xs bg-white border border-slate-300 rounded tabular-nums"
                    />
                  </label>
                  <label className="text-[10px] font-medium text-slate-700">
                    TH (tiết)
                    <input
                      type="number"
                      min={0}
                      value={periodPractice}
                      onChange={(e) => setPeriodPractice(Number(e.target.value))}
                      className="w-full mt-0.5 px-1.5 py-1 text-xs bg-white border border-slate-300 rounded tabular-nums"
                    />
                  </label>
                  <label className="text-[10px] font-medium text-slate-700">
                    TL (tiết)
                    <input
                      type="number"
                      min={0}
                      value={periodDiscussion}
                      onChange={(e) => setPeriodDiscussion(Number(e.target.value))}
                      className="w-full mt-0.5 px-1.5 py-1 text-xs bg-white border border-slate-300 rounded tabular-nums"
                    />
                  </label>
                  <label className="text-[10px] font-medium text-slate-700">
                    Tự học
                    <input
                      type="number"
                      min={0}
                      value={periodSelfStudy}
                      onChange={(e) => setPeriodSelfStudy(Number(e.target.value))}
                      className="w-full mt-0.5 px-1.5 py-1 text-xs bg-white border border-slate-300 rounded tabular-nums"
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-[11px] font-medium text-slate-700">
                      Đề cương chi tiết – Mẫu 4 *
                    </label>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => syllabusFileRef.current?.click()}
                        disabled={readingFileTarget === "syllabus"}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium text-[#1E3A8A] bg-white border border-blue-200 hover:bg-blue-50 rounded"
                      >
                        {readingFileTarget === "syllabus" ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Upload className="w-3 h-3" />
                        )}
                        <span>Tải file</span>
                      </button>
                      {m4Template && (
                        <>
                          <button
                            type="button"
                            onClick={() => void downloadBlankTemplateFormDocx(m4Template)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-[#1E3A8A] bg-white border border-blue-200 hover:bg-blue-50 rounded"
                          >
                            <Download className="w-3 h-3" />
                            <span>Form Mẫu 4</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSyllabusText(m4Template.content);
                              setSyllabusFileName("Mau4_DeCuong_Chuan.txt");
                            }}
                            className="px-2 py-0.5 text-[10px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded"
                          >
                            Chèn khung
                          </button>
                        </>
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
                    <div className="text-[11px] text-slate-600 truncate">
                      Tệp đã chọn: {syllabusFileName}
                    </div>
                  )}
                  <textarea
                    rows={4}
                    value={syllabusText}
                    onChange={(e) => setSyllabusText(e.target.value)}
                    placeholder="Tải Mẫu 4 hoặc dán Đề cương chi tiết (CLO, phân bổ tiết, chương/bài) để trích xuất..."
                    className="w-full p-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCourseForm(false);
                      setEditingCourseId(undefined);
                    }}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isAddingCourse}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-50 rounded-md"
                  >
                    {isAddingCourse && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>
                      {isAddingCourse
                        ? "Đang trích xuất CLO..."
                        : editingCourseId
                          ? "Cập nhật Học phần"
                          : "Lưu & Trích xuất CLO"}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {courses.length === 0 ? (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500">
                Chưa có học phần nào. Thầy/Cô bấm <strong>+ Thêm môn (Mẫu 4)</strong> để nạp đề cương chi tiết.
              </div>
            ) : (
              <div className="space-y-2">
                {courses.map((c) => {
                  const isSelected = c.id === selectedCourseId;
                  const matrixCount = c.ploCloMatrix?.length || 0;
                  const scheduleCount = c.schedule?.length || 0;
                  return (
                    <div
                      key={c.id}
                      className={`p-2.5 rounded-lg border transition-colors space-y-2 ${
                        isSelected
                          ? "bg-blue-50/70 border-[#1E3A8A]"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectCourseId(c.id)}
                          className="text-left min-w-0 flex-1"
                        >
                          <div className="text-xs font-bold text-[#1E3A8A] truncate">
                            {c.code} · {c.name}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                            {c.credits} TC · {c.clos.length} CLO · {c.chapters.length} chương
                            {c.periodBreakdown
                              ? ` · ${c.periodBreakdown.theory}LT/${c.periodBreakdown.practice}TH`
                              : ""}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {c.faculty}
                          </div>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEditCourse(c)}
                            title="Sửa đề cương Mẫu 4"
                            className="p-1 text-slate-400 hover:text-[#1E3A8A] rounded transition-colors"
                          >
                            <PencilLine className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCourse(c.id)}
                            title="Xóa môn học"
                            aria-label={`Xóa môn ${c.name}`}
                            className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Nút mở nhanh Ma trận PLO-CLO & Lịch giảng dạy ngay trên thẻ học phần */}
                      <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-200/70">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCourseId(c.id);
                            onOpenCenterTab("matrix");
                          }}
                          className="inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-md"
                        >
                          <Grid3X3 className="w-3 h-3 text-[#1E3A8A]" />
                          <span>Ma trận ({matrixCount})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCourseId(c.id);
                            onOpenCenterTab("schedule");
                          }}
                          className="inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-md"
                        >
                          <Calendar className="w-3 h-3 text-[#1E3A8A]" />
                          <span>Lịch ({scheduleCount})</span>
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

      {/* TẦNG 3 */}
      <section className="flex-1">
        <button
          type="button"
          onClick={() => setOpenTier(3)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors"
        >
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#1E3A8A]">
              Tầng 3: Tạo Học liệu cho bài giảng
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Chọn môn, bài giảng và tài liệu nguồn
            </div>
          </div>
          {openTier === 3 ? (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {openTier === 3 && (
          <div className="px-4 pb-5 space-y-3">
            <div>
              <label
                htmlFor="tier3-course-select"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Chọn Học phần (từ Tầng 2)
              </label>
              <select
                id="tier3-course-select"
                value={selectedCourseId}
                onChange={(e) => onSelectCourseId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              >
                <option value="">-- Chọn học phần giảng dạy --</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name} ({c.credits} TC)
                  </option>
                ))}
              </select>
            </div>

            {selectedCourse && courseSessions.length > 0 && (
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <label
                    htmlFor="tier3-session-select"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Chọn Buổi từ Lịch giảng dạy
                  </label>
                  <button
                    type="button"
                    onClick={() => onOpenCenterTab("schedule")}
                    className="text-[11px] font-semibold text-[#1E3A8A] hover:underline"
                  >
                    Sửa lịch
                  </button>
                </div>
                <select
                  id="tier3-session-select"
                  value={selectedSessionId}
                  onChange={(e) => {
                    const sid = e.target.value;
                    onSelectSessionId(sid);
                    const found = courseSessions.find((s) => s.id === sid);
                    if (found) onLessonTitleChange(found.title);
                  }}
                  className="w-full px-2.5 py-2 text-xs bg-blue-50/60 border border-blue-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                >
                  <option value="">-- Không gắn buổi lịch cụ thể --</option>
                  {courseSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      T{s.week}·B{s.order} — {s.title} ({s.cloCodes.join(", ") || "CLO"})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedCourse && selectedCourse.chapters.length > 0 && (
              <div>
                <label
                  htmlFor="tier3-chapter-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Chọn nhanh Bài/Chương từ Đề cương
                </label>
                <select
                  id="tier3-chapter-select"
                  value={
                    selectedCourse.chapters.includes(lessonTitle) ? lessonTitle : ""
                  }
                  onChange={(e) => {
                    if (e.target.value) onLessonTitleChange(e.target.value);
                  }}
                  className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                >
                  <option value="">-- Hoặc tự nhập tên bài bên dưới --</option>
                  {selectedCourse.chapters.map((ch, idx) => (
                    <option key={idx} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="tier3-lesson-title"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Tên Bài / Chương cần soạn *
              </label>
              <input
                id="tier3-lesson-title"
                type="text"
                value={lessonTitle}
                onChange={(e) => onLessonTitleChange(e.target.value)}
                placeholder="VD: Chương 2: Kiến trúc Vi điều khiển & Ngắt ngoài"
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-700">
                  Tài liệu nguồn bài giảng *
                </label>
                <button
                  type="button"
                  onClick={() => sourceFileRef.current?.click()}
                  disabled={readingFileTarget === "source"}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md"
                >
                  {readingFileTarget === "source" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" />
                  )}
                  <span>Tải giáo trình (.pdf, .docx, .txt)</span>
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
                <div className="text-[11px] text-slate-600 truncate">
                  Nguồn đã nạp: {sourceFileName}
                </div>
              )}
              <textarea
                rows={4}
                value={sourceText}
                onChange={(e) => onSourceChange(e.target.value, sourceFileName)}
                placeholder="Tải lên file giáo trình, chương sách, slide cũ hoặc dán nội dung bài giảng gốc vào đây..."
                className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />
            </div>

            <div>
              <label
                htmlFor="tier3-lecturer-note"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Yêu cầu riêng cho buổi học này (tùy chọn)
              </label>
              <input
                id="tier3-lecturer-note"
                type="text"
                value={lecturerNote}
                onChange={(e) => onLecturerNoteChange(e.target.value)}
                placeholder="VD: Bổ sung ví dụ thực hành công nghiệp, giữ đúng 150 phút..."
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />
            </div>

            {/* Kiểm tra nhanh điều kiện sẵn sàng trước khi khởi chạy */}
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5 text-[11px]">
              <div className="font-bold text-[#1E3A8A]">
                Điều kiện khởi chạy 6 AI Agents:
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className={ploData ? "text-emerald-700 font-medium" : "text-amber-800 font-medium"}>
                  {ploData ? "✓ Đã lưu chuẩn PLO (Tầng 1)" : "• Chưa lưu chuẩn PLO (Tầng 1)"}
                </span>
                {!ploData && (
                  <button
                    type="button"
                    onClick={() => setOpenTier(1)}
                    className="text-[#1E3A8A] font-semibold hover:underline shrink-0"
                  >
                    Mở Tầng 1
                  </button>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className={templateData ? "text-emerald-700 font-medium" : "text-amber-800 font-medium"}>
                  {templateData ? "✓ Đã có Mẫu bài giảng VUTECH" : "• Chưa có Mẫu bài giảng VUTECH"}
                </span>
                {!templateData && (
                  <button
                    type="button"
                    onClick={() => setOpenTier(1)}
                    className="text-[#1E3A8A] font-semibold hover:underline shrink-0"
                  >
                    Mở Tầng 1
                  </button>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className={selectedCourse ? "text-emerald-700 font-medium" : "text-amber-800 font-medium"}>
                  {selectedCourse ? `✓ Học phần: ${selectedCourse.code}` : "• Chưa chọn Học phần (Tầng 2)"}
                </span>
                {!selectedCourse && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenTier(2);
                      if (courses.length === 0) setShowCourseForm(true);
                    }}
                    className="text-[#1E3A8A] font-semibold hover:underline shrink-0"
                  >
                    Mở Tầng 2
                  </button>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span
                  className={
                    lessonTitle.trim() && sourceText.trim()
                      ? "text-emerald-700 font-medium"
                      : "text-amber-800 font-medium"
                  }
                >
                  {lessonTitle.trim() && sourceText.trim()
                    ? "✓ Đã nhập tên bài & tài liệu nguồn"
                    : "• Cần nhập Tên bài & Tài liệu nguồn"}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onLaunchAgents}
              disabled={isPipelineRunning}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-50 rounded-lg transition-colors shadow-xs"
            >
              {isPipelineRunning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current text-amber-300" />
              )}
              <span>
                {isPipelineRunning
                  ? "6 AI Agents đang thực thi..."
                  : "Khởi chạy 6 AI Agents Soạn Bài Giảng"}
              </span>
            </button>

            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 flex items-start gap-2">
              <BookOpen className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0 mt-0.5" />
              <span>
                Đảm bảo đã hoàn tất 4 mục điều kiện phía trên và kết nối Gemini Key cá nhân trước khi khởi chạy.
              </span>
            </div>
          </div>
        )}
      </section>
    </aside>
  );
};
