import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Layers,
  Lightbulb,
  Link2,
  Loader2,
  Maximize2,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  CourseItem,
  CourseSchedule,
  PloMatrixData,
  ScheduleRow,
  SupplementaryMaterialItem,
  VutechTemplateData,
} from "../types/vutech";
import {
  extractTemplateHeadings,
  extractTextFromUploadedFile,
  readUploadedTemplateFile,
} from "../utils/fileReader";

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
  selectedScheduleSessionNumber: number | null;
  lessonTitle: string;
  mainTextbookText: string;
  mainTextbookFileName?: string;
  supplementaryDocs: SupplementaryMaterialItem[];
  lecturerIdeas: string;
  allowStandardKnowledgeFallback: boolean;
  isDesigningTemplate: boolean;
  isAddingCourse: boolean;
  isPipelineRunning: boolean;
  errorMessage?: string | null;
  onSavePlo: (rawText: string, fileName?: string) => Promise<void>;
  onUploadTemplate: (payload: {
    content: string;
    fileName?: string;
    originalDocxBase64?: string;
    detectedHeadings?: string[];
  }) => void;
  onDesignTemplateWithAI: () => Promise<void>;
  onUpdateTemplateText: (content: string) => void;
  onDeleteTemplate: () => void;
  onAddCourse: (payload: {
    name: string;
    code: string;
    credits: number;
    faculty: string;
    syllabusText: string;
    syllabusFileName?: string;
  }) => Promise<void>;
  onDeleteCourse: (courseId: string) => void;
  onSelectCourseId: (courseId: string) => void;
  onOpenScheduleBuilder: () => void;
  onExportCourseSchedule: (course: CourseItem, schedule: CourseSchedule) => void;
  onSelectScheduleRow: (row: ScheduleRow | null) => void;
  onLessonTitleChange: (val: string) => void;
  onSaveMainTextbook: (text: string, fileName?: string) => void;
  onAddSupplementaryDocs: (docs: SupplementaryMaterialItem[]) => void;
  onRemoveSupplementaryDoc: (id: string) => void;
  onLecturerIdeasChange: (val: string) => void;
  onToggleStandardKnowledgeFallback: (val: boolean) => void;
  onLaunchAgents: () => void;
  onNotifyError: (message: string) => void;
  desktopWidthPx?: number;
  activeTierSignal?: { tier: 1 | 2 | 3; seq: number } | null;
}

