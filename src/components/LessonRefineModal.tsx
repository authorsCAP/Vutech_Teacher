import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Film,
  GitCompare,
  GripVertical,
  Loader2,
  Lock,
  MessageSquare,
  Presentation,
  Save,
  Send,
  Sparkles,
  Undo2,
  Volume2,
  X,
} from "lucide-react";
import type {
  ArtifactFormatKey,
  DigitalMaterial,
  LessonAuditReport,
  LessonDiffEntry,
  LessonRefineScope,
  SlideItem,
  VideoSceneItem,
} from "../types/vutech";
import {
  askSingleLessonWithAI,
  auditSingleLessonWithAI,
  scopedEditAudioScriptWithAI,
  scopedEditLessonWithAI,
  scopedEditSlideWithAI,
  scopedEditVideoSceneWithAI,
} from "../services/geminiService";
import {
  buildApprovedFileName,
  buildEditableLessonBlocks,
  computeMaterialDiffs,
  enforceTemplateLockOnBlocks,
  estimateTotalLessonMinutes,
  getFormatDraftVersion,
  getLessonShortId,
  getNextApprovedVersionNumber,
  getScopeLabelVi,
  syncTemplateBlocksFromSections,
} from "../utils/lessonVersioning";

interface LessonRefineModalProps {
  isOpen: boolean;
  material: DigitalMaterial | null;
  targetFormat: ArtifactFormatKey;
  expectedTemplateHeadings?: string[];
  activeTemplateName?: string;
  onClose: () => void;
  onSaveDraft: (updated: DigitalMaterial, format: ArtifactFormatKey) => void;
  onApproveArtifact: (
    updated: DigitalMaterial,
    format: ArtifactFormatKey,
    summary: string
  ) => void;
  onAuthError: (err: unknown) => void;
}

type RefineRightTab = "check" | "ask_edit";

interface StagedGenericEdit {
  summary: string;
  diffs: LessonDiffEntry[];
  nextDraft: DigitalMaterial;
}

const MODAL_SPLIT_KEY = "vutech_refine_modal_split_ratio";

const FORMAT_BADGE: Record<
  ArtifactFormatKey,
  { label: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  docx: { label: "Word (.docx)", Icon: FileText },
  pptx: { label: "Slide (.pptx)", Icon: Presentation },
  mp3: { label: "Audio (.mp3)", Icon: Volume2 },
  mp4: { label: "Video 3C (.mp4)", Icon: Film },
};

const AUDIT_STATUS_STYLE: Record<
  "Đạt" | "Cần rà soát" | "Chưa đạt",
  string
> = {
  Đạt: "bg-emerald-100 text-emerald-800 border-emerald-300",
  "Cần rà soát": "bg-amber-100 text-amber-900 border-amber-300",
  "Chưa đạt": "bg-red-100 text-red-800 border-red-300",
};

function cloneMaterial(mat: DigitalMaterial): DigitalMaterial {
  return {
    ...mat,
    lessonObjectives: [...(mat.lessonObjectives || [])],
    lessonSections: (mat.lessonSections || []).map((s) => ({
      ...s,
      keyTakeaways: s.keyTakeaways ? [...s.keyTakeaways] : undefined,
    })),
    references: [...(mat.references || [])],
    slides: mat.slides
      ? mat.slides.map((sl) => ({ ...sl, bullets: [...(sl.bullets || [])] }))
      : undefined,
    videoScenes: mat.videoScenes
      ? mat.videoScenes.map((sc) => ({ ...sc }))
      : undefined,
    versionHistory: mat.versionHistory ? [...mat.versionHistory] : [],
    approvedArtifacts: mat.approvedArtifacts ? [...mat.approvedArtifacts] : [],
    formatVersions: mat.formatVersions ? { ...mat.formatVersions } : {},
    formatStatuses: mat.formatStatuses ? { ...mat.formatStatuses } : {},
  };
}

function formatSlideText(sl: SlideItem): string {
  return `Tiêu đề: ${sl.title}\nNội dung:\n${(sl.bullets || [])
    .map((b) => `• ${b}`)
    .join("\n")}\nGợi ý minh họa: ${sl.visualSuggestion || "(trống)"}\nSpeaker Notes: ${
    sl.speakerNotes || "(trống)"
  }`;
}

function formatSceneText(sc: VideoSceneItem): string {
  return `Cảnh ${sc.sceneNumber} (${sc.stage3C} · ${sc.duration})\nModule: ${sc.videoModuleTitle}\nOn-screen: ${sc.onScreenText}\nVoiceover: ${sc.voiceover}\nHình ảnh: ${sc.imagePrompt}`;
}

function computeFormatDiffs(
  format: ArtifactFormatKey,
  before: DigitalMaterial,
  after: DigitalMaterial
): LessonDiffEntry[] {
  if (format === "docx") {
    return computeMaterialDiffs(before, after);
  }
  const diffs: LessonDiffEntry[] = [];
  if (format === "pptx") {
    const sb = before.slides || [];
    const sa = after.slides || [];
    const len = Math.max(sb.length, sa.length);
    for (let i = 0; i < len; i++) {
      const tb = sb[i] ? formatSlideText(sb[i]) : "(Chưa có)";
      const ta = sa[i] ? formatSlideText(sa[i]) : "(Đã xóa)";
      if (tb !== ta) {
        diffs.push({
          blockId: `slide_${i}`,
          blockLabel: `Slide ${i + 1}: ${(sa[i] || sb[i])?.title || ""}`,
          before: tb,
          after: ta,
        });
      }
    }
  } else if (format === "mp3") {
    const bText = (before.audioScript || "").trim();
    const aText = (after.audioScript || "").trim();
    if (bText !== aText) {
      diffs.push({
        blockId: "audio_script",
        blockLabel: "Kịch bản lời giảng (.mp3)",
        before: bText || "(Trống)",
        after: aText || "(Trống)",
      });
    }
  } else if (format === "mp4") {
    const vb = before.videoScenes || [];
    const va = after.videoScenes || [];
    const len = Math.max(vb.length, va.length);
    for (let i = 0; i < len; i++) {
      const tb = vb[i] ? formatSceneText(vb[i]) : "(Chưa có)";
      const ta = va[i] ? formatSceneText(va[i]) : "(Đã xóa)";
      if (tb !== ta) {
        diffs.push({
          blockId: `scene_${i}`,
          blockLabel: `Cảnh ${i + 1}: ${(va[i] || vb[i])?.videoModuleTitle || ""}`,
          before: tb,
          after: ta,
        });
      }
    }
  }
  return diffs;
}

