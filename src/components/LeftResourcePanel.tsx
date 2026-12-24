import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  Eye,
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
  DigitalMaterial,
  PloMatrixData,
  QualityLoopConfig,
  ScheduleRow,
  SupplementaryMaterialItem,
  TemplatePlaceholderSlot,
  VutechTemplateData,
} from "../types/vutech";
import {
  extractTemplateHeadings,
  extractTextFromUploadedFile,
  readUploadedTemplateFile,
} from "../utils/fileReader";
import { getPloSetDisplayName } from "../utils/storage";
import { ExpandableTextarea } from "./ExpandableTextarea";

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
  ploSets: PloMatrixData[];
  templateData: VutechTemplateData | null;
  templateLibrary: VutechTemplateData[];
  courses: CourseItem[];
  materials: DigitalMaterial[];
  selectedCourseId: string;
  selectedScheduleSessionNumber: number | null;
  lessonTitle: string;
  mainTextbookText: string;
  mainTextbookFileName?: string;
  supplementaryDocs: SupplementaryMaterialItem[];
  lecturerIdeas: string;
  allowStandardKnowledgeFallback: boolean;
  qualityLoopConfig: QualityLoopConfig;
  isDesigningTemplate: boolean;
  isAddingCourse: boolean;
  isPipelineRunning: boolean;
  errorMessage?: string | null;
  onSavePlo: (
    rawText: string,
    fileName?: string,
    options?: { label?: string; saveAsNew?: boolean }
  ) => Promise<void>;
  onSelectPloSet: (ploSetId: string) => void;
  onDeletePloSet: (ploSetId: string) => void;
  onUploadTemplate: (payload: {
    content: string;
    fileName?: string;
    originalDocxBase64?: string;
    detectedHeadings?: string[];
    detectedPlaceholders?: TemplatePlaceholderSlot[];
  }) => void;
  onSelectTemplate: (templateId: string) => void;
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
  onQualityLoopConfigChange: (next: QualityLoopConfig) => void;
  onLaunchAgents: () => void;
  onOpenSavedMaterial: (materialId: string) => void;
  onNotifyError: (message: string) => void;
  desktopWidthPx?: number;
  activeTierSignal?: { tier: 1 | 2 | 3; seq: number } | null;
}