export const LeftResourcePanel: React.FC<LeftResourcePanelProps> = ({
  ploData,
  templateData,
  courses,
  selectedCourseId,
  selectedScheduleSessionNumber,
  lessonTitle,
  mainTextbookText,
  mainTextbookFileName,
  supplementaryDocs,
  lecturerIdeas,
  allowStandardKnowledgeFallback,
  isDesigningTemplate,
  isAddingCourse,
  isPipelineRunning,
  errorMessage,
  onSavePlo,
  onUploadTemplate,
  onDesignTemplateWithAI,
  onUpdateTemplateText,
  onDeleteTemplate,
  onAddCourse,
  onDeleteCourse,
  onSelectCourseId,
  onOpenScheduleBuilder,
  onExportCourseSchedule,
  onSelectScheduleRow,
  onLessonTitleChange,
  onSaveMainTextbook,
  onAddSupplementaryDocs,
  onRemoveSupplementaryDoc,
  onLecturerIdeasChange,
  onToggleStandardKnowledgeFallback,
  onLaunchAgents,
  onNotifyError,
  desktopWidthPx,
  activeTierSignal,
}) => {
  const [openTier, setOpenTier] = useState<1 | 2 | 3>(1);
  const [ploDraft, setPloDraft] = useState(ploData?.rawText || "");
  const [ploFileDraft, setPloFileDraft] = useState<string | undefined>(ploData?.fileName);
  const [isSavingPlo, setIsSavingPlo] = useState(false);
  const [showTemplatePreview, setShowTemplatePreview] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [templateDraft, setTemplateDraft] = useState("");
  const [confirmDeleteTemplate, setConfirmDeleteTemplate] = useState(false);
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<string | null>(null);
  const [dragTarget, setDragTarget] = useState<
    "plo" | "template" | "syllabus" | "main_textbook" | "supplementary" | null
  >(null);

  const [showCourseForm, setShowCourseForm] = useState(false);
  const [courseName, setCourseName] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [courseCredits, setCourseCredits] = useState(3);
  const [courseFaculty, setCourseFaculty] = useState(VUTECH_FACULTIES[0]);
  const [syllabusText, setSyllabusText] = useState("");
  const [syllabusFileName, setSyllabusFileName] = useState<string | undefined>();

  const [readingFileTarget, setReadingFileTarget] = useState<string | null>(null);
  const [showMainTextbookEditor, setShowMainTextbookEditor] = useState(false);
  const [expandedSuppId, setExpandedSuppId] = useState<string | null>(null);
  const [refNoteDraft, setRefNoteDraft] = useState("");
  const [showRefNoteForm, setShowRefNoteForm] = useState(false);

  const ploFileRef = useRef<HTMLInputElement | null>(null);
  const templateFileRef = useRef<HTMLInputElement | null>(null);
  const syllabusFileRef = useRef<HTMLInputElement | null>(null);
  const mainTextbookFileRef = useRef<HTMLInputElement | null>(null);
  const supplementaryFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (activeTierSignal) {
      setOpenTier(activeTierSignal.tier);
    }
  }, [activeTierSignal]);

  useEffect(() => {
    if (!isTemplateModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsTemplateModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isTemplateModalOpen]);

  useEffect(() => {
    if (ploData?.rawText && !ploDraft) {
      setPloDraft(ploData.rawText);
    }
    if (ploData?.fileName && !ploFileDraft) {
      setPloFileDraft(ploData.fileName);
    }
  }, [ploData, ploDraft, ploFileDraft]);

  const isTier1Ready = Boolean(ploData && templateData);
  const isTier2Ready = courses.length > 0;

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || null;
  const activeSchedule = selectedCourse?.schedule || null;
  const selectedScheduleRow =
    activeSchedule?.rows.find(
      (r) => r.sessionNumber === selectedScheduleSessionNumber
    ) || null;
  const hasAnyLessonSource = Boolean(
    mainTextbookText.trim() || supplementaryDocs.length > 0 || lecturerIdeas.trim()
  );
  const isTier3Ready = Boolean(
    lessonTitle.trim() && (hasAnyLessonSource || allowStandardKnowledgeFallback)
  );

  const handleFileRead = async (
    file: File,
    target: "plo" | "template" | "syllabus" | "main_textbook"
  ) => {
    setReadingFileTarget(target);
    try {
      if (target === "template") {
        const parsedTemplate = await readUploadedTemplateFile(file);
        onUploadTemplate({
          content: parsedTemplate.content,
          fileName: file.name,
          originalDocxBase64: parsedTemplate.originalDocxBase64,
          detectedHeadings: parsedTemplate.detectedHeadings,
        });
        setTemplateDraft(parsedTemplate.content);
        setShowTemplatePreview(true);
        return;
      }

      const text = await extractTextFromUploadedFile(file);
      if (target === "plo") {
        setPloDraft(text);
        setPloFileDraft(file.name);
      } else if (target === "syllabus") {
        setSyllabusText(text);
        setSyllabusFileName(file.name);
      } else if (target === "main_textbook") {
        onSaveMainTextbook(text, file.name);
      }
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : String(err));
    } finally {
      setReadingFileTarget(null);
    }
  };

  const handleSupplementaryFiles = async (fileList: FileList) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setReadingFileTarget("supplementary");
    try {
      const added: SupplementaryMaterialItem[] = [];
      for (const file of files) {
        const text = await extractTextFromUploadedFile(file);
        added.push({
          id: `supp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          text,
          addedAt: Date.now(),
        });
      }
      if (added.length > 0) {
        onAddSupplementaryDocs(added);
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
        "Thầy/Cô vui lòng nhập Tên môn, Mã môn và tải/dán Đề cương chi tiết môn học."
      );
      return;
    }
    try {
      await onAddCourse({
        name: courseName.trim(),
        code: courseCode.trim().toUpperCase(),
        credits: Math.max(1, Number(courseCredits) || 2),
        faculty: courseFaculty,
        syllabusText: syllabusText.trim(),
        syllabusFileName,
      });
      setCourseName("");
      setCourseCode("");
      setCourseCredits(3);
      setSyllabusText("");
      setSyllabusFileName(undefined);
      setShowCourseForm(false);
      setOpenTier(3);
    } catch {
      // Error surfaced cleanly by parent handler
    }
  };

  return (
    <aside
      aria-label="Quản lý tài nguyên 3 tầng VUTECH"
      style={
        desktopWidthPx
          ? ({ "--left-panel-w": `${desktopWidthPx}px` } as React.CSSProperties)
          : undefined
      }
      className="w-full lg:w-[295px] xl:w-[var(--left-panel-w,335px)] lg:h-full shrink-0 bg-[#F4F7FC] border-b lg:border-b-0 lg:border-r border-blue-200/70 flex flex-col lg:overflow-y-auto"
    >
      <div className="px-4 py-3 border-b border-blue-200/70 bg-[#E9EFF9] space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Layers className="w-4 h-4 text-[#1E3A8A] shrink-0" />
            <h2 className="font-display text-base leading-tight font-semibold text-[#162A5E] truncate">
              Tài nguyên 3 Tầng
            </h2>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-white/90 border border-blue-200/80 text-[11px] font-semibold text-[#1E3A8A] tabular-nums shrink-0 whitespace-nowrap">
            {courses.length} HP
          </span>
        </div>

        {/* 3-Step Segmented Quick Navigation */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-white/80 rounded-lg border border-blue-200/80 shadow-2xs">
          {(
            [
              { tier: 1 as const, label: "1. Nền tảng", done: isTier1Ready, activeClass: "bg-[#1E3A8A] text-white shadow-xs" },
              { tier: 2 as const, label: "2. Học phần", done: isTier2Ready, activeClass: "bg-[#0369A1] text-white shadow-xs" },
              { tier: 3 as const, label: "3. Soạn bài", done: isTier3Ready, activeClass: "bg-[#3730A3] text-white shadow-xs" },
            ]
          ).map((item) => {
            const active = openTier === item.tier;
            return (
              <button
                key={item.tier}
                type="button"
                aria-pressed={active}
                onClick={() => setOpenTier(item.tier)}
                className={`h-8 inline-flex items-center justify-center gap-1 px-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
                  active
                    ? item.activeClass
                    : "text-slate-600 hover:bg-blue-50/80 hover:text-slate-900"
                }`}
              >
                {item.done && (
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      active ? "text-emerald-300" : "text-emerald-600"
                    }`}
                  />
                )}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TẦNG 1 */}
      <section className="border-b border-blue-200/70">
        <button
          type="button"
          aria-expanded={openTier === 1}
          onClick={() => setOpenTier(1)}
          className={`w-full px-4 py-3 flex items-center justify-between gap-2 text-left transition-all border-l-4 ${
            openTier === 1
              ? "bg-[#1E3A8A] border-l-sky-300 text-white shadow-xs"
              : "bg-[#EDF2F9] hover:bg-[#E2EAF6] border-l-transparent text-slate-700"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span
              className={`w-6 h-6 rounded-full text-xs font-semibold inline-flex items-center justify-center shrink-0 ${
                openTier === 1
                  ? isTier1Ready
                    ? "bg-emerald-400/20 text-emerald-200 border border-emerald-300/50"
                    : "bg-white text-[#1E3A8A]"
                  : isTier1Ready
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-white text-slate-600 border border-slate-300"
              }`}
            >
              {isTier1Ready ? "✓" : "1"}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`text-sm font-semibold leading-snug truncate ${
                    openTier === 1 ? "text-white" : "text-slate-800"
                  }`}
                >
                  Tầng 1: Chuẩn PLO &amp; Mẫu bài giảng
                </span>
                {openTier === 1 && (
                  <span className="px-1.5 py-0.5 rounded bg-white/15 text-[11px] font-semibold text-blue-50 shrink-0">
                    Đang chọn
                  </span>
                )}
              </div>
              <div
                className={`text-xs truncate ${
                  openTier === 1 ? "text-blue-100/90" : "text-slate-500"
                }`}
              >
                {isTier1Ready
                  ? `Đã xong · ${ploData?.ploItems.length || 0} PLO & mẫu VUTECH`
                  : "Nạp 1 lần dùng cho toàn chương trình"}
              </div>
            </div>
          </div>
          {openTier === 1 ? (
            <ChevronDown className="w-4 h-4 text-white shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openTier === 1 && (
          <div className="p-3.5 space-y-3.5 bg-[#F7FAFF] border-l-4 border-l-[#1E3A8A]/25 animate-fade-in">
            {/* 1A: PLO */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragTarget("plo");
              }}
              onDragLeave={() => setDragTarget((t) => (t === "plo" ? null : t))}
              onDrop={(e) => {
                e.preventDefault();
                setDragTarget(null);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFileRead(f, "plo");
              }}
              className={`p-3 rounded-xl border space-y-2.5 transition-colors ${
                dragTarget === "plo"
                  ? "bg-blue-50 border-[#1E3A8A] border-dashed ring-2 ring-blue-500/20"
                  : "bg-white border-blue-100 shadow-2xs"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  1. Chương trình đào tạo (PLO)
                </span>
                {ploData && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 bg-emerald-100 border border-emerald-200 rounded">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>[Đã lưu chuẩn PLO]</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => ploFileRef.current?.click()}
                  disabled={readingFileTarget === "plo"}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
                >
                  {readingFileTarget === "plo" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>Tải file (.pdf, .docx, .txt)</span>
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
                {ploFileDraft && (
                  <span className="text-[11px] text-slate-500 truncate">
                    {ploFileDraft}
                  </span>
                )}
              </div>

              <textarea
                rows={4}
                value={ploDraft}
                onChange={(e) => setPloDraft(e.target.value)}
                placeholder="Dán Danh mục Chuẩn đầu ra PLO và Ma trận đóng góp học phần tại đây..."
                className="w-full p-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {ploData
                    ? `${ploData.ploItems.length} PLO đã trích xuất`
                    : "Chưa lưu chuẩn PLO"}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSavePloClick()}
                  disabled={isSavingPlo || !ploDraft.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-45 rounded-md transition-colors"
                >
                  {isSavingPlo && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>{isSavingPlo ? "Đang trích xuất..." : "Lưu chuẩn PLO"}</span>
                </button>
              </div>
            </div>

            {/* 1B: Mẫu bài giảng VUTECH */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragTarget("template");
              }}
              onDragLeave={() => setDragTarget((t) => (t === "template" ? null : t))}
              onDrop={(e) => {
                e.preventDefault();
                setDragTarget(null);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFileRead(f, "template");
              }}
              className={`p-3 rounded-xl border space-y-2.5 transition-colors ${
                dragTarget === "template"
                  ? "bg-blue-50 border-[#1E3A8A] border-dashed ring-2 ring-blue-500/20"
                  : "bg-white border-blue-100 shadow-2xs"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  2. Mẫu bài giảng chuẩn VUTECH
                </span>
                {templateData && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 bg-emerald-100 border border-emerald-200 rounded">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>
                      {templateData.source === "ai"
                        ? "Mẫu AI gợi ý"
                        : "Mẫu tải lên"}
                    </span>
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <div className="p-2 bg-white border border-slate-200 rounded-md space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#1E3A8A]">
                    Chức năng 1: Tải lên mẫu có sẵn
                  </div>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    Giữ nguyên file mẫu gốc · AI xuất tệp{" "}
                    <span className="font-semibold text-slate-700">
                      Tên bài giảng.docx
                    </span>{" "}
                    đúng cấu trúc file mẫu.
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => templateFileRef.current?.click()}
                      disabled={readingFileTarget === "template" || isDesigningTemplate || isPipelineRunning}
                      className="inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 rounded-md transition-colors"
                    >
                      {readingFileTarget === "template" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Upload className="w-3.5 h-3.5 text-blue-200 shrink-0" />
                      )}
                      <span className="truncate">Tải file mẫu mới</span>
                    </button>
                    {confirmDeleteTemplate && templateData ? (
                      <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-md px-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTemplate();
                            setConfirmDeleteTemplate(false);
                          }}
                          className="flex-1 py-1.5 text-[11px] font-bold text-white bg-red-600 hover:bg-red-700 rounded"
                        >
                          Xác nhận xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTemplate(false)}
                          className="px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900"
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTemplate(true)}
                        disabled={!templateData || isPipelineRunning || isDesigningTemplate}
                        className="inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 disabled:opacity-40 rounded-md transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Xóa file mẫu</span>
                      </button>
                    )}
                  </div>
                </div>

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

                <div className="p-2 bg-white border border-slate-200 rounded-md space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#1E3A8A]">
                    Chức năng 2: AI thiết kế (Gợi ý) file mẫu
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void onDesignTemplateWithAI().then(() =>
                        setShowTemplatePreview(true)
                      );
                    }}
                    disabled={isDesigningTemplate}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 rounded-md transition-colors"
                  >
                    {isDesigningTemplate ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-blue-200" />
                    )}
                    <span>
                      {isDesigningTemplate
                        ? "Đang thiết kế mẫu gợi ý..."
                        : "AI thiết kế (Gợi ý) mẫu chuẩn VUTECH"}
                    </span>
                  </button>
                </div>
              </div>

              {templateData && (
                <div className="space-y-2 pt-1">
                  {templateData.source === "upload" && (
                    <div className="flex items-start gap-1.5 p-2 bg-emerald-50 border border-emerald-200 rounded text-[11px] text-emerald-900">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-700" />
                      <span>
                        Đã khóa bảo vệ file mẫu{" "}
                        <strong>{templateData.fileName || "đã tải lên"}</strong>{" "}
                        (không sửa file mẫu gốc).
                        {templateData.detectedHeadings &&
                        templateData.detectedHeadings.length > 0
                          ? ` Đã nhận diện ${templateData.detectedHeadings.length} đề mục cấu trúc.`
                          : ""}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTemplatePreview(!showTemplatePreview)}
                      className="text-xs font-medium text-[#1E3A8A] hover:underline"
                    >
                      {showTemplatePreview
                        ? "Thu gọn xem nhanh"
                        : "Xem nhanh cấu trúc mẫu"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTemplateDraft(templateData.content);
                        setIsTemplateModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded transition-colors"
                    >
                      <Maximize2 className="w-3 h-3" />
                      <span>Xem & Chỉnh sửa / Bổ sung</span>
                    </button>
                  </div>

                  {showTemplatePreview && (
                    <textarea
                      rows={6}
                      value={templateData.content}
                      onChange={(e) => onUpdateTemplateText(e.target.value)}
                      aria-label="Xem và chỉnh sửa nội dung mẫu bài giảng"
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
      <section className="border-b border-blue-200/70">
        <button
          type="button"
          aria-expanded={openTier === 2}
          onClick={() => setOpenTier(2)}
          className={`w-full px-4 py-3 flex items-center justify-between gap-2 text-left transition-all border-l-4 ${
            openTier === 2
              ? "bg-[#0369A1] border-l-sky-200 text-white shadow-xs"
              : "bg-[#EDF2F9] hover:bg-[#E2EAF6] border-l-transparent text-slate-700"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span
              className={`w-6 h-6 rounded-full text-xs font-semibold inline-flex items-center justify-center shrink-0 ${
                openTier === 2
                  ? isTier2Ready
                    ? "bg-emerald-400/20 text-emerald-200 border border-emerald-300/50"
                    : "bg-white text-[#0369A1]"
                  : isTier2Ready
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-white text-slate-600 border border-slate-300"
              }`}
            >
              {isTier2Ready ? "✓" : "2"}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`text-sm font-semibold leading-snug truncate ${
                    openTier === 2 ? "text-white" : "text-slate-800"
                  }`}
                >
                  Tầng 2: Quản lý Học phần giảng dạy
                </span>
                {openTier === 2 && (
                  <span className="px-1.5 py-0.5 rounded bg-white/15 text-[11px] font-semibold text-sky-50 shrink-0">
                    Đang chọn
                  </span>
                )}
              </div>
              <div
                className={`text-xs truncate ${
                  openTier === 2 ? "text-sky-100/90" : "text-slate-500"
                }`}
              >
                {courses.length > 0
                  ? `${courses.length} học phần đã nạp đề cương CLO`
                  : "Thêm môn học & Đề cương chi tiết"}
              </div>
            </div>
          </div>
          {openTier === 2 ? (
            <ChevronDown className="w-4 h-4 text-white shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openTier === 2 && (
          <div className="p-3.5 space-y-3 bg-[#F4FAFE] border-l-4 border-l-[#0369A1]/25 animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-600 tabular-nums">
                Danh sách môn ({courses.length})
              </span>
              <button
                type="button"
                onClick={() => setShowCourseForm(!showCourseForm)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-md transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Thêm môn học mới</span>
              </button>
            </div>

            {showCourseForm && (
              <form
                onSubmit={(e) => void handleCreateCourseSubmit(e)}
                className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg space-y-2.5"
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Mã học phần *
                    </label>
                    <input
                      type="text"
                      value={courseCode}
                      onChange={(e) => setCourseCode(e.target.value)}
                      placeholder="VD: CNTT301"
                      className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Số tín chỉ *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={courseCredits}
                      onChange={(e) => setCourseCredits(Number(e.target.value))}
                      className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tên học phần *
                  </label>
                  <input
                    type="text"
                    value={courseName}
                    onChange={(e) => setCourseName(e.target.value)}
                    placeholder="VD: Kỹ thuật Vi điều khiển & Hệ thống nhúng"
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Khoa chuyên môn VUTECH
                  </label>
                  <select
                    value={courseFaculty}
                    onChange={(e) => setCourseFaculty(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                  >
                    {VUTECH_FACULTIES.map((fac) => (
                      <option key={fac} value={fac}>
                        {fac}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-medium text-slate-700">
                      Đề cương chi tiết môn học *
                    </label>
                    <button
                      type="button"
                      onClick={() => syllabusFileRef.current?.click()}
                      disabled={readingFileTarget === "syllabus"}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1E3A8A] bg-white border border-blue-200 hover:bg-blue-50 rounded"
                    >
                      {readingFileTarget === "syllabus" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Upload className="w-3 h-3" />
                      )}
                      <span>Tải đề cương (.pdf, .docx, .txt)</span>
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
                    placeholder="Dán nội dung Đề cương chi tiết (gồm các CLO và Danh mục chương/bài) để AI tự trích xuất..."
                    className="w-full p-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCourseForm(false)}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isAddingCourse}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 rounded-md"
                  >
                    {isAddingCourse && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>
                      {isAddingCourse
                        ? "AI đang trích xuất CLO..."
                        : "Lưu & Trích xuất CLO"}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {courses.length === 0 ? (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500">
                Chưa có học phần nào. Thầy/Cô bấm <strong>+ Thêm môn học mới</strong> để nạp đề cương chi tiết.
              </div>
            ) : (
              <div className="space-y-2">
                {courses.map((c) => {
                  const isSelected = c.id === selectedCourseId;
                  return (
                    <div
                      key={c.id}
                      className={`p-2.5 rounded-lg border transition-colors ${
                        isSelected
                          ? "bg-blue-50/70 border-[#1E3A8A]"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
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
                          <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                            {c.credits} TC · {c.clos.length} CLO · {c.chapters.length} bài/chương
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {c.faculty}
                          </div>
                        </button>
                        {confirmDeleteCourseId === c.id ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteCourse(c.id);
                                setConfirmDeleteCourseId(null);
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md"
                            >
                              Xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCourseId(null)}
                              className="px-1.5 py-1 text-[11px] text-slate-600 hover:text-slate-900"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCourseId(c.id)}
                            title="Xóa môn học"
                            aria-label={`Xóa môn ${c.name}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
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
          aria-expanded={openTier === 3}
          onClick={() => setOpenTier(3)}
          className={`w-full px-4 py-3 flex items-center justify-between gap-2 text-left transition-all border-l-4 ${
            openTier === 3
              ? "bg-[#3730A3] border-l-indigo-200 text-white shadow-xs"
              : "bg-[#EDF2F9] hover:bg-[#E2EAF6] border-l-transparent text-slate-700"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span
              className={`w-6 h-6 rounded-full text-xs font-semibold inline-flex items-center justify-center shrink-0 ${
                openTier === 3
                  ? isTier3Ready
                    ? "bg-emerald-400/20 text-emerald-200 border border-emerald-300/50"
                    : "bg-white text-[#3730A3]"
                  : isTier3Ready
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-white text-slate-600 border border-slate-300"
              }`}
            >
              {isTier3Ready ? "✓" : "3"}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`text-sm font-semibold leading-snug truncate ${
                    openTier === 3 ? "text-white" : "text-slate-800"
                  }`}
                >
                  Tầng 3: Lịch trình &amp; Soạn bài giảng
                </span>
                {openTier === 3 && (
                  <span className="px-1.5 py-0.5 rounded bg-white/15 text-[11px] font-semibold text-indigo-50 shrink-0">
                    Đang chọn
                  </span>
                )}
              </div>
              <div
                className={`text-xs truncate ${
                  openTier === 3 ? "text-indigo-100/90" : "text-slate-500"
                }`}
              >
                {selectedCourse
                  ? `${selectedCourse.code} · ${lessonTitle.trim() || "Chọn bài giảng"}`
                  : "Chọn môn, lịch dạy & tài liệu nguồn"}
              </div>
            </div>
          </div>
          {openTier === 3 ? (
            <ChevronDown className="w-4 h-4 text-white shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openTier === 3 && (
          <div className="p-3.5 pb-6 space-y-3.5 bg-[#F6F6FE] border-l-4 border-l-[#3730A3]/25 animate-fade-in">
            {/* BƯỚC 1: CHỌN HỌC PHẦN & KIỂM TRA TRẠNG THÁI LỊCH TRÌNH */}
            <div className="space-y-2">
              <label
                htmlFor="tier3-course-select"
                className="block text-xs font-bold text-[#1E3A8A]"
              >
                Bước 1 · Chọn Học phần (từ Tầng 2)
              </label>
              <select
                id="tier3-course-select"
                value={selectedCourseId}
                onChange={(e) => onSelectCourseId(e.target.value)}
                className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              >
                <option value="">-- Chọn học phần giảng dạy --</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name} ({c.credits} TC)
                  </option>
                ))}
              </select>

              {selectedCourse && (
                activeSchedule ? (
                  <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-lg space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-emerald-900 flex flex-wrap items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span>Đã có Lịch trình</span>
                          <span
                            className={`px-1.5 py-0.5 text-[11px] font-semibold rounded border ${
                              activeSchedule.scheduleType === "practice"
                                ? "bg-amber-50 text-amber-900 border-amber-300"
                                : "bg-blue-50 text-[#1E3A8A] border-blue-200"
                            }`}
                          >
                            {activeSchedule.scheduleType === "practice"
                              ? "Thực hành · 4 tiết (4 giờ)"
                              : "Lý thuyết"}
                          </span>
                        </div>
                        <div className="text-[11px] text-emerald-900/85 mt-0.5 tabular-nums">
                          {activeSchedule.scheduledCount}/{activeSchedule.totalCourseSessions} buổi
                          {activeSchedule.totalPeriodsScheduled
                            ? ` (${activeSchedule.totalPeriodsScheduled} tiết · ${activeSchedule.totalHoursScheduled} giờ)`
                            : ""}{" "}
                          · {activeSchedule.startDate} – {activeSchedule.endDate}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {activeSchedule.periods} · {activeSchedule.room} · GV: {activeSchedule.lecturer}
                        </div>
                      </div>
                    </div>
                    {activeSchedule.warningMessage && (
                      <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded p-1.5 flex items-start gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-amber-600" />
                        <span>Thiếu {activeSchedule.shortageCount} buổi. Cần gia hạn ngày kết thúc.</span>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onOpenScheduleBuilder}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-[#1E3A8A] bg-white border border-emerald-300 hover:bg-emerald-50 rounded-md transition-colors"
                      >
                        <CalendarDays className="w-3 h-3" />
                        <span>Xem / Sửa lịch trình</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportCourseSchedule(selectedCourse, activeSchedule)}
                        title="Tải lịch trình theo mẫu gốc"
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors"
                      >
                        <Download className="w-3 h-3" />
                        <span>Tải .{activeSchedule.template.fileType}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
                    <div className="text-[11px] text-amber-900 leading-snug">
                      Học phần <strong>{selectedCourse.code}</strong> chưa có Lịch trình giảng dạy.
                    </div>
                    <button
                      type="button"
                      onClick={onOpenScheduleBuilder}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-md transition-colors"
                    >
                      <CalendarDays className="w-3.5 h-3.5 text-blue-200" />
                      <span>Bước 2: Tạo Lịch trình giảng dạy</span>
                    </button>
                  </div>
                )
              )}
            </div>

            {/* BƯỚC 3: TẠO BÀI GIẢNG */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="text-xs font-bold text-[#1E3A8A]">
                Bước 3 · Chọn bài giảng &amp; Cấu hình nguồn dữ liệu
              </div>

              {activeSchedule && activeSchedule.rows.length > 0 ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="tier3-schedule-lesson-select"
                    className="block text-[11px] font-semibold text-slate-700"
                  >
                    Chọn bài giảng từ Lịch trình (Bước 2) *
                  </label>
                  <select
                    id="tier3-schedule-lesson-select"
                    value={selectedScheduleSessionNumber ?? ""}
                    onChange={(e) => {
                      const num = Number(e.target.value);
                      const row = activeSchedule.rows.find((r) => r.sessionNumber === num) || null;
                      onSelectScheduleRow(row);
                    }}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                  >
                    <option value="">-- Chọn buổi / bài giảng trong lịch trình --</option>
                    {activeSchedule.rows
                      .filter((r) => !r.isSectionHeader)
                      .map((r) => (
                        <option key={r.sessionNumber} value={r.sessionNumber}>
                          Bài {r.sessionNumber} ({r.date}) — {r.lessonContent}
                          {r.durationHours ? ` (${r.durationHours} giờ)` : ""}
                        </option>
                      ))}
                  </select>
                  {selectedScheduleRow && (
                    <div className="p-2 bg-blue-50 border border-blue-200 rounded-md text-[11px] text-[#1E3A8A] tabular-nums">
                      <strong>Buổi {selectedScheduleRow.sessionNumber}</strong> · {selectedScheduleRow.dayLabel}, {selectedScheduleRow.date} ·{" "}
                      <strong>{selectedScheduleRow.periods}</strong> (
                      {selectedScheduleRow.durationMinutes ??
                        (activeSchedule.scheduleType === "practice"
                          ? 240
                          : selectedScheduleRow.periodCount * 50)}{" "}
                      phút dự kiến) · {selectedScheduleRow.room}
                    </div>
                  )}
                </div>
              ) : (
                selectedCourse && selectedCourse.chapters.length > 0 && (
                  <div>
                    <label
                      htmlFor="tier3-chapter-select"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Chọn nhanh Bài/Chương từ Đề cương (Tầng 2)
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
                )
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
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                />
              </div>
            </div>

            {/* TÀI LIỆU BÀI GIẢNG (3 THÀNH PHẦN) */}
            <div className="space-y-3 pt-1">
              <div className="text-[11px] font-bold text-slate-700 border-b border-slate-200 pb-1">
                Thứ tự ưu tiên nguồn: Kịch bản GV → Tài liệu chính → Tài liệu tham khảo
              </div>

              {/* 1. Tài liệu chính - Chỉ tải 1 lần */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragTarget("main_textbook");
                }}
                onDragLeave={() => setDragTarget((t) => (t === "main_textbook" ? null : t))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragTarget(null);
                  const f = e.dataTransfer.files?.[0];
                  if (f) void handleFileRead(f, "main_textbook");
                }}
                className={`p-3 rounded-xl border space-y-2 transition-colors ${
                  dragTarget === "main_textbook"
                    ? "bg-blue-50 border-[#1E3A8A] border-dashed ring-2 ring-blue-500/20"
                    : "bg-white border-blue-100 shadow-2xs"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    1. Tài liệu chính (Giáo trình / Sách)
                  </span>
                  {mainTextbookText.trim() ? (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800 bg-emerald-100 border border-emerald-200 rounded shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Chỉ tải 1 lần</span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-slate-500 shrink-0">
                      Lưu theo học phần
                    </span>
                  )}
                </div>

                {mainTextbookText.trim() ? (
                  <div className="space-y-1.5">
                    <div className="p-2 bg-white border border-emerald-200 rounded-md flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-emerald-900 truncate">
                          {mainTextbookFileName || "Giáo trình chính đã lưu"}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {mainTextbookText.trim().length.toLocaleString("vi-VN")} ký tự · Tự động dùng cho các bài tiếp theo
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => mainTextbookFileRef.current?.click()}
                        disabled={readingFileTarget === "main_textbook"}
                        className="px-2 py-1 text-[11px] font-medium text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded shrink-0"
                      >
                        Đổi tệp
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMainTextbookEditor(!showMainTextbookEditor)}
                      className="text-[11px] font-medium text-[#1E3A8A] hover:underline"
                    >
                      {showMainTextbookEditor
                        ? "Thu gọn nội dung giáo trình"
                        : "Xem / chỉnh sửa nội dung tài liệu chính"}
                    </button>
                    {showMainTextbookEditor && (
                      <textarea
                        rows={4}
                        value={mainTextbookText}
                        onChange={(e) =>
                          onSaveMainTextbook(e.target.value, mainTextbookFileName)
                        }
                        className="w-full p-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                      />
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => mainTextbookFileRef.current?.click()}
                      disabled={readingFileTarget === "main_textbook"}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#1E3A8A] bg-white border border-blue-200 hover:bg-blue-50 rounded-md transition-colors"
                    >
                      {readingFileTarget === "main_textbook" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>Tải tài liệu chính (.pdf, .docx, .txt)</span>
                    </button>
                    <textarea
                      rows={3}
                      value={mainTextbookText}
                      onChange={(e) =>
                        onSaveMainTextbook(e.target.value, mainTextbookFileName)
                      }
                      placeholder="Hoặc dán nội dung giáo trình/sách chính vào đây (lưu cố định dùng nhiều lần)..."
                      className="w-full p-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                    />
                  </div>
                )}

                <input
                  ref={mainTextbookFileRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileRead(f, "main_textbook");
                    e.target.value = "";
                  }}
                />
              </div>

              {/* 2. Tài liệu bổ sung - Tải lên khi cần */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragTarget("supplementary");
                }}
                onDragLeave={() => setDragTarget((t) => (t === "supplementary" ? null : t))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragTarget(null);
                  if (e.dataTransfer.files?.length) {
                    void handleSupplementaryFiles(e.dataTransfer.files);
                  }
                }}
                className={`p-3 rounded-xl border space-y-2 transition-colors ${
                  dragTarget === "supplementary"
                    ? "bg-blue-50 border-[#1E3A8A] border-dashed ring-2 ring-blue-500/20"
                    : "bg-white border-blue-100 shadow-2xs"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    2. Tài liệu bổ sung (tải khi cần)
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {supplementaryDocs.length} tệp
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => supplementaryFileRef.current?.click()}
                    disabled={readingFileTarget === "supplementary"}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
                  >
                    {readingFileTarget === "supplementary" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5 text-[#1E3A8A]" />
                    )}
                    <span>Tải file bổ trợ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRefNoteForm(!showRefNoteForm)}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md transition-colors shrink-0"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Dán link/case</span>
                  </button>
                </div>
                {showRefNoteForm && (
                  <div className="p-2 bg-white border border-blue-200 rounded-md space-y-1.5">
                    <textarea
                      rows={3}
                      value={refNoteDraft}
                      onChange={(e) => setRefNoteDraft(e.target.value)}
                      placeholder="Dán link bài báo, số liệu thực tiễn hoặc tóm tắt case study..."
                      className="w-full p-1.5 text-[11px] bg-slate-50 border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowRefNoteForm(false);
                          setRefNoteDraft("");
                        }}
                        className="px-2 py-1 text-[11px] text-slate-600"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const clean = refNoteDraft.trim();
                          if (!clean) return;
                          onAddSupplementaryDocs([
                            {
                              id: `supp_note_${Date.now()}`,
                              fileName: clean.startsWith("http")
                                ? `Liên kết: ${clean.slice(0, 38)}`
                                : `Ghi chú tham khảo (${new Date().toLocaleDateString("vi-VN")})`,
                              text: clean,
                              addedAt: Date.now(),
                            },
                          ]);
                          setRefNoteDraft("");
                          setShowRefNoteForm(false);
                        }}
                        className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#1E3A8A] rounded"
                      >
                        Thêm nguồn
                      </button>
                    </div>
                  </div>
                )}
                <input
                  ref={supplementaryFileRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx,.txt,.md"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) void handleSupplementaryFiles(e.target.files);
                    e.target.value = "";
                  }}
                />

                {supplementaryDocs.length > 0 && (
                  <div className="space-y-1.5">
                    {supplementaryDocs.map((docItem) => {
                      const isExpanded = expandedSuppId === docItem.id;
                      return (
                        <div
                          key={docItem.id}
                          className="p-2 bg-white border border-slate-200 rounded-md space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSuppId(isExpanded ? null : docItem.id)
                              }
                              className="min-w-0 flex-1 text-left flex items-center gap-1.5"
                            >
                              <FileText className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                              <span className="text-[11px] font-medium text-slate-800 truncate">
                                {docItem.fileName}
                              </span>
                              <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                                ({docItem.text.length.toLocaleString("vi-VN")} kt)
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveSupplementaryDoc(docItem.id)}
                              aria-label={`Xóa tài liệu bổ sung ${docItem.fileName}`}
                              className="p-0.5 text-slate-400 hover:text-red-600 rounded shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {isExpanded && (
                            <div className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-700 max-h-28 overflow-y-auto whitespace-pre-line">
                              {docItem.text.slice(0, 1200)}
                              {docItem.text.length > 1200 ? "..." : ""}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 3. Ý tưởng giảng dạy & Kịch bản bổ sung */}
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                <label
                  htmlFor="tier3-lecturer-ideas"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-800"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>3. Ý tưởng giảng dạy & Kịch bản bổ sung</span>
                </label>
                <textarea
                  id="tier3-lecturer-ideas"
                  rows={4}
                  value={lecturerIdeas}
                  onChange={(e) => onLecturerIdeasChange(e.target.value)}
                  placeholder="Nhập ý tưởng sư phạm, tình huống thực tế muốn lồng ghép, kịch bản dẫn nhập/video vi mô, hoặc yêu cầu trọng tâm riêng cho bài giảng..."
                  className="w-full p-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                />
              </div>
            </div>

            {!hasAnyLessonSource && (
              <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg space-y-2 text-[11px] text-amber-950">
                <div className="font-semibold flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Cả 3 nguồn (Tài liệu chính, Tài liệu tham khảo, Ý tưởng GV) đang trống. Vui lòng cung cấp ít nhất 01 nguồn hoặc xác nhận cho phép AI sinh theo kiến thức chuẩn &amp; đề cương Tầng 2.
                  </span>
                </div>
                <label className="flex items-start gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allowStandardKnowledgeFallback}
                    onChange={(e) => onToggleStandardKnowledgeFallback(e.target.checked)}
                    className="mt-0.5 accent-[#1E3A8A]"
                  />
                  <span className="font-medium text-amber-950">
                    Xác nhận cho phép sinh dựa trên kiến thức chuẩn và đề cương Tầng 2.
                  </span>
                </label>
              </div>
            )}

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
                <span className={templateData ? "text-emerald-700 font-medium truncate" : "text-amber-800 font-medium"}>
                  {templateData
                    ? `✓ Mẫu hiện hành: ${templateData.fileName || (templateData.source === "ai" ? "Mẫu thiết kế AI VUTECH" : "Đã nạp")}`
                    : "• Chưa có Mẫu bài giảng VUTECH"}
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
                    isTier3Ready
                      ? "text-emerald-700 font-medium"
                      : "text-amber-800 font-medium"
                  }
                >
                  {isTier3Ready
                    ? "✓ Đã đủ Tên bài & Tài liệu/Ý tưởng bài giảng"
                    : "• Cần nhập Tên bài & Tài liệu chính / Bổ sung / Ý tưởng"}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onLaunchAgents}
              disabled={isPipelineRunning}
              className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 rounded-xl transition-colors shadow-2xs"
            >
              {isPipelineRunning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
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

      {isTemplateModalOpen && templateData && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem và chỉnh sửa mẫu bài giảng chuẩn VUTECH"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsTemplateModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4 animate-fade-in"
        >
          <div className="w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden animate-slide-up">
            <div className="px-5 py-4 bg-[#EDF2FA] border-b border-blue-200/80 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {templateData.source === "upload"
                    ? `Cấu trúc mẫu (${templateData.fileName || "file mẫu hiện hành"})`
                    : "Mẫu bài giảng AI gợi ý chuẩn VUTECH"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {templateData.source === "upload"
                    ? "Bản mẫu gốc được giữ nguyên vẹn. Thầy/Cô có thể xem hoặc bổ sung yêu cầu cấu trúc trước khi xuất .docx."
                    : "Thầy/Cô có thể xem, chỉnh sửa hoặc bổ sung thêm đề mục cho mẫu AI gợi ý."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsTemplateModalOpen(false)}
                aria-label="Đóng cửa sổ xem mẫu"
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 flex-1 overflow-y-auto">
              {extractTemplateHeadings(templateDraft).length > 0 && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-[11px] font-bold text-[#1E3A8A] mb-1.5">
                    Cấu trúc đề mục nhận diện được ({extractTemplateHeadings(templateDraft).length} mục):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {extractTemplateHeadings(templateDraft).map((hd, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 text-[11px] bg-white border border-slate-200 rounded text-slate-700"
                      >
                        {hd}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Nội dung & Cấu trúc khung mẫu bài giảng
                </label>
                <textarea
                  rows={16}
                  value={templateDraft}
                  onChange={(e) => setTemplateDraft(e.target.value)}
                  className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                />
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsTemplateModalOpen(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateTemplateText(templateDraft);
                  setIsTemplateModalOpen(false);
                }}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg"
              >
                Lưu chỉnh sửa / bổ sung
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