export const LessonRefineModal: React.FC<LessonRefineModalProps> = ({
  isOpen,
  material,
  targetFormat,
  expectedTemplateHeadings,
  activeTemplateName,
  onClose,
  onSaveDraft,
  onApproveArtifact,
  onAuthError,
}) => {
  const [baseline, setBaseline] = useState<DigitalMaterial | null>(null);
  const [draft, setDraft] = useState<DigitalMaterial | null>(null);
  const [undoStack, setUndoStack] = useState<DigitalMaterial[]>([]);
  const [showDiff, setShowDiff] = useState(false);

  const [selectedScope, setSelectedScope] = useState<LessonRefineScope>("full_lesson");
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [selectedText, setSelectedText] = useState("");
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<RefineRightTab>("check");
  const [mobilePane, setMobilePane] = useState<"editor" | "ai">("editor");
  const [refinementPrompt, setRefinementPrompt] = useState("");

  const [isRunningAi, setIsRunningAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [auditReport, setAuditReport] = useState<LessonAuditReport | null>(null);
  const [askHistory, setAskHistory] = useState<
    Array<{ question: string; answer: string; scopeNote: string }>
  >([]);
  const [stagedEdit, setStagedEdit] = useState<StagedGenericEdit | null>(null);

  const [leftRatio, setLeftRatio] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(MODAL_SPLIT_KEY));
      if (Number.isFinite(saved) && saved >= 0.36 && saved <= 0.75) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 0.58;
  });

  const bodyRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    if (isOpen && material) {
      setBaseline(cloneMaterial(material));
      setDraft(cloneMaterial(material));
      setUndoStack([]);
      setShowDiff(false);
      setSelectedScope("full_lesson");
      setSelectedBlockId(null);
      setSelectedText("");
      setEditingItemId(null);
      setActiveTab("check");
      setRefinementPrompt("");
      setAuditReport(null);
      setAskHistory([]);
      setStagedEdit(null);
      setAiError(null);
      setNotice(null);
    }
  }, [isOpen, material?.id, targetFormat]);

  useEffect(() => {
    const onMove = (ev: MouseEvent) => {
      if (!isDraggingRef.current || !bodyRef.current) return;
      const rect = bodyRef.current.getBoundingClientRect();
      if (rect.width < 320) return;
      const raw = (ev.clientX - rect.left) / rect.width;
      setLeftRatio(Math.max(0.36, Math.min(0.75, raw)));
    };
    const onUp = () => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      try {
        localStorage.setItem(MODAL_SPLIT_KEY, String(leftRatio));
      } catch {
        // ignore
      }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [leftRatio]);

  const docxBlocks = useMemo(
    () => (draft ? buildEditableLessonBlocks(draft) : []),
    [draft]
  );

  const liveDiffs = useMemo(() => {
    if (stagedEdit && stagedEdit.diffs.length > 0) return stagedEdit.diffs;
    if (!baseline || !draft) return [];
    return computeFormatDiffs(targetFormat, baseline, draft);
  }, [targetFormat, baseline, draft, stagedEdit]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isRunningAi) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isRunningAi, onClose]);

  if (!isOpen || !draft || !baseline) return null;

  const formatMeta = FORMAT_BADGE[targetFormat];
  const FormatIcon = formatMeta.Icon;
  const shortId = getLessonShortId(draft);
  const currentDraftVersion = getFormatDraftVersion(draft, targetFormat);
  const nextApprovedVersion = getNextApprovedVersionNumber(draft, targetFormat);
  const nextApprovedFileName = buildApprovedFileName(
    draft.lessonTitle,
    targetFormat,
    nextApprovedVersion
  );
  const totalMinutes = estimateTotalLessonMinutes(draft);

  let selectedLabel = "Toàn bộ nội dung";
  if (selectedScope === "selected_text") {
    selectedLabel = "Đoạn văn bôi đen";
  } else if (selectedScope === "specific_section" && selectedBlockId) {
    if (targetFormat === "docx") {
      selectedLabel =
        docxBlocks.find((b) => b.id === selectedBlockId)?.label || "Khối nội dung";
    } else if (targetFormat === "pptx") {
      const idx = Number(selectedBlockId.replace("slide_", ""));
      selectedLabel = `Slide ${idx + 1}`;
    } else if (targetFormat === "mp4") {
      const idx = Number(selectedBlockId.replace("scene_", ""));
      selectedLabel = `Cảnh ${idx + 1}`;
    } else {
      selectedLabel = "Kịch bản Audio";
    }
  }
  const scopeDisplayLabel = getScopeLabelVi(selectedScope, selectedLabel);

  const handleLockItem = (id: string) => {
    setSelectedBlockId(id);
    setSelectedText("");
    setSelectedScope("specific_section");
  };

  const handleHighlight = (id: string) => {
    const sel = window.getSelection()?.toString().trim() || "";
    if (sel.length >= 6) {
      setSelectedBlockId(id);
      setSelectedText(sel.slice(0, 1200));
      setSelectedScope("selected_text");
    }
  };

  const resetScopeToFull = () => {
    setSelectedScope("full_lesson");
    setSelectedBlockId(null);
    setSelectedText("");
  };

  const pushUndo = () => {
    setUndoStack((prev) => [...prev.slice(-15), cloneMaterial(draft)]);
  };

  const handleRunCheck = async () => {
    setAiError(null);
    setIsRunningAi(true);
    try {
      const report = await auditSingleLessonWithAI(
        draft,
        expectedTemplateHeadings,
        activeTemplateName || draft.templateFileName
      );
      setAuditReport(report);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
      onAuthError(err);
    } finally {
      setIsRunningAi(false);
    }
  };

  const handleRunAsk = async () => {
    if (!refinementPrompt.trim()) return;
    setAiError(null);
    setIsRunningAi(true);
    const q = refinementPrompt.trim();
    try {
      const answer = await askSingleLessonWithAI({
        material: draft,
        question: `[Định dạng đang kiểm: .${targetFormat}] ${q}`,
        selectedBlockLabel: selectedLabel,
        selectedText: selectedScope === "selected_text" ? selectedText : undefined,
      });
      setAskHistory((prev) => [
        { question: q, answer, scopeNote: scopeDisplayLabel },
        ...prev,
      ]);
      setRefinementPrompt("");
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
      onAuthError(err);
    } finally {
      setIsRunningAi(false);
    }
  };

  const handleRunEdit = async () => {
    if (!refinementPrompt.trim()) return;
    setAiError(null);
    setIsRunningAi(true);
    const promptText = refinementPrompt.trim();
    try {
      if (targetFormat === "docx") {
        const res = await scopedEditLessonWithAI({
          material: draft,
          scope: selectedScope,
          targetBlockId: selectedBlockId || undefined,
          targetBlockLabel:
            selectedScope === "full_lesson" ? "Toàn bài giảng" : selectedLabel,
          selectedText:
            selectedScope === "selected_text" ? selectedText : undefined,
          refinementPrompt: promptText,
        });
        setStagedEdit({
          summary: res.summary,
          diffs: res.diffs,
          nextDraft: res.updatedMaterial,
        });
      } else if (targetFormat === "pptx") {
        const currentSlides = draft.slides || [];
        const targetIdx =
          selectedScope !== "full_lesson" && selectedBlockId?.startsWith("slide_")
            ? Number(selectedBlockId.replace("slide_", ""))
            : null;
        const res = await scopedEditSlideWithAI({
          material: draft,
          slides: currentSlides,
          targetSlideIndex: targetIdx,
          refinementPrompt: promptText,
        });
        const nextMat = cloneMaterial(draft);
        nextMat.slides = res.slides;
        setStagedEdit({
          summary: res.summary,
          diffs: computeFormatDiffs("pptx", draft, nextMat),
          nextDraft: nextMat,
        });
      } else if (targetFormat === "mp3") {
        const currentScript = draft.audioScript || "";
        const res = await scopedEditAudioScriptWithAI({
          material: draft,
          currentScript,
          selectedSnippet:
            selectedScope === "selected_text" ? selectedText : undefined,
          refinementPrompt: promptText,
        });
        const nextMat = cloneMaterial(draft);
        nextMat.audioScript = res.script;
        setStagedEdit({
          summary: res.summary,
          diffs: computeFormatDiffs("mp3", draft, nextMat),
          nextDraft: nextMat,
        });
      } else if (targetFormat === "mp4") {
        const currentScenes = draft.videoScenes || [];
        const targetIdx =
          selectedScope !== "full_lesson" && selectedBlockId?.startsWith("scene_")
            ? Number(selectedBlockId.replace("scene_", ""))
            : null;
        const res = await scopedEditVideoSceneWithAI({
          material: draft,
          scenes: currentScenes,
          targetSceneIndex: targetIdx,
          refinementPrompt: promptText,
        });
        const nextMat = cloneMaterial(draft);
        nextMat.videoScenes = res.scenes;
        setStagedEdit({
          summary: res.summary,
          diffs: computeFormatDiffs("mp4", draft, nextMat),
          nextDraft: nextMat,
        });
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
      onAuthError(err);
    } finally {
      setIsRunningAi(false);
    }
  };

  const handleApplyStaged = () => {
    if (!stagedEdit) return;
    pushUndo();
    setDraft(cloneMaterial(stagedEdit.nextDraft));
    setStagedEdit(null);
    setRefinementPrompt("");
    setSelectedText("");
    setNotice(
      `Đã áp dụng sửa đổi tạm thời. Bấm "Lưu bản nháp" hoặc "Duyệt & Đóng" để xuất V.${nextApprovedVersion}.`
    );
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setDraft(prev);
    setStagedEdit(null);
    setNotice("Đã hoàn tác về bước trước đó.");
  };

  const handleSaveDraftClick = () => {
    const next = cloneMaterial(draft);
    const synced = syncTemplateBlocksFromSections(next);
    next.templateAlignedBlocks =
      next.usedUploadedTemplate && expectedTemplateHeadings?.length
        ? enforceTemplateLockOnBlocks(
            synced,
            expectedTemplateHeadings,
            next.lessonSections
          )
        : synced;
    next.formatStatuses = {
      ...(next.formatStatuses || {}),
      [targetFormat]: "Đang sửa",
    };
    next.updatedAt = Date.now();
    onSaveDraft(next, targetFormat);
    setBaseline(cloneMaterial(next));
    setDraft(cloneMaterial(next));
    setStagedEdit(null);
    setNotice(
      `Đã lưu bản nháp (.${targetFormat}) — giữ nguyên cấu trúc mẫu gốc.`
    );
  };

  const handleApproveClick = () => {
    const next = cloneMaterial(draft);
    const synced = syncTemplateBlocksFromSections(next);
    next.templateAlignedBlocks =
      next.usedUploadedTemplate && expectedTemplateHeadings?.length
        ? enforceTemplateLockOnBlocks(
            synced,
            expectedTemplateHeadings,
            next.lessonSections
          )
        : synced;
    const diffs = computeFormatDiffs(targetFormat, baseline, next);
    const summary =
      diffs.length > 0
        ? `Đã duyệt ${nextApprovedFileName} (${diffs.length} mục cập nhật, khóa 100% mẫu)`
        : `Đã duyệt xuất bản ${nextApprovedFileName} (khóa 100% mẫu)`;
    onApproveArtifact(next, targetFormat, summary);
    onClose();
  };

  const startHorizontalDrag = (ev: React.MouseEvent) => {
    ev.preventDefault();
    isDraggingRef.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Pop-up Hiệu đính Học liệu"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRunningAi) onClose();
      }}
    >
      <div className="bg-white border border-slate-300 rounded-2xl shadow-2xl w-full max-w-[1440px] h-[95vh] sm:h-[92vh] flex flex-col overflow-hidden animate-slide-up">
        {/* TOP HEADER */}
        <header className="px-5 py-3.5 bg-[#EDF2FA] border-b border-blue-200/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[#1E3A8A] font-semibold text-xs shrink-0">
              <FormatIcon className="w-3.5 h-3.5" />
              <span>{formatMeta.label}</span>
            </span>
            <h2 className="font-display text-base font-semibold text-slate-900 truncate max-w-[240px] sm:max-w-[440px]">
              Hiệu đính: {draft.lessonTitle}
            </h2>
            <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 shrink-0">
              {shortId} · V.{currentDraftVersion}
            </span>
            <span className="text-xs px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[#1E3A8A] font-medium max-w-[220px] truncate">
              {scopeDisplayLabel}
            </span>
            {targetFormat === "docx" && totalMinutes > 0 && (
              <span className="text-xs text-slate-500 tabular-nums hidden md:inline">
                {totalMinutes} phút
                {draft.expectedDurationMinutes
                  ? ` / ${draft.expectedDurationMinutes}'`
                  : ""}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Pop-up Hiệu đính"
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Mobile/Tablet switcher (< lg) */}
        <div className="lg:hidden grid grid-cols-2 border-b border-slate-200 bg-slate-100 p-1.5 gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobilePane("editor")}
            className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
              mobilePane === "editor"
                ? "bg-[#1E3A8A] text-white shadow-xs"
                : "bg-white text-slate-700 border border-slate-200"
            }`}
          >
            Nội dung &amp; Chỉnh sửa
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("ai")}
            className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
              mobilePane === "ai"
                ? "bg-[#1E3A8A] text-white shadow-xs"
                : "bg-white text-slate-700 border border-slate-200"
            }`}
          >
            Trợ lý AI (Kiểm · Hỏi · Sửa)
          </button>
        </div>

        {/* RESIZABLE 2-COLUMN BODY */}
        <div
          ref={bodyRef}
          className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden"
        >
          {/* LEFT COLUMN: FORMAT-AWARE EDITOR / DIFF */}
          <div
            style={
              {
                "--refine-left-w": `${Math.round(leftRatio * 100)}%`,
              } as React.CSSProperties
            }
            className={`${
              mobilePane === "editor" ? "flex flex-1" : "hidden"
            } lg:flex lg:flex-none w-full lg:w-[var(--refine-left-w,58%)] shrink-0 flex-col min-h-0 bg-slate-50 border-b lg:border-b-0 border-slate-300`}
          >
            <div className="px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
              <span className="font-bold text-[#1E3A8A]">
                {showDiff
                  ? "So sánh bản cũ / mới (Diff)"
                  : targetFormat === "docx"
                    ? "Nội dung .docx (chọn khối hoặc bôi đen để tinh chỉnh)"
                    : targetFormat === "pptx"
                      ? "Danh sách Slide .pptx (chọn slide để khóa sửa)"
                      : targetFormat === "mp3"
                        ? "Kịch bản Audio .mp3 (bôi đen câu để khóa sửa)"
                        : "Phân cảnh Video 3C .mp4 (chọn cảnh để khóa sửa)"}
              </span>
              {selectedScope !== "full_lesson" && !showDiff && (
                <button
                  type="button"
                  onClick={resetScopeToFull}
                  className="px-2.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold border border-slate-300"
                >
                  Chuyển về Toàn bộ
                </button>
              )}
            </div>

            {targetFormat === "docx" && (draft.usedUploadedTemplate || activeTemplateName) && !showDiff && (
              <div className="px-4 py-1.5 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-900 flex items-center gap-1.5 shrink-0">
                <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  <strong>Khóa 100% cấu trúc file mẫu</strong>
                  {` ${activeTemplateName || draft.templateFileName || ""}`} — chỉ tinh chỉnh nội dung bên trong từng mục, không thay đổi tên mục, thứ tự hay bảng biểu.
                </span>
              </div>
            )}

            {selectedScope === "selected_text" && selectedText && !showDiff && (
              <div className="px-4 py-2 bg-amber-50 border-b border-amber-300 text-xs text-amber-950 flex items-start justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <strong>Khóa sửa đoạn bôi đen: </strong>
                  <span className="italic line-clamp-2">"{selectedText}"</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedText("");
                    setSelectedScope(
                      selectedBlockId ? "specific_section" : "full_lesson"
                    );
                  }}
                  className="font-bold hover:underline shrink-0"
                >
                  Bỏ chọn
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 text-sm leading-relaxed">
              {showDiff ? (
                liveDiffs.length === 0 ? (
                  <div className="p-6 bg-white border border-slate-200 rounded-lg text-center text-slate-600">
                    Chưa có thay đổi nào so với bản nháp ban đầu.
                  </div>
                ) : (
                  liveDiffs.map((d, idx) => (
                    <div
                      key={idx}
                      className="bg-white border border-slate-300 rounded-lg overflow-hidden"
                    >
                      <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 font-bold text-[#1E3A8A]">
                        {d.blockLabel}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
                        <div className="p-3 bg-red-50/60">
                          <div className="text-sm font-bold text-red-800 mb-1">
                            Trước khi sửa
                          </div>
                          <div className="whitespace-pre-line text-slate-800">
                            {d.before}
                          </div>
                        </div>
                        <div className="p-3 bg-emerald-50/60">
                          <div className="text-sm font-bold text-emerald-800 mb-1">
                            Sau khi sửa
                          </div>
                          <div className="whitespace-pre-line text-slate-900">
                            {d.after}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )
              ) : targetFormat === "docx" ? (
                docxBlocks.map((block) => {
                  const isSelected = selectedBlockId === block.id;
                  const isEditing = editingItemId === block.id;
                  return (
                    <article
                      key={block.id}
                      onClick={() => {
                        if (!window.getSelection()?.toString().trim()) {
                          handleLockItem(block.id);
                        }
                      }}
                      onMouseUp={() => handleHighlight(block.id)}
                      className={`p-3.5 rounded-lg border cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-blue-50/75 border-[#1E3A8A] ring-2 ring-blue-200"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 text-xs font-bold rounded bg-[#1E3A8A]/10 text-[#1E3A8A] shrink-0">
                            {block.group}
                          </span>
                          <h4 className="font-bold text-slate-900 truncate">
                            {block.label}
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingItemId(isEditing ? null : block.id);
                          }}
                          className="px-2.5 py-0.5 text-xs font-semibold text-[#1E3A8A] bg-white border border-blue-200 hover:bg-blue-50 rounded"
                        >
                          {isEditing ? "Xong" : "Sửa tay"}
                        </button>
                      </div>
                      {isEditing ? (
                        <div
                          className="space-y-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {block.id === "speaker_notes" ? (
                            draft.lessonSections.map((sec, si) => (
                              <div key={si} className="space-y-1">
                                <label className="font-semibold text-slate-700">
                                  {si + 1}. {sec.heading}
                                </label>
                                <textarea
                                  rows={2}
                                  value={sec.speakerNotes || ""}
                                  onChange={(e) => {
                                    pushUndo();
                                    const next = cloneMaterial(draft);
                                    next.lessonSections[si].speakerNotes =
                                      e.target.value;
                                    setDraft(next);
                                  }}
                                  className="w-full p-2 border border-slate-300 rounded bg-white"
                                />
                              </div>
                            ))
                          ) : block.sectionIndex !== undefined ? (
                            <>
                              <textarea
                                rows={5}
                                value={
                                  draft.lessonSections[block.sectionIndex]
                                    ?.content || ""
                                }
                                onChange={(e) => {
                                  pushUndo();
                                  const next = cloneMaterial(draft);
                                  next.lessonSections[block.sectionIndex!].content =
                                    e.target.value;
                                  setDraft(next);
                                }}
                                className="w-full p-2 border border-slate-300 rounded bg-white"
                              />
                              <textarea
                                rows={3}
                                placeholder="Ví dụ minh họa..."
                                value={
                                  draft.lessonSections[block.sectionIndex]
                                    ?.examples || ""
                                }
                                onChange={(e) => {
                                  pushUndo();
                                  const next = cloneMaterial(draft);
                                  next.lessonSections[block.sectionIndex!].examples =
                                    e.target.value;
                                  setDraft(next);
                                }}
                                className="w-full p-2 border border-slate-300 rounded bg-white"
                              />
                            </>
                          ) : (
                            <textarea
                              rows={block.id === "header" ? 2 : 5}
                              value={
                                block.id === "header"
                                  ? draft.lessonTitle
                                  : draft.lessonObjectives.join("\n")
                              }
                              onChange={(e) => {
                                pushUndo();
                                const next = cloneMaterial(draft);
                                if (block.id === "header") {
                                  next.lessonTitle = e.target.value;
                                } else {
                                  next.lessonObjectives = e.target.value
                                    .split(/\r?\n/)
                                    .filter(Boolean);
                                }
                                setDraft(next);
                              }}
                              className="w-full p-2 border border-slate-300 rounded bg-white"
                            />
                          )}
                        </div>
                      ) : (
                        <div className="whitespace-pre-line text-slate-800 select-text">
                          {block.text}
                        </div>
                      )}
                    </article>
                  );
                })
              ) : targetFormat === "pptx" ? (
                (draft.slides || []).length === 0 ? (
                  <div className="p-6 bg-white border border-slate-200 rounded-lg text-center text-slate-600">
                    Chưa có slide nào. Hãy tạo .pptx ở Panel 3 trước.
                  </div>
                ) : (
                  (draft.slides || []).map((sl, idx) => {
                    const id = `slide_${idx}`;
                    const isSelected = selectedBlockId === id;
                    const isEditing = editingItemId === id;
                    return (
                      <article
                        key={id}
                        onClick={() => handleLockItem(id)}
                        className={`p-3.5 rounded-lg border cursor-pointer space-y-2 ${
                          isSelected
                            ? "bg-blue-50/75 border-[#1E3A8A] ring-2 ring-blue-200"
                            : "bg-white border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-bold text-[#1E3A8A]">
                            Slide {sl.slideNumber || idx + 1}: {sl.title}
                          </h4>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingItemId(isEditing ? null : id);
                            }}
                            className="px-2.5 py-0.5 text-xs font-semibold text-[#1E3A8A] bg-white border border-blue-200 rounded"
                          >
                            {isEditing ? "Xong" : "Sửa tay"}
                          </button>
                        </div>

                        {isEditing ? (
                          <div
                            className="space-y-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              value={sl.title}
                              onChange={(e) => {
                                pushUndo();
                                const next = cloneMaterial(draft);
                                next.slides![idx].title = e.target.value;
                                setDraft(next);
                              }}
                              className="w-full p-2 border border-slate-300 rounded font-semibold"
                            />
                            <textarea
                              rows={4}
                              value={(sl.bullets || []).join("\n")}
                              onChange={(e) => {
                                pushUndo();
                                const next = cloneMaterial(draft);
                                next.slides![idx].bullets = e.target.value
                                  .split(/\r?\n/)
                                  .filter(Boolean);
                                setDraft(next);
                              }}
                              className="w-full p-2 border border-slate-300 rounded"
                              placeholder="Mỗi gạch đầu dòng 1 ý..."
                            />
                            <input
                              type="text"
                              value={sl.visualSuggestion}
                              onChange={(e) => {
                                pushUndo();
                                const next = cloneMaterial(draft);
                                next.slides![idx].visualSuggestion = e.target.value;
                                setDraft(next);
                              }}
                              className="w-full p-2 border border-slate-300 rounded"
                              placeholder="Gợi ý hình ảnh / sơ đồ..."
                            />
                            <textarea
                              rows={2}
                              value={sl.speakerNotes}
                              onChange={(e) => {
                                pushUndo();
                                const next = cloneMaterial(draft);
                                next.slides![idx].speakerNotes = e.target.value;
                                setDraft(next);
                              }}
                              className="w-full p-2 border border-slate-300 rounded"
                              placeholder="Speaker Notes..."
                            />
                          </div>
                        ) : (
                          <>
                            <ul className="list-disc pl-5 space-y-0.5 text-slate-800">
                              {(sl.bullets || []).map((b, bi) => (
                                <li key={bi}>{b}</li>
                              ))}
                            </ul>
                            {sl.visualSuggestion && (
                              <div className="p-2 bg-blue-50 rounded text-sm text-blue-950">
                                <strong>Minh họa: </strong>
                                {sl.visualSuggestion}
                              </div>
                            )}
                            {sl.speakerNotes && (
                              <div className="p-2 bg-amber-50 rounded text-sm text-amber-950">
                                <strong>Ghi chú GV: </strong>
                                {sl.speakerNotes}
                              </div>
                            )}
                          </>
                        )}
                      </article>
                    );
                  })
                )
              ) : targetFormat === "mp3" ? (
                <div className="space-y-3">
                  {draft.audioDataUrl && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                      <div className="font-bold text-slate-900">
                        Nghe thử bản Audio hiện tại
                      </div>
                      <audio
                        controls
                        src={draft.audioDataUrl}
                        className="w-full"
                      />
                    </div>
                  )}
                  <article
                    onMouseUp={() => handleHighlight("audio_script")}
                    className="p-3.5 bg-white border border-slate-200 rounded-lg space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-bold text-[#1E3A8A]">
                        Kịch bản đọc giảng (Transcript)
                      </h4>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingItemId(
                            editingItemId === "audio_script"
                              ? null
                              : "audio_script"
                          )
                        }
                        className="px-2.5 py-0.5 text-xs font-semibold text-[#1E3A8A] bg-white border border-blue-200 rounded"
                      >
                        {editingItemId === "audio_script" ? "Xong" : "Sửa tay"}
                      </button>
                    </div>
                    {editingItemId === "audio_script" ? (
                      <textarea
                        rows={14}
                        value={draft.audioScript || ""}
                        onChange={(e) => {
                          pushUndo();
                          const next = cloneMaterial(draft);
                          next.audioScript = e.target.value;
                          setDraft(next);
                        }}
                        className="w-full p-2.5 border border-slate-300 rounded leading-relaxed"
                      />
                    ) : (
                      <div className="whitespace-pre-line text-slate-800 leading-relaxed select-text">
                        {draft.audioScript?.trim() || "(Chưa có kịch bản)"}
                      </div>
                    )}
                  </article>
                </div>
              ) : (
                <div className="space-y-3">
                  {draft.videoDataUrl && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                      <div className="font-bold text-[#1E3A8A]">
                        Xem trước Video 3C hiện tại
                      </div>
                      <video
                        controls
                        src={draft.videoDataUrl}
                        className="w-full max-h-[280px] rounded bg-slate-900"
                      />
                    </div>
                  )}
                  {(draft.videoScenes || []).length === 0 ? (
                    <div className="p-6 bg-white border border-slate-200 rounded-lg text-center text-slate-600">
                      Chưa có phân cảnh video nào.
                    </div>
                  ) : (
                    (draft.videoScenes || []).map((sc, idx) => {
                      const id = `scene_${idx}`;
                      const isSelected = selectedBlockId === id;
                      const isEditing = editingItemId === id;
                      return (
                        <article
                          key={id}
                          onClick={() => handleLockItem(id)}
                          className={`p-3.5 rounded-lg border cursor-pointer space-y-2 ${
                            isSelected
                              ? "bg-blue-50/75 border-[#1E3A8A] ring-2 ring-blue-200"
                              : "bg-white border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 text-xs font-bold rounded bg-blue-50 text-[#1E3A8A]">
                                {sc.stage3C}
                              </span>
                              <h4 className="font-bold text-slate-900">
                                Cảnh {sc.sceneNumber || idx + 1}: {sc.videoModuleTitle} ({sc.duration})
                              </h4>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingItemId(isEditing ? null : id);
                              }}
                              className="px-2.5 py-0.5 text-xs font-semibold text-[#1E3A8A] bg-white border border-blue-200 rounded"
                            >
                              {isEditing ? "Xong" : "Sửa tay"}
                            </button>
                          </div>

                          {isEditing ? (
                            <div
                              className="space-y-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={sc.duration}
                                  onChange={(e) => {
                                    pushUndo();
                                    const next = cloneMaterial(draft);
                                    next.videoScenes![idx].duration =
                                      e.target.value;
                                    setDraft(next);
                                  }}
                                  className="p-2 border border-slate-300 rounded font-mono"
                                  placeholder="00:45"
                                />
                                <select
                                  value={sc.stage3C}
                                  onChange={(e) => {
                                    pushUndo();
                                    const next = cloneMaterial(draft);
                                    next.videoScenes![idx].stage3C = e.target
                                      .value as VideoSceneItem["stage3C"];
                                    setDraft(next);
                                  }}
                                  className="p-2 border border-slate-300 rounded bg-white"
                                >
                                  <option value="Context">Context</option>
                                  <option value="Content">Content</option>
                                  <option value="Call to Action">
                                    Call to Action
                                  </option>
                                </select>
                              </div>
                              <input
                                type="text"
                                value={sc.onScreenText}
                                onChange={(e) => {
                                  pushUndo();
                                  const next = cloneMaterial(draft);
                                  next.videoScenes![idx].onScreenText =
                                    e.target.value;
                                  setDraft(next);
                                }}
                                className="w-full p-2 border border-slate-300 rounded"
                                placeholder="Chữ hiển thị trên màn hình..."
                              />
                              <textarea
                                rows={3}
                                value={sc.voiceover}
                                onChange={(e) => {
                                  pushUndo();
                                  const next = cloneMaterial(draft);
                                  next.videoScenes![idx].voiceover =
                                    e.target.value;
                                  setDraft(next);
                                }}
                                className="w-full p-2 border border-slate-300 rounded"
                                placeholder="Lời thuyết minh..."
                              />
                            </div>
                          ) : (
                            <div className="space-y-1 text-slate-800">
                              <div>
                                <strong>Chữ màn hình: </strong>
                                {sc.onScreenText}
                              </div>
                              <div className="whitespace-pre-line">
                                <strong>Thuyết minh: </strong>
                                {sc.voiceover}
                              </div>
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* DRAGGABLE VERTICAL SPLITTER */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Kéo thả thay đổi tỷ lệ 2 cột hiệu đính"
            onMouseDown={startHorizontalDrag}
            className="hidden lg:flex w-2.5 shrink-0 bg-slate-200 hover:bg-[#1E3A8A]/25 border-x border-slate-300 items-center justify-center cursor-col-resize select-none group transition-colors"
          >
            <GripVertical className="w-3 h-4 text-slate-500 group-hover:text-[#1E3A8A]" />
          </div>

          {/* RIGHT COLUMN: 2 TABS (Kiểm Checklist & Hỏi & Sửa) */}
          <div
            className={`${
              mobilePane === "ai" ? "flex" : "hidden"
            } lg:flex flex-1 min-w-0 flex-col min-h-0 bg-[#F7F9FC]`}
          >
            <div className="grid grid-cols-2 border-b border-blue-200/70 bg-[#EEF3FA] shrink-0 text-sm">
              <button
                type="button"
                onClick={() => setActiveTab("check")}
                className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 font-bold border-b-2 transition-colors ${
                  activeTab === "check"
                    ? "bg-white text-[#1E3A8A] border-[#1E3A8A]"
                    : "text-slate-600 border-transparent hover:text-slate-900"
                }`}
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>Kiểm (Checklist)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("ask_edit")}
                className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 font-bold border-b-2 transition-colors ${
                  activeTab === "ask_edit"
                    ? "bg-white text-[#1E3A8A] border-[#1E3A8A]"
                    : "text-slate-600 border-transparent hover:text-slate-900"
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                <span>Hỏi &amp; Sửa</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 text-sm leading-relaxed">
              {aiError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{aiError}</span>
                </div>
              )}

              {notice && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                  <span>{notice}</span>
                </div>
              )}

              {/* TAB 1: CHECKLIST */}
              {activeTab === "check" && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => void handleRunCheck()}
                    disabled={isRunningAi}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg font-bold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50"
                  >
                    {isRunningAi ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ClipboardCheck className="w-4 h-4" />
                    )}
                    <span>
                      {isRunningAi
                        ? "Đang đối soát chuẩn VUTECH..."
                        : auditReport
                          ? "Chạy kiểm tra lại"
                          : `Kiểm tra nguồn, thời lượng & ${activeTemplateName || draft.templateFileName || "cấu trúc mẫu"}`}
                    </span>
                  </button>

                  {auditReport && (
                    <div className="space-y-3">
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-[#1E3A8A]">
                          {auditReport.overallStatus}
                        </strong>
                        <span className="tabular-nums text-slate-700">
                          {auditReport.totalEstimatedMinutes}'
                          {auditReport.expectedMinutes > 0
                            ? ` / ${auditReport.expectedMinutes}' lịch`
                            : ""}
                        </span>
                      </div>

                      <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 overflow-hidden">
                        {auditReport.items.map((item) => (
                          <div key={item.id} className="p-3 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-slate-900">
                                {item.title}
                              </strong>
                              <span
                                className={`px-2 py-0.5 text-xs font-bold rounded border ${
                                  AUDIT_STATUS_STYLE[item.status]
                                }`}
                              >
                                {item.status}
                              </span>
                            </div>
                            <p className="text-slate-700">{item.finding}</p>
                            {item.recommendation && (
                              <p className="text-[#1E3A8A]">
                                Đề xuất: {item.recommendation}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>

                      {auditReport.quickFixes.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="font-bold text-slate-800">
                            Đề xuất sửa nhanh:
                          </div>
                          {auditReport.quickFixes.map((qf, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                if (
                                  targetFormat === "docx" &&
                                  qf.targetBlockId &&
                                  docxBlocks.some((b) => b.id === qf.targetBlockId)
                                ) {
                                  setSelectedBlockId(qf.targetBlockId);
                                  setSelectedScope("specific_section");
                                } else {
                                  resetScopeToFull();
                                }
                                setRefinementPrompt(qf.suggestedPrompt);
                                setActiveTab("ask_edit");
                              }}
                              className="w-full text-left p-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg"
                            >
                              <div className="font-bold text-amber-950">
                                {qf.label}
                              </div>
                              <div className="text-sm text-amber-900 line-clamp-2">
                                {qf.suggestedPrompt}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: HỎI & SỬA */}
              {activeTab === "ask_edit" && (
                <div className="space-y-3">
                  <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-[#1E3A8A]">
                    <div>
                      <strong>Phạm vi đang khóa: </strong>
                      {scopeDisplayLabel}
                    </div>
                    <div className="text-sm text-slate-700 mt-0.5">
                      Nút <strong>Hỏi</strong> chỉ phản biện/gợi ý (không sửa nội dung). Nút <strong>Sửa</strong> chỉ cập nhật đúng phạm vi đang chọn và tạo Diff đối chiếu.
                    </div>
                  </div>

                  <textarea
                    rows={4}
                    value={refinementPrompt}
                    onChange={(e) => setRefinementPrompt(e.target.value)}
                    placeholder="Nhập câu hỏi phản biện hoặc yêu cầu chỉnh sửa cho phần đang chọn..."
                    className="w-full p-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isRunningAi || !refinementPrompt.trim()}
                      onClick={() => void handleRunAsk()}
                      className="h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg text-sm font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-50 transition-colors"
                    >
                      {isRunningAi ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>Hỏi AI</span>
                    </button>
                    <button
                      type="button"
                      disabled={isRunningAi || !refinementPrompt.trim()}
                      onClick={() => void handleRunEdit()}
                      className="h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 transition-colors"
                    >
                      {isRunningAi ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>Sửa theo phạm vi</span>
                    </button>
                  </div>

                  {stagedEdit && (
                    <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-emerald-950">
                          Bản sửa đề xuất
                        </strong>
                        <span className="px-2 py-0.5 rounded bg-white border border-emerald-300 text-emerald-900 text-sm font-semibold">
                          {stagedEdit.diffs.length} thay đổi
                        </span>
                      </div>
                      <p className="text-emerald-900">{stagedEdit.summary}</p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleApplyStaged}
                          className="flex-1 py-1.5 px-3 rounded-lg font-bold text-white bg-emerald-700 hover:bg-emerald-800"
                        >
                          Áp dụng vào nháp
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowDiff(true)}
                          className="py-1.5 px-3 rounded-lg font-semibold text-emerald-900 bg-white border border-emerald-300"
                        >
                          Xem Diff
                        </button>
                        <button
                          type="button"
                          onClick={() => setStagedEdit(null)}
                          className="py-1.5 px-3 rounded-lg font-semibold text-slate-700 bg-white border border-slate-300"
                        >
                          Bỏ
                        </button>
                      </div>
                    </div>
                  )}

                  {askHistory.length > 0 && (
                    <div className="space-y-2 pt-1">
                      {askHistory.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1"
                        >
                          <div className="font-bold text-[#1E3A8A]">
                            Hỏi ({item.scopeNote}): {item.question}
                          </div>
                          <div className="whitespace-pre-line text-slate-800">
                            {item.answer}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* FOOTER */}
        <footer className="px-4 sm:px-5 py-3 bg-slate-100 border-t border-slate-300 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveDraftClick}
              className="h-9 inline-flex items-center gap-1.5 px-3.5 font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg text-sm transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Lưu bản nháp</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowDiff((v) => !v);
                setMobilePane("editor");
              }}
              className={`h-9 inline-flex items-center gap-1.5 px-3 font-semibold rounded-lg border text-sm transition-colors ${
                showDiff
                  ? "bg-blue-100 text-[#1E3A8A] border-[#1E3A8A]"
                  : "bg-white text-slate-800 border-slate-300 hover:bg-slate-50"
              }`}
            >
              <GitCompare className="w-4 h-4" />
              <span>
                So sánh Diff{liveDiffs.length > 0 ? ` (${liveDiffs.length})` : ""}
              </span>
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="h-9 inline-flex items-center gap-1.5 px-3 font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg text-sm disabled:opacity-45 transition-colors"
            >
              <Undo2 className="w-4 h-4" />
              <span>Hoàn tác</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-slate-600 font-mono hidden sm:inline">
              Phiên bản kế tiếp: <strong>V.{nextApprovedVersion}</strong>
            </span>
            <button
              type="button"
              onClick={handleApproveClick}
              title={`Lưu bản bất biến: ${nextApprovedFileName}`}
              className="h-9 inline-flex items-center gap-1.5 px-4 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg text-sm transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Duyệt &amp; Đóng (V.{nextApprovedVersion})</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