export const LeftResourcePanel: React.FC<LeftResourcePanelProps> = ({
  ploData,
  ploSets,
  templateData,
  templateLibrary,
  courses,
  materials,
  selectedCourseId,
  selectedScheduleSessionNumber,
  lessonTitle,
  mainTextbookText,
  mainTextbookFileName,
  supplementaryDocs,
  lecturerIdeas,
  allowStandardKnowledgeFallback,
  qualityLoopConfig,
  isDesigningTemplate,
  isAddingCourse,
  isPipelineRunning,
  errorMessage,
  onSavePlo,
  onSelectPloSet,
  onDeletePloSet,
  onUploadTemplate,
  onSelectTemplate,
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
  onQualityLoopConfigChange,
  onLaunchAgents,
  onOpenSavedMaterial,
  onNotifyError,
  desktopWidthPx,
  activeTierSignal,
}) => {
  const [openTier, setOpenTier] = useState<1 | 2 | 3>(1);
  const [ploDraft, setPloDraft] = useState(ploData?.rawText || "");
  const [ploFileDraft, setPloFileDraft] = useState<string | undefined>(ploData?.fileName);
  const [ploLabelDraft, setPloLabelDraft] = useState(ploData?.label || "");
  const [isCreatingNewPlo, setIsCreatingNewPlo] = useState(false);
  const [confirmDeletePloId, setConfirmDeletePloId] = useState<string | null>(null);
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
  const [syllabusAutoFilledHint, setSyllabusAutoFilledHint] = useState<string | null>(null);
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const pendingExpandAddedCourseRef = useRef(false);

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
    if (pendingExpandAddedCourseRef.current && selectedCourseId) {
      setExpandedCourseId(selectedCourseId);
      pendingExpandAddedCourseRef.current = false;
    }
  }, [selectedCourseId, courses.length]);

  useEffect(() => {
    if (isCreatingNewPlo) return;
    setPloDraft(ploData?.rawText || "");
    setPloFileDraft(ploData?.fileName);
    setPloLabelDraft(ploData ? getPloSetDisplayName(ploData) : "");
  }, [ploData?.id, ploData?.savedAt, isCreatingNewPlo]);

  const normalizeLessonName = (val: string) =>
    val
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();

  const savedMaterialsForSelectedCourse = selectedCourseId
    ? materials.filter((m) => m.courseId === selectedCourseId)
    : materials;

  const hasSavedLessonByTitle = (title: string) => {
    const norm = normalizeLessonName(title);
    if (!norm) return false;
    return savedMaterialsForSelectedCourse.some(
      (m) => normalizeLessonName(m.lessonTitle) === norm
    );
  };

  const matchingSavedMaterials = (() => {
    const norm = normalizeLessonName(lessonTitle);
    if (!norm) return [];
    return savedMaterialsForSelectedCourse
      .filter((m) => normalizeLessonName(m.lessonTitle) === norm)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  })();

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
          detectedPlaceholders: parsedTemplate.detectedPlaceholders,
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

        const filledLabels: string[] = [];
        const headText = text.slice(0, 3000);

        if (!courseCode.trim()) {
          const codeMatch = headText.match(
            /M[aã]\s*(?:h[oọ]c\s*ph[aầ]n|m[oô]n\s*h[oọ]c|HP)\s*[:\-–]\s*([A-Z0-9][A-Z0-9._-]{2,15})/i
          );
          if (codeMatch?.[1]) {
            setCourseCode(codeMatch[1].trim().toUpperCase());
            filledLabels.push("Mã học phần");
          }
        }

        const creditMatch = headText.match(
          /(?:S[oố]\s*t[ií]n\s*ch[iỉ]|T[ií]n\s*ch[iỉ])\s*[:\-–]?\s*(\d{1,2})\b/i
        );
        if (creditMatch?.[1]) {
          const parsedCredits = Number(creditMatch[1]);
          if (parsedCredits >= 1 && parsedCredits <= 10) {
            setCourseCredits(parsedCredits);
            filledLabels.push("Số tín chỉ");
          }
        }

        if (!courseName.trim()) {
          const nameMatch = headText.match(
            /T[eê]n\s*(?:h[oọ]c\s*ph[aầ]n|m[oô]n\s*h[oọ]c)(?:\s*\([^)]*\))?\s*[:\-–]\s*([^\r\n]{3,120})/i
          );
          const cleanedNameFromText = nameMatch?.[1]
            ?.split(/\s+(?:M[aã]\s*(?:h[oọ]c\s*ph[aầ]n|HP)|T[eê]n\s*ti[eế]ng\s*Anh|S[oố]\s*t[ií]n\s*ch[iỉ])\b/i)[0]
            ?.trim();
          if (cleanedNameFromText && cleanedNameFromText.length >= 3) {
            setCourseName(cleanedNameFromText);
            filledLabels.push("Tên học phần");
          } else {
            const guessedName = file.name
              .replace(/\.[^.]+$/, "")
              .replace(/[_-]+/g, " ")
              .replace(/^(de cuong|dcct|syllabus)\s*/i, "")
              .trim();
            if (guessedName.length >= 3) {
              setCourseName(guessedName);
              filledLabels.push("Tên học phần");
            }
          }
        }

        setSyllabusAutoFilledHint(
          filledLabels.length > 0
            ? `Đã tự điền gợi ý: ${filledLabels.join(", ")} — Thầy/Cô kiểm tra lại trước khi lưu.`
            : "Đã đọc nội dung đề cương — Thầy/Cô điền Mã học phần và Tên học phần bên dưới."
        );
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

  const handleSavePloClick = async (saveAsNew = false) => {
    const clean = ploDraft.trim();
    if (!clean) {
      onNotifyError("Thầy/Cô vui lòng tải tệp hoặc dán nội dung Chuẩn đầu ra PLO trước khi lưu.");
      return;
    }
    setIsSavingPlo(true);
    try {
      await onSavePlo(clean, ploFileDraft, {
        label: ploLabelDraft.trim() || ploFileDraft || undefined,
        saveAsNew: saveAsNew || isCreatingNewPlo,
      });
      setIsCreatingNewPlo(false);
    } finally {
      setIsSavingPlo(false);
    }
  };

  const handleCreateCourseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!syllabusText.trim()) {
      onNotifyError(
        "Bước 1: Thầy/Cô vui lòng tải tệp hoặc dán nội dung Đề cương chi tiết môn học trước."
      );
      return;
    }
    if (!courseCode.trim() || !courseName.trim()) {
      onNotifyError(
        "Bước 2: Thầy/Cô vui lòng nhập đầy đủ Mã học phần và Tên học phần."
      );
      return;
    }
    try {
      pendingExpandAddedCourseRef.current = true;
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
      setSyllabusAutoFilledHint(null);
      setShowCourseForm(false);
    } catch {
      pendingExpandAddedCourseRef.current = false;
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
              { tier: 1 as const, label: "1. Nền tảng", done: isTier1Ready },
              { tier: 2 as const, label: "2. Học phần", done: isTier2Ready },
              { tier: 3 as const, label: "3. Soạn bài", done: isTier3Ready },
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
                    ? "bg-[#1E3A8A] text-white shadow-xs"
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
              <div
                className={`text-sm font-semibold leading-snug truncate ${
                  openTier === 1 ? "text-white" : "text-slate-800"
                }`}
              >
                Tầng 1: Chuẩn PLO &amp; Mẫu bài giảng
              </div>
              <div
                className={`text-xs truncate mt-0.5 ${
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
                {ploSets.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 bg-emerald-100 border border-emerald-200 rounded">
                    <Database className="w-3 h-3" />
                    <span>{ploSets.length} bộ đã lưu</span>
                  </span>
                )}
              </div>

              {/* Bộ chọn Thư viện PLO đã lưu trong DB */}
              {ploSets.length > 0 && (
                <div className="p-2 bg-slate-50 border border-blue-100 rounded-lg space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <label
                      htmlFor="tier1-plo-library-select"
                      className="text-[11px] font-semibold text-[#1E3A8A]"
                    >
                      Chọn bộ PLO đã lưu (không phải nạp lại)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreatingNewPlo(true);
                        setPloLabelDraft("");
                        setPloDraft("");
                        setPloFileDraft(undefined);
                      }}
                      className="text-[11px] font-semibold text-[#1E3A8A] hover:underline shrink-0"
                    >
                      + Bộ PLO mới
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      id="tier1-plo-library-select"
                      value={isCreatingNewPlo ? "" : ploData?.id || ""}
                      onChange={(e) => {
                        const id = e.target.value;
                        if (!id) return;
                        setIsCreatingNewPlo(false);
                        setConfirmDeletePloId(null);
                        onSelectPloSet(id);
                      }}
                      className="flex-1 min-w-0 h-8 px-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                    >
                      {isCreatingNewPlo && (
                        <option value="">-- Đang nhập bộ PLO mới --</option>
                      )}
                      {ploSets.map((item) => (
                        <option key={item.id} value={item.id}>
                          {getPloSetDisplayName(item)} ({item.ploItems.length} PLO)
                        </option>
                      ))}
                    </select>
                    {!isCreatingNewPlo && ploData?.id && (
                      confirmDeletePloId === ploData.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeletePloSet(ploData.id!);
                            setConfirmDeletePloId(null);
                          }}
                          className="h-8 px-2 text-[11px] font-bold text-white bg-red-600 hover:bg-red-700 rounded-md shrink-0"
                        >
                          Xóa?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePloId(ploData.id!)}
                          title="Xóa bộ PLO đang chọn khỏi thư viện"
                          aria-label="Xóa bộ PLO đang chọn"
                          className="h-8 w-8 inline-flex items-center justify-center text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 rounded-md shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}

              <div>
                <input
                  type="text"
                  value={ploLabelDraft}
                  onChange={(e) => setPloLabelDraft(e.target.value)}
                  placeholder="Tên gợi nhớ bộ PLO (VD: CNTT K2025, Cơ khí Ô tô...)"
                  aria-label="Tên gợi nhớ bộ PLO"
                  className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                />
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

              <ExpandableTextarea
                rows={4}
                value={ploDraft}
                onChange={setPloDraft}
                modalTitle="Tầng 1 · Chương trình đào tạo & Chuẩn đầu ra (PLO)"
                modalSubtitle="Dán hoặc chỉnh sửa danh mục chuẩn đầu ra PLO và ma trận đóng góp học phần"
                placeholder="Dán Danh mục Chuẩn đầu ra PLO và Ma trận đóng góp học phần tại đây..."
              />

              {!isCreatingNewPlo && ploData && ploData.ploItems.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {ploData.ploItems.slice(0, 8).map((item, idx) => (
                    <span
                      key={idx}
                      title={item.description}
                      className="px-1.5 py-0.5 text-[10px] font-semibold bg-blue-50 text-[#1E3A8A] border border-blue-200 rounded"
                    >
                      {item.code}
                    </span>
                  ))}
                  {ploData.ploItems.length > 8 && (
                    <span className="text-[10px] text-slate-500 self-center">
                      +{ploData.ploItems.length - 8} PLO
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {isCreatingNewPlo
                    ? "Đang soạn bộ PLO mới"
                    : ploData
                      ? `${ploData.ploItems.length} PLO đã trích xuất`
                      : "Chưa lưu chuẩn PLO"}
                </span>
                <div className="flex items-center gap-1.5">
                  {isCreatingNewPlo && ploSets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsCreatingNewPlo(false)}
                      className="px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      Hủy
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleSavePloClick(false)}
                    disabled={isSavingPlo || !ploDraft.trim()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-45 rounded-md transition-colors"
                  >
                    {isSavingPlo && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>
                      {isSavingPlo
                        ? "Đang trích xuất..."
                        : isCreatingNewPlo || ploSets.length === 0
                          ? "Lưu bộ PLO mới"
                          : "Cập nhật bộ này"}
                    </span>
                  </button>
                </div>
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
                {templateLibrary.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 bg-emerald-100 border border-emerald-200 rounded">
                    <Database className="w-3 h-3" />
                    <span>{templateLibrary.length} mẫu đã lưu</span>
                  </span>
                )}
              </div>

              {/* Bộ chọn Thư viện Mẫu bài giảng đã lưu trong DB */}
              {templateLibrary.length > 0 && (
                <div className="p-2 bg-slate-50 border border-blue-100 rounded-lg space-y-1.5">
                  <label
                    htmlFor="tier1-template-library-select"
                    className="block text-[11px] font-semibold text-[#1E3A8A]"
                  >
                    Chọn mẫu đã lưu (tải thêm không ghi đè mẫu cũ)
                  </label>
                  <select
                    id="tier1-template-library-select"
                    value={templateData?.templateId || ""}
                    disabled={isPipelineRunning || isDesigningTemplate}
                    onChange={(e) => {
                      if (e.target.value) {
                        setConfirmDeleteTemplate(false);
                        onSelectTemplate(e.target.value);
                      }
                    }}
                    className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                  >
                    {templateLibrary.map((tpl) => {
                      const title =
                        tpl.label ||
                        tpl.fileName ||
                        (tpl.source === "ai"
                          ? "Mẫu thiết kế AI VUTECH"
                          : "Mẫu bài giảng VUTECH");
                      return (
                        <option key={tpl.templateId} value={tpl.templateId}>
                          {title} ({tpl.source === "ai" ? "AI" : "Tải lên"} ·{" "}
                          {tpl.detectedHeadings?.length || 0} mục)
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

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
                    <ExpandableTextarea
                      rows={4}
                      value={templateData.content}
                      onChange={onUpdateTemplateText}
                      modalTitle="Chỉnh sửa cấu trúc mẫu bài giảng VUTECH"
                      modalSubtitle="Xem và tinh chỉnh nội dung khung mẫu chuẩn trên màn hình rộng"
                      ariaLabel="Xem và chỉnh sửa nội dung mẫu bài giảng"
                      mono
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
              ? "bg-[#1E3A8A] border-l-sky-300 text-white shadow-xs"
              : "bg-[#EDF2F9] hover:bg-[#E2EAF6] border-l-transparent text-slate-700"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span
              className={`w-6 h-6 rounded-full text-xs font-semibold inline-flex items-center justify-center shrink-0 ${
                openTier === 2
                  ? isTier2Ready
                    ? "bg-emerald-400/20 text-emerald-200 border border-emerald-300/50"
                    : "bg-white text-[#1E3A8A]"
                  : isTier2Ready
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-white text-slate-600 border border-slate-300"
              }`}
            >
              {isTier2Ready ? "✓" : "2"}
            </span>
            <div className="min-w-0 flex-1">
              <div
                className={`text-sm font-semibold leading-snug truncate ${
                  openTier === 2 ? "text-white" : "text-slate-800"
                }`}
              >
                Tầng 2: Học phần &amp; Đề cương chi tiết
              </div>
              <div
                className={`text-xs truncate mt-0.5 ${
                  openTier === 2 ? "text-blue-100/90" : "text-slate-500"
                }`}
              >
                {courses.length > 0
                  ? `${courses.length} học phần · Đã bóc tách CLO & chương`
                  : "Nạp Đề cương (Mẫu 4) để lấy CLO & bài học"}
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
          <div className="p-3.5 space-y-3 bg-[#F7FAFF] border-l-4 border-l-[#1E3A8A]/25 animate-fade-in">
            {/* Hướng dẫn ngắn rõ vai trò của Tầng 2 */}
            <div className="p-2.5 bg-white border border-blue-200/80 rounded-lg text-[11px] text-slate-700 leading-relaxed space-y-1">
              <div className="font-semibold text-[#1E3A8A]">
                Tầng 2 dùng để khai báo môn học từ Đề cương chi tiết (Mẫu 4)
              </div>
              <p className="text-slate-600">
                Nạp 1 lần cho cả học kỳ — AI tự bóc tách <strong>Chuẩn đầu ra (CLO)</strong> và{" "}
                <strong>Danh sách chương/bài</strong>. Sau khi lưu, chuyển sang{" "}
                <strong>Tầng 3</strong> để lập lịch dạy và soạn bài giảng.
              </p>
            </div>

            {courses.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 tabular-nums">
                  Học phần đã lưu ({courses.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowCourseForm((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    showCourseForm
                      ? "text-slate-700 bg-white border border-slate-300 hover:bg-slate-100"
                      : "text-white bg-[#1E3A8A] hover:bg-[#1E40AF]"
                  }`}
                >
                  {showCourseForm ? (
                    <>
                      <X className="w-3.5 h-3.5" />
                      <span>Đóng biểu mẫu</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm học phần mới</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {(courses.length === 0 || showCourseForm) && (
              <form
                onSubmit={(e) => void handleCreateCourseSubmit(e)}
                className="p-3 bg-white border border-blue-200 rounded-xl shadow-2xs space-y-3"
              >
                {/* BƯỚC 1: NẠP ĐỀ CƯƠNG TRƯỚC (HỖ TRỢ KÉO THẢ & TỰ ĐIỀN THÔNG TIN) */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragTarget("syllabus");
                  }}
                  onDragLeave={() =>
                    setDragTarget((t) => (t === "syllabus" ? null : t))
                  }
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragTarget(null);
                    const f = e.dataTransfer.files?.[0];
                    if (f) void handleFileRead(f, "syllabus");
                  }}
                  className={`p-2.5 rounded-lg border space-y-2 transition-colors ${
                    dragTarget === "syllabus"
                      ? "bg-blue-50 border-[#1E3A8A] border-dashed ring-2 ring-blue-500/20"
                      : "bg-blue-50/50 border-blue-200/80"
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-[#1E3A8A]">
                      Bước 1 · Tải hoặc dán Đề cương chi tiết (Mẫu 4) *
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      Chọn tệp Đề cương có phần <strong>CLO</strong> và <strong>bảng phân bổ chương/bài</strong> để hệ thống tự đọc.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => syllabusFileRef.current?.click()}
                      disabled={readingFileTarget === "syllabus"}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-white border border-blue-300 hover:bg-blue-50 rounded-md transition-colors"
                    >
                      {readingFileTarget === "syllabus" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>Tải file Đề cương (.docx, .pdf, .txt)</span>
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
                    <div className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-1 truncate">
                      ✓ Đã tải: {syllabusFileName}
                    </div>
                  )}
                  {syllabusAutoFilledHint && (
                    <div className="text-[11px] text-[#1E3A8A] leading-snug">
                      {syllabusAutoFilledHint}
                    </div>
                  )}

                  <ExpandableTextarea
                    rows={4}
                    value={syllabusText}
                    onChange={setSyllabusText}
                    modalTitle="Tầng 2 · Đề cương chi tiết học phần (Mẫu 4)"
                    modalSubtitle="Dán đầy đủ danh sách CLO, thang Bloom, danh mục chương/bài và cột số giờ để AI trích xuất chính xác"
                    placeholder="Hoặc dán trực tiếp nội dung Đề cương chi tiết (gồm bảng CLO và danh mục chương/bài) vào đây..."
                  />
                </div>

                {/* BƯỚC 2: KIỂM TRA THÔNG TIN HỌC PHẦN */}
                <div className="space-y-2.5 pt-1 border-t border-slate-100">
                  <div className="text-xs font-bold text-[#1E3A8A]">
                    Bước 2 · Kiểm tra thông tin Học phần
                  </div>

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
                </div>

                {/* BƯỚC 3: LƯU & TRÍCH XUẤT */}
                <div className="flex items-center justify-end gap-2 pt-1.5 border-t border-slate-100">
                  {courses.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowCourseForm(false)}
                      className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                    >
                      Hủy
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isAddingCourse}
                    className="inline-flex items-center justify-center gap-1.5 min-h-9 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {isAddingCourse && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                    <span>
                      {isAddingCourse
                        ? "AI đang trích xuất CLO..."
                        : "Lưu & Trích xuất CLO (1 API)"}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {courses.length > 0 && (
              <div className="space-y-2">
                {courses.map((c) => {
                  const isSelected = c.id === selectedCourseId;
                  const isExpanded = expandedCourseId === c.id;
                  return (
                    <div
                      key={c.id}
                      className={`p-2.5 rounded-lg border transition-colors ${
                        isSelected
                          ? "bg-blue-50/80 border-[#1E3A8A] shadow-2xs"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCourseId(c.id);
                            setExpandedCourseId((prev) => (prev === c.id ? null : c.id));
                          }}
                          className="text-left min-w-0 flex-1"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-[#1E3A8A] truncate">
                              {c.code} · {c.name}
                            </span>
                            {isSelected && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#1E3A8A] text-white rounded shrink-0">
                                Đang chọn
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums flex flex-wrap items-center gap-1.5">
                            <span>
                              {c.credits} TC · {c.clos.length} CLO · {c.chapters.length} bài/chương
                            </span>
                            {c.schedule && (
                              <span className="px-1.5 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                                ✓ Đã có lịch ({c.schedule.scheduledCount} buổi)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {c.faculty}
                            {c.syllabusFileName ? ` · ${c.syllabusFileName}` : ""}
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
                            title="Xóa học phần"
                            aria-label={`Xóa môn ${c.name}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Chi tiết CLO & Danh mục chương/bài đã trích xuất */}
                      {isExpanded && (
                        <div className="mt-2.5 pt-2.5 border-t border-blue-200/70 space-y-2 text-[11px]">
                          <div className="space-y-1">
                            <div className="font-semibold text-slate-700">
                              Chuẩn đầu ra đã trích xuất ({c.clos.length} CLO):
                            </div>
                            {c.clos.length > 0 ? (
                              <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                                {c.clos.map((clo, idx) => (
                                  <div
                                    key={idx}
                                    className="px-2 py-1 bg-white border border-blue-100 rounded text-slate-700 leading-snug"
                                  >
                                    <span className="font-bold text-[#1E3A8A]">
                                      {clo.code}
                                    </span>
                                    {clo.bloomLevel ? (
                                      <span className="ml-1 px-1 py-0.2 bg-blue-50 text-blue-800 rounded text-[10px] font-medium">
                                        {clo.bloomLevel}
                                      </span>
                                    ) : null}
                                    <span className="ml-1">{clo.description}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="text-slate-500 italic">
                                Chưa trích xuất được CLO từ đề cương.
                              </div>
                            )}
                          </div>

                          <div className="space-y-1">
                            <div className="font-semibold text-slate-700">
                              Danh mục Chương / Bài ({c.chapters.length}):
                            </div>
                            {c.chapters.length > 0 ? (
                              <ul className="space-y-0.5 max-h-28 overflow-y-auto pr-1 list-disc pl-4 text-slate-700">
                                {c.chapters.map((ch, idx) => (
                                  <li key={idx} className="leading-snug">
                                    {ch}
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <div className="text-slate-500 italic">
                                Chưa có danh sách chương/bài.
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCourseId(c.id);
                            setExpandedCourseId((prev) => (prev === c.id ? null : c.id));
                          }}
                          className="h-8 inline-flex items-center justify-center gap-1 px-2.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0"
                        >
                          <Eye className="w-3 h-3 shrink-0" />
                          <span>{isExpanded ? "Ẩn chi tiết" : "Xem CLO & bài"}</span>
                        </button>
                        <button
                          type="button"
                          title="Chọn học phần này và chuyển sang Tầng 3 để lập lịch dạy & soạn bài giảng"
                          onClick={() => {
                            onSelectCourseId(c.id);
                            setOpenTier(3);
                          }}
                          className="flex-1 h-8 inline-flex items-center justify-center px-2.5 text-[11px] font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap"
                        >
                          Sang Tầng 3 →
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
          aria-expanded={openTier === 3}
          onClick={() => setOpenTier(3)}
          className={`w-full px-4 py-3 flex items-center justify-between gap-2 text-left transition-all border-l-4 ${
            openTier === 3
              ? "bg-[#1E3A8A] border-l-sky-300 text-white shadow-xs"
              : "bg-[#EDF2F9] hover:bg-[#E2EAF6] border-l-transparent text-slate-700"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span
              className={`w-6 h-6 rounded-full text-xs font-semibold inline-flex items-center justify-center shrink-0 ${
                openTier === 3
                  ? isTier3Ready
                    ? "bg-emerald-400/20 text-emerald-200 border border-emerald-300/50"
                    : "bg-white text-[#1E3A8A]"
                  : isTier3Ready
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-white text-slate-600 border border-slate-300"
              }`}
            >
              {isTier3Ready ? "✓" : "3"}
            </span>
            <div className="min-w-0 flex-1">
              <div
                className={`text-sm font-semibold leading-snug truncate ${
                  openTier === 3 ? "text-white" : "text-slate-800"
                }`}
              >
                Tầng 3: Lịch trình &amp; Soạn bài giảng
              </div>
              <div
                className={`text-xs truncate mt-0.5 ${
                  openTier === 3 ? "text-blue-100/90" : "text-slate-500"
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
          <div className="p-3.5 pb-6 space-y-3.5 bg-[#F7FAFF] border-l-4 border-l-[#1E3A8A]/25 animate-fade-in">
            {/* BƯỚC 1: CHỌN HỌC PHẦN */}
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
            </div>

            {/* BƯỚC 2: LỊCH TRÌNH GIẢNG DẠY (LUÔN HIỂN THỊ ĐỦ THỨ TỰ BƯỚC 1 -> 2 -> 3) */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="text-xs font-bold text-[#1E3A8A]">
                Bước 2 · Lịch trình giảng dạy
              </div>

              {!selectedCourse ? (
                <div className="p-2.5 bg-white/80 border border-dashed border-slate-300 rounded-lg space-y-2">
                  <div className="text-[11px] text-slate-600 leading-snug">
                    Chọn Học phần ở <strong>Bước 1</strong> để lập hoặc xem Lịch trình giảng dạy (tự trừ ngày nghỉ lễ Việt Nam).
                  </div>
                  <button
                    type="button"
                    disabled
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-md cursor-not-allowed"
                  >
                    <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                    <span>Tạo Lịch trình giảng dạy</span>
                  </button>
                </div>
              ) : activeSchedule ? (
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
                    <span>Tạo Lịch trình giảng dạy</span>
                  </button>
                </div>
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
                          {hasSavedLessonByTitle(r.lessonContent) ? "✓ [Đã lưu] " : ""}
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
                          {hasSavedLessonByTitle(ch) ? "✓ [Đã lưu] " : ""}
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

              {/* Cảnh báo chống chạy trùng — mở ngay bản đã lưu trong DB */}
              {matchingSavedMaterials.length > 0 && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl space-y-2">
                  <div className="flex items-start gap-2">
                    <Database className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-emerald-950">
                        Bài này đã có {matchingSavedMaterials.length} bản lưu trong CSDL
                      </div>
                      <p className="text-[11px] text-emerald-900/90 leading-snug mt-0.5">
                        Thầy/Cô có thể mở lại ngay để xem, sửa hoặc xuất tệp (không cần chạy lại AI tốn thời gian &amp; API Key).
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {matchingSavedMaterials.slice(0, 3).map((savedMat) => (
                      <div
                        key={savedMat.id}
                        className="p-2 bg-white border border-emerald-200 rounded-lg flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {savedMat.versionLabel || `v${savedMat.version}.0`} · Rubric{" "}
                            <span className="tabular-nums text-emerald-800">
                              {savedMat.rubric.totalScore}/{savedMat.rubric.maxScore}
                            </span>
                            {(savedMat.approvedArtifacts?.length || 0) > 0 && (
                              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded">
                                {savedMat.approvedArtifacts!.length} bản duyệt
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Cập nhật:{" "}
                            {new Date(savedMat.updatedAt).toLocaleString("vi-VN", {
                              day: "2-digit",
                              month: "2-digit",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenSavedMaterial(savedMat.id)}
                          className="h-8 inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Mở ngay</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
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
                      <ExpandableTextarea
                        rows={4}
                        value={mainTextbookText}
                        onChange={(val) =>
                          onSaveMainTextbook(val, mainTextbookFileName)
                        }
                        modalTitle="Tầng 3 · Tài liệu chính (Giáo trình / Sách)"
                        modalSubtitle={
                          mainTextbookFileName
                            ? `Nguồn: ${mainTextbookFileName} · Lưu cố định dùng cho toàn học phần`
                            : "Chỉnh sửa nội dung giáo trình chính (lưu cố định dùng nhiều lần)"
                        }
                        placeholder="Dán hoặc chỉnh sửa nội dung giáo trình/sách chính tại đây..."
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
                    <ExpandableTextarea
                      rows={3}
                      value={mainTextbookText}
                      onChange={(val) =>
                        onSaveMainTextbook(val, mainTextbookFileName)
                      }
                      modalTitle="Tầng 3 · Nội dung Giáo trình / Sách chính"
                      modalSubtitle="Dán toàn bộ chương hoặc nội dung giáo trình chính (hệ thống tự lưu cố định dùng cho các bài tiếp theo)"
                      placeholder="Hoặc dán nội dung giáo trình/sách chính vào đây (lưu cố định dùng nhiều lần)..."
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
                  <div className="p-2.5 bg-slate-50 border border-blue-200 rounded-lg space-y-2">
                    <ExpandableTextarea
                      rows={3}
                      value={refNoteDraft}
                      onChange={setRefNoteDraft}
                      modalTitle="Tài liệu tham khảo bổ sung · Link / Case study"
                      modalSubtitle="Dán liên kết bài báo, số liệu thực tiễn hoặc tóm tắt tình huống nghiên cứu"
                      placeholder="Dán link bài báo, số liệu thực tiễn hoặc tóm tắt case study..."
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
              <div className="p-3 bg-white border border-blue-100 rounded-xl shadow-2xs space-y-2">
                <label
                  htmlFor="tier3-lecturer-ideas"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-800"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                  <span>3. Ý tưởng giảng dạy &amp; Kịch bản bổ sung</span>
                </label>
                <ExpandableTextarea
                  id="tier3-lecturer-ideas"
                  rows={4}
                  value={lecturerIdeas}
                  onChange={onLecturerIdeasChange}
                  modalTitle="Tầng 3 · Ý tưởng giảng dạy & Kịch bản bổ sung (Ưu tiên 1)"
                  modalSubtitle="Nhập kịch bản dẫn nhập, tình huống thực tế, lưu ý sư phạm hoặc yêu cầu riêng cho bài giảng"
                  placeholder="Nhập ý tưởng sư phạm, tình huống thực tế muốn lồng ghép, kịch bản dẫn nhập/video vi mô, hoặc yêu cầu trọng tâm riêng cho bài giảng..."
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

            {/* Cấu hình Kiểm định Cổng 3 & Vòng lặp Tự sửa AI */}
            <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#1E3A8A] flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Kiểm định &amp; Vòng lặp Đạt chuẩn</span>
                </span>
                <span className="text-[10px] font-semibold text-blue-800 bg-white px-1.5 py-0.5 rounded border border-blue-200">
                  Đảm bảo Rubric cao
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                    Ngưỡng Rubric
                  </label>
                  <select
                    value={qualityLoopConfig.targetRubricScore}
                    onChange={(e) =>
                      onQualityLoopConfigChange({
                        ...qualityLoopConfig,
                        targetRubricScore: Number(e.target.value) === 24 ? 24 : 21,
                      })
                    }
                    className="w-full h-7 px-2 text-[11px] font-semibold bg-white border border-blue-200 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
                  >
                    <option value={21}>Thấp</option>
                    <option value={24}>Cao</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                    Vòng tự lặp sửa AI
                  </label>
                  <select
                    value={qualityLoopConfig.maxAutoLoops}
                    onChange={(e) =>
                      onQualityLoopConfigChange({
                        ...qualityLoopConfig,
                        maxAutoLoops: Math.max(
                          0,
                          Math.min(3, Number(e.target.value) || 0)
                        ) as 0 | 1 | 2 | 3,
                      })
                    }
                    className="w-full h-7 px-2 text-[11px] font-semibold bg-white border border-blue-200 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
                  >
                    <option value={0}>Tắt (siêu nhẹ · 4 API)</option>
                    <option value={1}>Tối đa 1 vòng (Khuyên dùng · Key Free)</option>
                    <option value={2}>Tối đa 2 vòng (Kỹ hơn)</option>
                    <option value={3}>Tối đa 3 vòng (Chặt nhất)</option>
                  </select>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onLaunchAgents}
              disabled={isPipelineRunning}
              className="w-full min-h-11 py-2.5 px-3.5 inline-flex items-center justify-center gap-2 text-[13px] leading-snug font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 rounded-xl transition-colors shadow-2xs"
            >
              {isPipelineRunning ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Play className="w-4 h-4 fill-current shrink-0" />
              )}
              <span className="text-center whitespace-nowrap">
                {isPipelineRunning
                  ? "6 AI Agents đang thực thi..."
                  : "Khởi chạy 6 AI Agents soạn bài"}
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
