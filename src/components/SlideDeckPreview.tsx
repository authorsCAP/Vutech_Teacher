import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Gamepad2,
  ImagePlus,
  KeyRound,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Palette,
  PencilLine,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import type {
  ClaudeSlideModel,
  DigitalMaterial,
  SlideChartData,
  SlideItem,
  SlideLayoutType,
  SlideThemeKey,
} from "../types/vutech";
import { SLIDE_THEMES, type SlidePalette } from "../utils/slideDeckExporter";
import { auditAndPolishSlideDeck } from "../utils/slideDeckQuality";
import {
  compressImageFileToDataUrl,
  sanitizeSlideSvg,
} from "../utils/slideVisualUtils";

interface SlideDeckPreviewProps {
  material: DigitalMaterial;
  slides: SlideItem[];
  themeKey: SlideThemeKey;
  isGeneratingSlides: boolean;
  isAddingCustomSlide?: boolean;
  isRefiningSingleSlide?: boolean;
  isClaudeConnected?: boolean;
  claudeModel?: ClaudeSlideModel;
  isGeneratingClaudeSlides?: boolean;
  onOpenClaudeKeyModal?: () => void;
  onGenerateSlidesWithClaude?: () => void;
  onEnhanceSingleSlideWithClaude?: (
    slideIndex: number,
    mode: "auto" | "diagram_showcase" | "table_matrix" | "chart_visual"
  ) => void;
  onChangeTheme: (theme: SlideThemeKey) => void;
  onUpdateSlide?: (slideIndex: number, updatedSlide: SlideItem) => void;
  onRefineSingleSlideWithPrompt?: (
    slideIndex: number,
    editPrompt: string
  ) => Promise<boolean>;
  onAddCustomSlideWithPrompt?: (payload: {
    prompt: string;
    insertAfterIndex: number;
    attachedImageDataUrl?: string;
    attachedImageCaption?: string;
  }) => Promise<number | null>;
  onInsertManualSlide?: (insertAfterIndex: number, slide: SlideItem) => number;
  onDeleteSlide?: (slideIndex: number) => void;
  onMoveSlide?: (fromIndex: number, toIndex: number) => void;
  onRegenerateSlides: () => void;
  onBuildInstantSlides?: () => void;
  onDownloadPptx: () => void;
}

const CUSTOM_SLIDE_PRESETS: Array<{ label: string; prompt: string }> = [
  {
    label: "🎮 Trò chơi củng cố (Ai là triệu phú)",
    prompt:
      "Tạo 1 slide trò chơi củng cố cuối bài dạng Đấu trường nhanh / Ai là triệu phú gồm 1 câu hỏi tình huống thực tế hấp dẫn bám sát bài học, 4 phương án A-B-C-D và ghi rõ luật chơi, thời gian 60 giây + đáp án giải thích chi tiết trong Speaker Notes.",
  },
  {
    label: "🎲 Trò chơi khởi động (Đoán 3 gợi ý)",
    prompt:
      "Tạo 1 slide trò chơi khởi động 3 phút dạng Đoán khái niệm từ 3 gợi ý tăng dần (từ khó đến dễ) gắn trực tiếp với từ khóa trung tâm của bài giảng để khuấy động không khí lớp học.",
  },
  {
    label: "🧩 Ghép cặp / Ô chữ từ khóa",
    prompt:
      "Tạo 1 slide trò chơi củng cố dạng Bảng ghép cặp (Cột A: Khái niệm / Tình huống — Cột B: Đặc điểm / Giải pháp đã xáo trộn) gồm 4 cặp kiến thức cốt lõi của bài học kèm đáp án ghép đúng trong lời giảng.",
  },
  {
    label: "💼 Tình huống thảo luận nhóm",
    prompt:
      "Tạo 1 slide tình huống thực tế tại doanh nghiệp cho sinh viên chia nhóm thảo luận 5 phút, nêu rõ bối cảnh, 3 yêu cầu cần giải quyết và tiêu chí đánh giá nhanh.",
  },
  {
    label: "📊 Bảng so sánh / Biểu đồ nhanh",
    prompt:
      "Tạo 1 slide bảng so sánh trực quan các khái niệm, phương pháp hoặc lỗi sai sinh viên hay nhầm lẫn nhất trong bài học này.",
  },
];

const LAYOUT_LABELS: Record<SlideLayoutType, string> = {
  section_hero: "Mở bài Hero",
  kpi_highlights: "Thẻ chỉ số / Trụ cột",
  table_matrix: "Bảng biểu dữ liệu",
  chart_visual: "Biểu đồ số liệu",
  diagram_showcase: "Sơ đồ SVG / Hình ảnh",
  process_flow: "Sơ đồ quy trình",
  comparison_grid: "So sánh 2 vế",
  worked_example: "Ví dụ / Code / Công thức",
  split_cards: "Thẻ nội dung + Điểm nhấn",
  quiz_interactive: "Quiz tương tác 2×2",
  summary_takeaways: "Tổng kết & Vận dụng",
};

function resolveSlideLayout(s: SlideItem, idx: number): SlideLayoutType {
  if (s.imageDataUrl && (!s.layout || s.layout === "split_cards")) {
    return "diagram_showcase";
  }
  if (s.layout) return s.layout;
  if (s.tableData && s.tableData.headers.length >= 2 && s.tableData.rows.length >= 1) {
    return "table_matrix";
  }
  if (s.chartData && s.chartData.labels.length >= 2 && s.chartData.values.length >= 2) {
    return "chart_visual";
  }
  if (s.imageDataUrl || s.svgDiagram) return "diagram_showcase";
  if (s.quizOptions && s.quizOptions.length >= 2) return "quiz_interactive";
  if (s.codeOrFormula && s.codeOrFormula.trim().length > 10) return "worked_example";
  if (s.comparison && (s.comparison.leftPoints.length > 0 || s.comparison.rightPoints.length > 0)) {
    return "comparison_grid";
  }
  if (s.diagramNodes && s.diagramNodes.length >= 2) return "process_flow";
  if (s.highlightStats && s.highlightStats.length >= 2) return "kpi_highlights";
  if (idx === 0) return "section_hero";
  return "split_cards";
}

function renderChartPreviewSvg(chart: SlideChartData, pal: SlidePalette) {
  const colors = [`#${pal.primary}`, `#${pal.secondary}`, `#${pal.accent}`, "#0D9488", "#6366F1", "#EC4899"];
  const maxVal = Math.max(1, ...chart.values.map((v) => Math.abs(v)));

  if (chart.chartType === "pie") {
    const total = Math.max(1, chart.values.reduce((acc, v) => acc + Math.max(0, v), 0));
    let accAngle = -Math.PI / 2;
    const cx = 135;
    const cy = 115;
    const r = 82;
    const slices = chart.values.map((val, i) => {
      const ratio = Math.max(0, val) / total;
      const start = accAngle;
      const end = start + ratio * Math.PI * 2;
      accAngle = end;
      const x1 = cx + r * Math.cos(start);
      const y1 = cy + r * Math.sin(start);
      const x2 = cx + r * Math.cos(end);
      const y2 = cy + r * Math.sin(end);
      const largeArc = ratio > 0.5 ? 1 : 0;
      const d = `M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
      return { d, color: colors[i % colors.length], label: chart.labels[i], val, pct: Math.round(ratio * 100) };
    });

    return (
      <svg viewBox="0 0 460 230" className="w-full h-full">
        {slices.map((sl, i) => (
          <path key={i} d={sl.d} fill={sl.color} stroke="#FFFFFF" strokeWidth="2" />
        ))}
        {slices.map((sl, i) => (
          <g key={`leg_${i}`} transform={`translate(245, ${32 + i * 30})`}>
            <rect width="12" height="12" rx="3" fill={sl.color} />
            <text x="18" y="10" fontSize="11" fill="#0F172A" fontFamily="Segoe UI, Arial, sans-serif">
              {sl.label.slice(0, 22)} ({sl.pct}%)
            </text>
          </g>
        ))}
      </svg>
    );
  }

  if (chart.chartType === "line") {
    const padL = 44;
    const padR = 20;
    const padT = 26;
    const padB = 42;
    const w = 460 - padL - padR;
    const h = 230 - padT - padB;
    const stepX = chart.values.length > 1 ? w / (chart.values.length - 1) : w;
    const pts = chart.values.map((v, i) => ({
      x: padL + i * stepX,
      y: padT + h - (Math.max(0, v) / maxVal) * h,
      val: v,
      label: chart.labels[i],
    }));
    const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    return (
      <svg viewBox="0 0 460 230" className="w-full h-full">
        <line x1={padL} y1={padT + h} x2={padL + w} y2={padT + h} stroke="#CBD5E1" strokeWidth="1.5" />
        <line x1={padL} y1={padT} x2={padL} y2={padT + h} stroke="#CBD5E1" strokeWidth="1.5" />
        <polyline fill="none" stroke={`#${pal.primary}`} strokeWidth="3" points={poly} />
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="5" fill={`#${pal.secondary}`} stroke="#FFFFFF" strokeWidth="2" />
            <text x={p.x} y={p.y - 10} textAnchor="middle" fontSize="10" fontWeight="700" fill={`#${pal.primary}`}>
              {p.val}{chart.unit ? ` ${chart.unit}` : ""}
            </text>
            <text x={p.x} y={padT + h + 18} textAnchor="middle" fontSize="10" fill="#475569">
              {p.label.slice(0, 14)}
            </text>
          </g>
        ))}
      </svg>
    );
  }

  // Bar chart
  const padL = 42;
  const padR = 16;
  const padT = 26;
  const padB = 42;
  const w = 460 - padL - padR;
  const h = 230 - padT - padB;
  const slotW = w / Math.max(1, chart.values.length);
  const barW = Math.min(48, slotW * 0.62);

  return (
    <svg viewBox="0 0 460 230" className="w-full h-full">
      <line x1={padL} y1={padT + h} x2={padL + w} y2={padT + h} stroke="#CBD5E1" strokeWidth="1.5" />
      {chart.values.map((v, i) => {
        const bh = Math.max(4, (Math.max(0, v) / maxVal) * h);
        const bx = padL + i * slotW + (slotW - barW) / 2;
        const by = padT + h - bh;
        return (
          <g key={i}>
            <rect x={bx} y={by} width={barW} height={bh} rx="5" fill={colors[i % colors.length]} />
            <text
              x={bx + barW / 2}
              y={by - 6}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="700"
              fill="#0F172A"
            >
              {v}{chart.unit ? ` ${chart.unit}` : ""}
            </text>
            <text
              x={bx + barW / 2}
              y={padT + h + 18}
              textAnchor="middle"
              fontSize="10"
              fill="#475569"
            >
              {chart.labels[i].slice(0, 14)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export const SlideDeckPreview: React.FC<SlideDeckPreviewProps> = ({
  material,
  slides: rawSlides,
  themeKey,
  isGeneratingSlides,
  isAddingCustomSlide = false,
  isRefiningSingleSlide = false,
  isClaudeConnected = false,
  claudeModel = "claude-haiku-4-5-20251001",
  isGeneratingClaudeSlides = false,
  onOpenClaudeKeyModal,
  onGenerateSlidesWithClaude,
  onEnhanceSingleSlideWithClaude,
  onChangeTheme,
  onUpdateSlide,
  onRefineSingleSlideWithPrompt,
  onAddCustomSlideWithPrompt,
  onInsertManualSlide,
  onDeleteSlide,
  onMoveSlide,
  onRegenerateSlides,
  onBuildInstantSlides,
  onDownloadPptx,
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [showNotes, setShowNotes] = useState(true);
  const [showSlideQa, setShowSlideQa] = useState(false);
  const [isEditingSlide, setIsEditingSlide] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isDraggingEditImg, setIsDraggingEditImg] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editSubtitle, setEditSubtitle] = useState("");
  const [editLayout, setEditLayout] = useState<SlideLayoutType>("split_cards");
  const [editKeyMessage, setEditKeyMessage] = useState("");
  const [editBulletsText, setEditBulletsText] = useState("");
  const [editCodeOrFormula, setEditCodeOrFormula] = useState("");
  const [editImageDataUrl, setEditImageDataUrl] = useState<string | undefined>(undefined);
  const [editImageCaption, setEditImageCaption] = useState("");
  const [editImagePlacement, setEditImagePlacement] = useState<"left" | "right" | "full">("left");
  const [editSpeakerNotes, setEditSpeakerNotes] = useState("");
  const [editAiPrompt, setEditAiPrompt] = useState("");
  const [confirmDeleteSlide, setConfirmDeleteSlide] = useState(false);

  // State cho khung Tạo thêm Slide mới theo Prompt / Trò chơi
  const [showAddSlidePanel, setShowAddSlidePanel] = useState(false);
  const [newSlidePrompt, setNewSlidePrompt] = useState("");
  const [newSlideInsertMode, setNewSlideInsertMode] = useState<"after_current" | "end">("after_current");
  const [newSlideImageDataUrl, setNewSlideImageDataUrl] = useState<string | undefined>(undefined);
  const [newSlideImageCaption, setNewSlideImageCaption] = useState("");
  const [isUploadingNewSlideImg, setIsUploadingNewSlideImg] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const newSlideImageInputRef = useRef<HTMLInputElement | null>(null);

  const { slides, report: slideQa } = auditAndPolishSlideDeck(rawSlides, material, {
    preserveUserEdits: true,
  });

  // Chỉ reset về trang bìa khi đổi sang bài giảng khác (không reset khi thêm/sửa slide!)
  useEffect(() => {
    setActiveIdx(0);
    setIsEditingSlide(false);
    setShowAddSlidePanel(false);
  }, [material.id]);

  // Thu gọn chỉ số an toàn nếu số slide giảm sau khi xóa
  useEffect(() => {
    setActiveIdx((curr) => Math.max(0, Math.min(slides.length, curr)));
  }, [slides.length]);

  const pal = SLIDE_THEMES[themeKey] || SLIDE_THEMES.vutech_navy;
  const totalDeck = slides.length + 1; // Index 0 = Cover slide, 1..N = slides
  const safeIdx = Math.max(0, Math.min(totalDeck - 1, activeIdx));
  const currentSlide = safeIdx === 0 ? null : slides[safeIdx - 1];
  const currentLayout = currentSlide
    ? resolveSlideLayout(currentSlide, safeIdx - 1)
    : "section_hero";

  useEffect(() => {
    setConfirmDeleteSlide(false);
    if (!currentSlide) {
      setIsEditingSlide(false);
      return;
    }
    setEditTitle(currentSlide.title || "");
    setEditSubtitle(currentSlide.subtitle || "");
    setEditLayout(resolveSlideLayout(currentSlide, Math.max(0, safeIdx - 1)));
    setEditKeyMessage(currentSlide.keyMessage || "");
    setEditBulletsText((currentSlide.bullets || []).join("\n"));
    setEditCodeOrFormula(currentSlide.codeOrFormula || "");
    setEditImageDataUrl(currentSlide.imageDataUrl);
    setEditImageCaption(currentSlide.imageCaption || "");
    setEditImagePlacement(currentSlide.imagePlacement || "left");
    setEditSpeakerNotes(currentSlide.speakerNotes || "");
    setEditAiPrompt("");
  }, [safeIdx, currentSlide]);

  const buildDraftUpdatedSlide = (overrides: Partial<SlideItem> = {}): SlideItem | null => {
    if (!currentSlide) return null;
    const cleanedBullets = editBulletsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const nextImageDataUrl =
      "imageDataUrl" in overrides ? overrides.imageDataUrl : editImageDataUrl;
    const nextLayout: SlideLayoutType =
      overrides.layout ?? (nextImageDataUrl ? "diagram_showcase" : editLayout);
    const nextCaption =
      "imageCaption" in overrides
        ? overrides.imageCaption
        : editImageCaption.trim() || undefined;
    const nextPlacement =
      "imagePlacement" in overrides
        ? overrides.imagePlacement
        : nextImageDataUrl || currentSlide.svgDiagram
          ? editImagePlacement
          : undefined;

    const updated: SlideItem = {
      ...currentSlide,
      title: editTitle.trim() || currentSlide.title,
      subtitle: editSubtitle.trim() || undefined,
      layout: nextLayout,
      keyMessage: editKeyMessage.trim() || undefined,
      bullets: cleanedBullets.length > 0 ? cleanedBullets : currentSlide.bullets,
      codeOrFormula: editCodeOrFormula.trim() || undefined,
      imageDataUrl: nextImageDataUrl,
      imageCaption: nextCaption,
      imagePlacement: nextPlacement,
      speakerNotes: editSpeakerNotes.trim() || currentSlide.speakerNotes,
      ...overrides,
    };
    if (updated.layout === "quiz_interactive" && updated.bullets.length >= 2) {
      updated.quizOptions = updated.bullets.slice(0, 4);
    }
    return updated;
  };

  const handleSaveInlineSlideEdit = () => {
    if (!onUpdateSlide || safeIdx <= 0) return;
    const updated = buildDraftUpdatedSlide();
    if (!updated) return;
    onUpdateSlide(safeIdx - 1, updated);
    setIsEditingSlide(false);
  };

  const handleSubmitSingleSlideAiRefine = async () => {
    if (!onRefineSingleSlideWithPrompt || !editAiPrompt.trim() || safeIdx <= 0) return;
    const ok = await onRefineSingleSlideWithPrompt(safeIdx - 1, editAiPrompt.trim());
    if (ok) {
      setEditAiPrompt("");
    }
  };

  const handleChangeImagePlacement = (nextPlacement: "left" | "right" | "full") => {
    setEditImagePlacement(nextPlacement);
    if (!onUpdateSlide || safeIdx <= 0) return;
    const updated = buildDraftUpdatedSlide({
      layout: "diagram_showcase",
      imagePlacement: nextPlacement,
    });
    if (updated) onUpdateSlide(safeIdx - 1, updated);
  };

  const handleUploadSlideImage = async (file: File) => {
    if (!currentSlide || !onUpdateSlide || safeIdx <= 0) return;
    setIsUploadingImage(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      const cleanName = file.name
        ? file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")
        : "Hình ảnh minh họa";
      const nextCaption = editImageCaption.trim() || currentSlide.imageCaption || cleanName;
      setEditImageDataUrl(dataUrl);
      setEditImageCaption(nextCaption);
      setEditLayout("diagram_showcase");
      const updated = buildDraftUpdatedSlide({
        layout: "diagram_showcase",
        imageDataUrl: dataUrl,
        imageCaption: nextCaption,
        imagePlacement: editImagePlacement,
      });
      if (updated) onUpdateSlide(safeIdx - 1, updated);
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleRemoveSlideImage = () => {
    if (!currentSlide || !onUpdateSlide || safeIdx <= 0) return;
    const nextLayout: SlideLayoutType = currentSlide.svgDiagram
      ? "diagram_showcase"
      : "split_cards";
    setEditImageDataUrl(undefined);
    setEditLayout(nextLayout);
    const updated = buildDraftUpdatedSlide({
      imageDataUrl: undefined,
      imagePlacement: currentSlide.svgDiagram ? editImagePlacement : undefined,
      layout: nextLayout,
    });
    if (updated) onUpdateSlide(safeIdx - 1, updated);
  };

  const handleUploadNewSlideImage = async (file: File) => {
    setIsUploadingNewSlideImg(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      const cleanName = file.name
        ? file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")
        : "Hình minh họa slide";
      setNewSlideImageDataUrl(dataUrl);
      if (!newSlideImageCaption.trim()) {
        setNewSlideImageCaption(cleanName);
      }
    } finally {
      setIsUploadingNewSlideImg(false);
    }
  };

  const computeInsertAfterIndex = (): number => {
    if (newSlideInsertMode === "end" || slides.length === 0) {
      return slides.length - 1;
    }
    return safeIdx === 0 ? 0 : Math.min(slides.length - 1, safeIdx - 1);
  };

  const handleSubmitNewSlideWithAi = async () => {
    if (!onAddCustomSlideWithPrompt || !newSlidePrompt.trim()) return;
    const insertAfterIndex = computeInsertAfterIndex();
    const insertedIdx = await onAddCustomSlideWithPrompt({
      prompt: newSlidePrompt.trim(),
      insertAfterIndex,
      attachedImageDataUrl: newSlideImageDataUrl,
      attachedImageCaption: newSlideImageCaption.trim() || undefined,
    });
    if (typeof insertedIdx === "number" && insertedIdx >= 0) {
      setActiveIdx(insertedIdx + 1);
      setNewSlidePrompt("");
      setNewSlideImageDataUrl(undefined);
      setNewSlideImageCaption("");
      setShowAddSlidePanel(false);
    }
  };

  const handleCreateManualBlankSlide = () => {
    if (!onInsertManualSlide) return;
    const insertAfterIndex = computeInsertAfterIndex();
    const draftTitle = newSlidePrompt.trim()
      ? newSlidePrompt.trim().slice(0, 65)
      : "Hoạt động tương tác / Trò chơi củng cố";
    const manualSlide: SlideItem = {
      slideNumber: insertAfterIndex + 2,
      layout: newSlideImageDataUrl ? "diagram_showcase" : "split_cards",
      title: draftTitle,
      subtitle: "Điền câu hỏi hoặc luật chơi tương tác tại lớp",
      cloTag: material.mappings?.[0]?.cloCode || "CLO1",
      keyMessage: "Tăng tương tác trực tiếp cùng sinh viên trong 3–5 phút.",
      bullets: [
        "Gợi ý / Câu hỏi 1 cho sinh viên thảo luận",
        "Gợi ý / Câu hỏi 2 gắn tình huống thực tế",
        "Chốt đáp án và liên hệ chuẩn đầu ra bài học",
      ],
      imageDataUrl: newSlideImageDataUrl,
      imageCaption: newSlideImageCaption.trim() || undefined,
      visualSuggestion: "Slide tùy biến do giảng viên tự thiết kế.",
      speakerNotes:
        "Giảng viên hướng dẫn luật chơi / hoạt động tương tác, mời sinh viên trả lời và chốt kiến thức trọng tâm.",
    };
    const insertedIdx = onInsertManualSlide(insertAfterIndex, manualSlide);
    setActiveIdx(insertedIdx + 1);
    setShowAddSlidePanel(false);
    setIsEditingSlide(true);
    setNewSlidePrompt("");
    setNewSlideImageDataUrl(undefined);
    setNewSlideImageCaption("");
  };

  const claudeShortLabel = claudeModel.includes("sonnet-4-6")
    ? "Sonnet 4.6"
    : claudeModel.includes("sonnet")
      ? "Sonnet 4.5"
      : "Haiku 4.5";

  return (
    <div className="p-4 sm:p-5 space-y-4">
      {/* Top Toolbar: Theme Switcher + Regenerate + Download */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Palette className="w-3.5 h-3.5 text-[#1E3A8A]" />
            <span>Giao diện đồ họa:</span>
          </span>
          {(Object.keys(SLIDE_THEMES) as SlideThemeKey[]).map((key) => {
            const t = SLIDE_THEMES[key];
            const active = key === themeKey;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChangeTheme(key)}
                className={`h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg border text-xs font-semibold transition-all ${
                  active
                    ? "bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-2xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <span
                  className="w-3 h-3 rounded-full border border-white/50 shrink-0"
                  style={{ backgroundColor: `#${t.heroBg}` }}
                />
                <span>{t.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowSlideQa((v) => !v)}
            className={`h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold rounded-lg border tabular-nums ${
              slideQa.passed
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-amber-50 text-amber-900 border-amber-300"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              Đồ họa: {slideQa.passedCount}/{slideQa.totalChecks} chuẩn ({slideQa.diversityCount} bố cục)
            </span>
          </button>
          {onBuildInstantSlides && (
            <button
              type="button"
              onClick={onBuildInstantSlides}
              disabled={isGeneratingSlides}
              title="Dựng lại bộ Slide đồ họa tức thì từ bài giảng (0 tốn lượt API)"
              className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Dựng nhanh (0 API)</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRegenerateSlides}
            disabled={isGeneratingSlides}
            title="Dùng 1 lượt AI thiết kế lại sơ đồ so sánh & lời giảng nâng cao"
            className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg disabled:opacity-50"
          >
            {isGeneratingSlides ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>AI Nâng cấp (1 API)</span>
          </button>
          {onUpdateSlide && currentSlide && (
            <>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadSlideImage(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                disabled={isUploadingImage}
                onClick={() => imageInputRef.current?.click()}
                title="Chèn ảnh sơ đồ mạch, máy móc hoặc biểu đồ thật từ máy tính vào slide này (0 API)"
                className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg disabled:opacity-50"
              >
                {isUploadingImage ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="w-3.5 h-3.5" />
                )}
                <span>{currentSlide.imageDataUrl ? "Đổi ảnh (0 API)" : "Chèn ảnh (0 API)"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEditingSlide((v) => !v);
                  if (!isEditingSlide) setShowAddSlidePanel(false);
                }}
                title="Sửa trực tiếp tiêu đề, nội dung, tải ảnh minh họa hoặc lời giảng của slide này (0 API)"
                className={`h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold rounded-lg border transition-colors ${
                  isEditingSlide
                    ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                    : "bg-white text-slate-800 border-slate-300 hover:bg-blue-50 hover:text-[#1E3A8A]"
                }`}
              >
                <PencilLine className="w-3.5 h-3.5" />
                <span>{isEditingSlide ? "Đang sửa slide" : "Sửa slide này (0 API)"}</span>
              </button>
            </>
          )}
          {(onAddCustomSlideWithPrompt || onInsertManualSlide) && (
            <button
              type="button"
              onClick={() => {
                setShowAddSlidePanel((v) => !v);
                if (!showAddSlidePanel) setIsEditingSlide(false);
              }}
              title="Tạo thêm slide mới theo prompt bất kỳ (trò chơi củng cố, trò chơi khởi động, tình huống, bảng biểu...)"
              className={`h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold rounded-lg border transition-colors ${
                showAddSlidePanel
                  ? "bg-amber-600 text-white border-amber-700"
                  : "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>+ Tạo slide mới</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDownloadPptx}
            className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg shadow-2xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tải .pptx</span>
          </button>
        </div>
      </div>

      {/* KHUNG TẠO THÊM SLIDE MỚI THEO PROMPT TỰ DO (TRÒ CHƠI, CỦNG CỐ, TÌNH HUỐNG, KÈM ẢNH...) */}
      {showAddSlidePanel && (onAddCustomSlideWithPrompt || onInsertManualSlide) && (
        <div className="p-4 bg-amber-50/75 border-2 border-amber-300 rounded-xl space-y-3 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
              <Gamepad2 className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Tạo thêm Slide mới theo yêu cầu Prompt (Trò chơi khởi động, Trò chơi củng cố, Tình huống, Bảng biểu...)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAddSlidePanel(false)}
              className="p-1 text-amber-800 hover:text-amber-950 rounded"
              aria-label="Đóng khung tạo slide mới"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Gợi ý nhanh 1 chạm */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-amber-900">
              Gợi ý nhanh (bấm để chọn sẵn hoặc tự gõ yêu cầu bất kỳ bên dưới):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_SLIDE_PRESETS.map((preset, pi) => (
                <button
                  key={pi}
                  type="button"
                  onClick={() => setNewSlidePrompt(preset.prompt)}
                  className="px-2.5 py-1 text-[11px] font-semibold text-amber-950 bg-white hover:bg-amber-100 border border-amber-300 rounded-lg transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Ô nhập Prompt tự do */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Yêu cầu tạo Slide (Prompt tự do)
            </label>
            <textarea
              rows={3}
              value={newSlidePrompt}
              onChange={(e) => setNewSlidePrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && newSlidePrompt.trim()) {
                  void handleSubmitNewSlideWithAi();
                }
              }}
              placeholder="VD: Tạo 1 slide trò chơi củng cố dạng Ai là triệu phú gồm 1 câu hỏi khó về bài học này kèm 4 đáp án A-B-C-D; hoặc Tạo trò chơi Đuổi hình bắt chữ 3 gợi ý..."
              className="w-full p-2.5 text-xs bg-white border border-amber-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
            />
          </div>

          {/* Tùy chọn đính kèm ảnh từ máy tính & chọn vị trí chèn */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
            <div className="md:col-span-7 flex flex-wrap items-center gap-2 p-2 bg-white border border-amber-200 rounded-lg">
              <input
                ref={newSlideImageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadNewSlideImage(f);
                  e.target.value = "";
                }}
              />
              {newSlideImageDataUrl ? (
                <>
                  <img
                    src={newSlideImageDataUrl}
                    alt="Ảnh đính kèm slide mới"
                    className="w-12 h-9 object-cover rounded border border-slate-200 shrink-0"
                  />
                  <input
                    type="text"
                    value={newSlideImageCaption}
                    onChange={(e) => setNewSlideImageCaption(e.target.value)}
                    placeholder="Chú thích ảnh..."
                    className="flex-1 min-w-[120px] h-8 px-2 text-xs border border-slate-300 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={() => setNewSlideImageDataUrl(undefined)}
                    className="h-8 px-2 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md shrink-0"
                  >
                    Bỏ ảnh
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isUploadingNewSlideImg}
                    onClick={() => newSlideImageInputRef.current?.click()}
                    className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md shrink-0"
                  >
                    {isUploadingNewSlideImg ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>Tải ảnh kèm theo (tùy chọn)</span>
                  </button>
                  <span className="text-[11px] text-slate-500">
                    Đính kèm ảnh minh họa trò chơi / sơ đồ thật từ máy tính (0 API)
                  </span>
                </>
              )}
            </div>

            <div className="md:col-span-5 flex items-center gap-2">
              <label className="text-[11px] font-semibold text-slate-700 shrink-0">
                Vị trí chèn:
              </label>
              <select
                value={newSlideInsertMode}
                onChange={(e) =>
                  setNewSlideInsertMode(e.target.value as "after_current" | "end")
                }
                className="flex-1 h-9 px-2.5 text-xs bg-white border border-amber-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
              >
                <option value="after_current">
                  Sau trang hiện tại (Trang {safeIdx + 1})
                </option>
                <option value="end">Cuối bộ Slide (Trang {totalDeck + 1})</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {onInsertManualSlide && (
              <button
                type="button"
                disabled={isAddingCustomSlide}
                onClick={handleCreateManualBlankSlide}
                className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm slide trống tự sửa (0 API)</span>
              </button>
            )}
            {onAddCustomSlideWithPrompt && (
              <button
                type="button"
                disabled={isAddingCustomSlide || !newSlidePrompt.trim()}
                onClick={() => void handleSubmitNewSlideWithAi()}
                className="h-9 inline-flex items-center gap-1.5 px-4 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-45 rounded-lg shadow-2xs transition-colors"
              >
                {isAddingCustomSlide ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>
                  {isAddingCustomSlide
                    ? "AI đang thiết kế Slide..."
                    : "AI Tạo Slide theo Prompt (1 API)"}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Thanh Tùy chọn Claude AI Thiết kế Slide Đẹp (Vẽ Sơ đồ SVG / Bảng biểu / Biểu đồ — Tiết kiệm token) */}
      {(onOpenClaudeKeyModal || onGenerateSlidesWithClaude) && (
        <div className="px-3 py-2 rounded-xl bg-violet-50/75 border border-violet-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 font-bold text-violet-900">
              <Wand2 className="w-3.5 h-3.5 text-violet-700 shrink-0" />
              <span>Tùy chọn Claude AI (Sơ đồ SVG · Bảng · Biểu đồ):</span>
            </span>
            {onOpenClaudeKeyModal && (
              <button
                type="button"
                onClick={onOpenClaudeKeyModal}
                className={`h-7 inline-flex items-center gap-1.5 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                  isClaudeConnected
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                    : "bg-white text-violet-800 border-violet-300 hover:bg-violet-100"
                }`}
              >
                <KeyRound className="w-3 h-3 shrink-0" />
                <span>
                  {isClaudeConnected
                    ? `Claude (${claudeShortLabel})`
                    : "Kết nối Claude Key (tùy chọn)"}
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onEnhanceSingleSlideWithClaude && currentSlide && (
              <>
                <button
                  type="button"
                  disabled={isGeneratingClaudeSlides || isGeneratingSlides}
                  onClick={() =>
                    onEnhanceSingleSlideWithClaude(safeIdx - 1, "diagram_showcase")
                  }
                  title="Chỉ gửi đúng Slide này sang Claude để vẽ Sơ đồ kỹ thuật SVG sắc nét (tiết kiệm ~80% token)"
                  className="h-7 inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold text-violet-900 bg-white hover:bg-violet-100 border border-violet-300 rounded-lg disabled:opacity-50"
                >
                  {isGeneratingClaudeSlides ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3 text-violet-700" />
                  )}
                  <span>Vẽ sơ đồ SVG slide này</span>
                </button>
                <button
                  type="button"
                  disabled={isGeneratingClaudeSlides || isGeneratingSlides}
                  onClick={() =>
                    onEnhanceSingleSlideWithClaude(safeIdx - 1, "table_matrix")
                  }
                  title="Chuyển Slide này thành Bảng biểu chuẩn PowerPoint bằng Claude (tiết kiệm token)"
                  className="h-7 inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold text-violet-900 bg-white hover:bg-violet-100 border border-violet-300 rounded-lg disabled:opacity-50"
                >
                  <Table2 className="w-3 h-3 text-violet-700" />
                  <span>Tạo bảng</span>
                </button>
                <button
                  type="button"
                  disabled={isGeneratingClaudeSlides || isGeneratingSlides}
                  onClick={() =>
                    onEnhanceSingleSlideWithClaude(safeIdx - 1, "chart_visual")
                  }
                  title="Chuyển Slide này thành Biểu đồ số liệu native PowerPoint bằng Claude"
                  className="h-7 inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold text-violet-900 bg-white hover:bg-violet-100 border border-violet-300 rounded-lg disabled:opacity-50"
                >
                  <BarChart3 className="w-3 h-3 text-violet-700" />
                  <span>Biểu đồ</span>
                </button>
              </>
            )}
            {onGenerateSlidesWithClaude && (
              <button
                type="button"
                disabled={isGeneratingClaudeSlides || isGeneratingSlides}
                onClick={onGenerateSlidesWithClaude}
                title="Dùng Claude thiết kế lại toàn bộ Slide với bản tóm tắt nén tiết kiệm ~70% token"
                className="h-7 inline-flex items-center gap-1.5 px-2.5 text-[11px] font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-lg disabled:opacity-50"
              >
                {isGeneratingClaudeSlides ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Wand2 className="w-3 h-3" />
                )}
                <span>
                  {isGeneratingClaudeSlides ? "Claude đang thiết kế..." : "Claude làm cả bộ"}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {showSlideQa && (
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {slideQa.checks.map((c) => (
            <div
              key={c.id}
              className={`p-2 rounded-lg border text-xs ${
                c.passed
                  ? "bg-emerald-50/70 border-emerald-200 text-slate-800"
                  : "bg-amber-50 border-amber-300 text-amber-950"
              }`}
            >
              <div className="font-semibold flex items-center justify-between gap-2">
                <span>{c.title}</span>
                <span className="text-[10px] font-bold">
                  {c.passed ? "✓ ĐẠT" : "Cần chú ý"}
                </span>
              </div>
              <p className="text-[11px] opacity-85 mt-0.5">{c.detail}</p>
            </div>
          ))}
        </div>
      )}

      {/* 16:9 Live Slide Stage */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#1E3A8A] tabular-nums">
              Trang {safeIdx + 1} / {totalDeck}
            </span>
            <span className="font-medium text-slate-700">
              {safeIdx === 0 ? "Trang bìa chuẩn VUTECH" : `Bố cục: ${LAYOUT_LABELS[currentLayout]}`}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
              className="h-7 px-2 inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-medium text-slate-700"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Trước</span>
            </button>
            <button
              type="button"
              disabled={safeIdx >= totalDeck - 1}
              onClick={() => setActiveIdx((i) => Math.min(totalDeck - 1, i + 1))}
              className="h-7 px-2 inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-medium text-slate-700"
            >
              <span>Sau</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 16:9 Slide Canvas */}
        <div
          className="relative w-full aspect-[16/9] rounded-2xl border border-slate-300 shadow-md overflow-hidden select-none"
          style={{
            backgroundColor:
              safeIdx === 0 || currentLayout === "section_hero"
                ? `#${pal.heroBg}`
                : `#${pal.slideBg}`,
          }}
        >
          {safeIdx === 0 ? (
            /* COVER SLIDE */
            <div className="relative h-full w-full p-6 sm:p-8 flex flex-col justify-between text-white overflow-hidden">
              <div
                className="absolute -right-16 -top-16 w-64 h-64 rounded-full opacity-30 pointer-events-none"
                style={{
                  backgroundColor: `#${pal.heroAccentSoft}`,
                  border: `2px solid #${pal.heroAccent}`,
                }}
              />
              <div
                className="absolute left-0 top-0 bottom-0 w-2"
                style={{ backgroundColor: `#${pal.heroAccent}` }}
              />
              <div className="relative z-10 space-y-2.5 max-w-[82%]">
                <span
                  className="inline-block px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold tracking-wide"
                  style={{
                    backgroundColor: `#${pal.heroAccentSoft}`,
                    color: `#${pal.heroAccent}`,
                  }}
                >
                  TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH · VUTECH
                </span>
                <div className="text-xs sm:text-sm text-slate-300 font-medium">
                  {material.courseCode} · {material.courseName} · {material.faculty}
                </div>
                <h3 className="font-display text-xl sm:text-3xl font-bold leading-tight text-white pt-1">
                  {material.lessonTitle}
                </h3>
                <div
                  className="w-20 h-1 rounded-full"
                  style={{ backgroundColor: `#${pal.accent}` }}
                />
              </div>
              <div className="relative z-10 grid grid-cols-3 gap-2 pt-3">
                <div className="px-3 py-2 rounded-lg bg-white/10 border border-white/15 text-[11px] text-slate-100 truncate">
                  {material.lecturer ? `GV: ${material.lecturer}` : `${material.credits} tín chỉ`}
                </div>
                <div className="px-3 py-2 rounded-lg bg-white/10 border border-white/15 text-[11px] text-slate-100 truncate">
                  {material.periods || "Phân nhịp 15–20 phút"}
                </div>
                <div className="px-3 py-2 rounded-lg bg-white/10 border border-white/15 text-[11px] text-slate-100 truncate">
                  {material.versionLabel || `v${material.version}.0`} · vutech.edu.vn
                </div>
              </div>
            </div>
          ) : currentSlide && currentLayout === "section_hero" ? (
            /* SECTION HERO */
            <div className="relative h-full w-full p-6 sm:p-8 flex flex-col justify-between text-white overflow-hidden">
              <div
                className="absolute left-0 top-0 bottom-0 w-2"
                style={{ backgroundColor: `#${pal.accent}` }}
              />
              <div className="space-y-2 max-w-[88%]">
                <div
                  className="text-xs font-bold tracking-wider uppercase"
                  style={{ color: `#${pal.heroAccent}` }}
                >
                  PHẦN {String(currentSlide.slideNumber).padStart(2, "0")}
                  {currentSlide.cloTag ? ` · ${currentSlide.cloTag}` : ""}
                </div>
                <h3 className="font-display text-xl sm:text-3xl font-bold leading-tight">
                  {currentSlide.title}
                </h3>
                {(currentSlide.subtitle || currentSlide.keyMessage) && (
                  <p className="p-3 rounded-xl bg-white/10 border border-white/15 text-xs sm:text-sm text-slate-100 leading-relaxed">
                    {currentSlide.subtitle || currentSlide.keyMessage}
                  </p>
                )}
              </div>
              {currentSlide.bullets.length > 0 && (
                <div className="grid grid-cols-3 gap-2.5">
                  {currentSlide.bullets.slice(0, 3).map((b, bi) => (
                    <div
                      key={bi}
                      className="p-2.5 rounded-xl bg-white/10 border border-white/15 text-[11px] sm:text-xs text-white leading-snug"
                    >
                      {b}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : currentSlide ? (
            /* STANDARD CHROME CONTENT SLIDES */
            <div className="h-full w-full flex flex-col justify-between p-4 sm:p-6">
              {/* Header */}
              <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-slate-200/90">
                <div className="min-w-0">
                  <div
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: `#${pal.secondary}` }}
                  >
                    {LAYOUT_LABELS[currentLayout]}
                  </div>
                  <h3
                    className="font-display text-base sm:text-xl font-bold leading-tight truncate mt-0.5"
                    style={{ color: `#${pal.primary}` }}
                  >
                    {currentSlide.title}
                  </h3>
                </div>
                {currentSlide.cloTag && (
                  <span
                    className="px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0"
                    style={{
                      backgroundColor: `#${pal.surfaceAlt}`,
                      color: `#${pal.primary}`,
                      borderColor: `#${pal.secondary}`,
                    }}
                  >
                    {currentSlide.cloTag}
                  </span>
                )}
              </div>

              {/* Dynamic Graphic Body */}
              <div className="flex-1 min-h-0 py-3 flex flex-col justify-center overflow-hidden">
                {currentLayout === "process_flow" ? (
                  <div className="flex items-stretch gap-1.5 sm:gap-2">
                    {(currentSlide.diagramNodes && currentSlide.diagramNodes.length >= 2
                      ? currentSlide.diagramNodes.slice(0, 4)
                      : currentSlide.bullets.slice(0, 4).map((b, bi) => ({
                          step: `0${bi + 1}`,
                          title: b.split(":")[0] || `Bước ${bi + 1}`,
                          detail: b.includes(":") ? b.split(":").slice(1).join(":") : b,
                        }))
                    ).map((node, ni, arr) => (
                      <React.Fragment key={ni}>
                        <div className="flex-1 min-w-0 p-2.5 sm:p-3 rounded-xl bg-white border border-slate-200 shadow-2xs flex flex-col items-center text-center">
                          <span
                            className="w-7 h-7 rounded-full text-white text-xs font-bold inline-flex items-center justify-center mb-1.5 shrink-0"
                            style={{
                              backgroundColor: `#${ni % 2 === 0 ? pal.primary : pal.secondary}`,
                            }}
                          >
                            {node.step || `0${ni + 1}`}
                          </span>
                          <div
                            className="text-xs font-bold leading-snug line-clamp-2"
                            style={{ color: `#${pal.primary}` }}
                          >
                            {node.title}
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1 line-clamp-3 leading-snug">
                            {node.detail}
                          </p>
                        </div>
                        {ni < arr.length - 1 && (
                          <div className="flex items-center shrink-0">
                            <ArrowRight
                              className="w-4 h-4"
                              style={{ color: `#${pal.accent}` }}
                            />
                          </div>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                ) : currentLayout === "comparison_grid" ? (
                  <div className="grid grid-cols-2 gap-3 h-full">
                    {[
                      {
                        title: currentSlide.comparison?.leftTitle || "Khía cạnh A",
                        pts:
                          currentSlide.comparison?.leftPoints ||
                          currentSlide.bullets.slice(0, Math.ceil(currentSlide.bullets.length / 2)),
                        color: pal.primary,
                      },
                      {
                        title: currentSlide.comparison?.rightTitle || "Khía cạnh B",
                        pts:
                          currentSlide.comparison?.rightPoints ||
                          currentSlide.bullets.slice(Math.ceil(currentSlide.bullets.length / 2)),
                        color: pal.secondary,
                      },
                    ].map((col, ci) => (
                      <div
                        key={ci}
                        className="rounded-xl bg-white border border-slate-200 overflow-hidden flex flex-col"
                      >
                        <div
                          className="px-3 py-2 text-xs font-bold text-white truncate"
                          style={{ backgroundColor: `#${col.color}` }}
                        >
                          {col.title}
                        </div>
                        <ul className="p-3 space-y-1.5 text-xs text-slate-800 list-disc pl-6">
                          {col.pts.slice(0, 4).map((p, pi) => (
                            <li key={pi} className="leading-snug line-clamp-2">
                              {p}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : currentLayout === "kpi_highlights" ? (
                  <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                    {(currentSlide.highlightStats && currentSlide.highlightStats.length >= 2
                      ? currentSlide.highlightStats.slice(0, 3)
                      : currentSlide.bullets.slice(0, 3).map((b, bi) => ({
                          value: `0${bi + 1}`,
                          label: b.split(":")[0] || "Trọng tâm",
                          caption: b.includes(":") ? b.split(":").slice(1).join(":") : b,
                        }))
                    ).map((st, si) => {
                      const colors = [pal.primary, pal.secondary, pal.accent];
                      const col = colors[si % colors.length];
                      return (
                        <div
                          key={si}
                          className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs text-center flex flex-col justify-center"
                          style={{ borderTop: `4px solid #${col}` }}
                        >
                          <div
                            className="font-display text-lg sm:text-2xl font-extrabold truncate"
                            style={{ color: `#${col}` }}
                          >
                            {st.value}
                          </div>
                          <div className="text-xs font-bold text-slate-900 mt-1 line-clamp-2">
                            {st.label}
                          </div>
                          {st.caption && (
                            <div className="text-[11px] text-slate-600 mt-1 line-clamp-3">
                              {st.caption}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : currentLayout === "worked_example" ? (
                  <div className="grid grid-cols-12 gap-3 h-full">
                    <div className="col-span-5 p-3 rounded-xl bg-white border border-slate-200 flex flex-col justify-center">
                      <div
                        className="text-[10px] font-bold uppercase mb-1.5"
                        style={{ color: `#${pal.primary}` }}
                      >
                        Phân tích bài toán
                      </div>
                      <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-800">
                        {currentSlide.bullets.slice(0, 4).map((b, bi) => (
                          <li key={bi} className="leading-snug line-clamp-2">
                            {b}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div
                      className="col-span-7 p-3 rounded-xl flex flex-col overflow-hidden"
                      style={{ backgroundColor: `#${pal.codeBg}` }}
                    >
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                        </div>
                        <span
                          className="text-[10px] font-semibold"
                          style={{ color: `#${pal.heroAccent}` }}
                        >
                          Công thức / Mã nguồn / Kết quả
                        </span>
                      </div>
                      <pre
                        className="text-[11px] font-mono whitespace-pre-wrap overflow-y-auto flex-1 leading-relaxed"
                        style={{ color: `#${pal.codeText}` }}
                      >
                        {currentSlide.codeOrFormula || currentSlide.keyMessage}
                      </pre>
                    </div>
                  </div>
                ) : currentLayout === "quiz_interactive" ? (
                  <div className="space-y-2.5">
                    <div
                      className="p-3 rounded-xl text-white text-xs sm:text-sm font-semibold leading-snug"
                      style={{ backgroundColor: `#${pal.heroBg}` }}
                    >
                      {currentSlide.subtitle || currentSlide.keyMessage || currentSlide.bullets[0]}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(currentSlide.quizOptions && currentSlide.quizOptions.length >= 2
                        ? currentSlide.quizOptions.slice(0, 4)
                        : currentSlide.bullets.slice(0, 4)
                      ).map((opt, oi) => {
                        const cols = [pal.primary, pal.secondary, pal.accent, "059669"];
                        return (
                          <div
                            key={oi}
                            className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center gap-2.5"
                          >
                            <span
                              className="w-7 h-7 rounded-lg text-white text-xs font-bold inline-flex items-center justify-center shrink-0"
                              style={{ backgroundColor: `#${cols[oi % 4]}` }}
                            >
                              {String.fromCharCode(65 + oi)}
                            </span>
                            <span className="text-xs text-slate-800 line-clamp-2 leading-snug">
                              {opt}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : currentLayout === "summary_takeaways" ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-2.5">
                      {currentSlide.bullets.slice(0, 3).map((b, bi) => (
                        <div
                          key={bi}
                          className="p-3 rounded-xl bg-white border border-slate-200 space-y-1"
                        >
                          <div
                            className="font-display text-lg font-extrabold"
                            style={{ color: `#${pal.secondary}` }}
                          >
                            0{bi + 1}
                          </div>
                          <p className="text-xs text-slate-800 leading-snug line-clamp-4">
                            {b}
                          </p>
                        </div>
                      ))}
                    </div>
                    <div
                      className="p-2.5 rounded-xl text-white text-xs flex items-center gap-2"
                      style={{
                        backgroundColor: `#${pal.heroBg}`,
                        borderLeft: `4px solid #${pal.accent}`,
                      }}
                    >
                      <Sparkles
                        className="w-4 h-4 shrink-0"
                        style={{ color: `#${pal.heroAccent}` }}
                      />
                      <span className="font-semibold line-clamp-2">
                        {currentSlide.keyMessage || currentSlide.subtitle || "Hoàn thành bài kiểm tra nhanh sau buổi học."}
                      </span>
                    </div>
                  </div>
                ) : currentLayout === "table_matrix" &&
                  currentSlide.tableData &&
                  currentSlide.tableData.headers.length >= 2 ? (
                  <div className="space-y-2">
                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead>
                          <tr style={{ backgroundColor: `#${pal.primary}` }}>
                            {currentSlide.tableData.headers.slice(0, 5).map((h, hi) => (
                              <th
                                key={hi}
                                className="py-2 px-2.5 font-bold text-white border-r border-white/15 last:border-r-0"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {currentSlide.tableData.rows.slice(0, 6).map((row, ri) => (
                            <tr
                              key={ri}
                              style={{
                                backgroundColor:
                                  ri % 2 === 0 ? `#${pal.surface}` : `#${pal.surfaceAlt}`,
                              }}
                              className="border-t border-slate-200"
                            >
                              {currentSlide.tableData!.headers.slice(0, 5).map((_, ci) => (
                                <td
                                  key={ci}
                                  className={`py-1.5 px-2.5 leading-snug ${
                                    ci === 0 ? "font-bold" : "text-slate-800"
                                  }`}
                                  style={ci === 0 ? { color: `#${pal.primary}` } : undefined}
                                >
                                  {row[ci] || "—"}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {currentSlide.tableData.caption && (
                      <div className="text-[10px] italic text-slate-500">
                        {currentSlide.tableData.caption}
                      </div>
                    )}
                  </div>
                ) : currentLayout === "chart_visual" &&
                  currentSlide.chartData &&
                  currentSlide.chartData.labels.length >= 2 ? (
                  <div className="grid grid-cols-12 gap-3 h-full items-center">
                    <div className="col-span-7 p-2.5 rounded-xl bg-white border border-slate-200 h-full flex flex-col justify-between">
                      {currentSlide.chartData.title && (
                        <div
                          className="text-[11px] font-bold text-center"
                          style={{ color: `#${pal.primary}` }}
                        >
                          {currentSlide.chartData.title}
                        </div>
                      )}
                      <div className="flex-1 min-h-0">
                        {renderChartPreviewSvg(currentSlide.chartData, pal)}
                      </div>
                    </div>
                    <div className="col-span-5 flex flex-col gap-2">
                      {(currentSlide.bullets.length > 0
                        ? currentSlide.bullets
                        : [currentSlide.keyMessage || currentSlide.title]
                      )
                        .slice(0, 4)
                        .map((b, bi) => (
                          <div
                            key={bi}
                            className="p-2 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-800 leading-snug"
                            style={{
                              borderLeft: `3px solid #${bi % 2 === 0 ? pal.primary : pal.secondary}`,
                            }}
                          >
                            {b}
                          </div>
                        ))}
                    </div>
                  </div>
                ) : currentLayout === "diagram_showcase" &&
                  (currentSlide.imageDataUrl || currentSlide.svgDiagram) ? (
                  (() => {
                    const placement = currentSlide.imagePlacement || "left";
                    const mediaCard = (
                      <div
                        className={`${
                          placement === "full" ? "w-full" : "col-span-7"
                        } p-2.5 rounded-xl bg-white border border-slate-200 h-full flex flex-col items-center justify-center overflow-hidden`}
                      >
                        {currentSlide.imageDataUrl ? (
                          <img
                            src={currentSlide.imageDataUrl}
                            alt={currentSlide.imageCaption || currentSlide.title}
                            className="max-h-full max-w-full object-contain rounded-lg"
                          />
                        ) : (
                          (() => {
                            const safeSvg = sanitizeSlideSvg(currentSlide.svgDiagram);
                            return safeSvg ? (
                              <div
                                className="w-full h-full flex items-center justify-center [&>svg]:w-full [&>svg]:h-full [&>svg]:max-h-[260px]"
                                dangerouslySetInnerHTML={{ __html: safeSvg }}
                              />
                            ) : null;
                          })()
                        )}
                        {currentSlide.imageCaption && (
                          <div className="text-[10px] italic text-slate-500 mt-1 text-center truncate max-w-full">
                            {currentSlide.imageCaption}
                          </div>
                        )}
                      </div>
                    );
                    if (placement === "full") {
                      return <div className="h-full w-full flex">{mediaCard}</div>;
                    }
                    const pointsCol = (
                      <div className="col-span-5 flex flex-col gap-2">
                        {(currentSlide.bullets.length > 0
                          ? currentSlide.bullets
                          : [currentSlide.keyMessage || currentSlide.title]
                        )
                          .slice(0, 4)
                          .map((b, bi) => (
                            <div
                              key={bi}
                              className="p-2 rounded-lg bg-white border border-slate-200 flex items-start gap-2 text-[11px] text-slate-800 leading-snug"
                            >
                              <span
                                className="w-5 h-5 rounded-full text-[10px] font-bold inline-flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: `#${pal.surfaceAlt}`,
                                  color: `#${pal.primary}`,
                                }}
                              >
                                {bi + 1}
                              </span>
                              <span className="line-clamp-3">{b}</span>
                            </div>
                          ))}
                      </div>
                    );
                    return (
                      <div className="grid grid-cols-12 gap-3 h-full items-center">
                        {placement === "right" ? (
                          <>
                            {pointsCol}
                            {mediaCard}
                          </>
                        ) : (
                          <>
                            {mediaCard}
                            {pointsCol}
                          </>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  /* split_cards */
                  <div className="grid grid-cols-12 gap-3 h-full">
                    <div className="col-span-8 flex flex-col justify-center gap-2">
                      {currentSlide.bullets.slice(0, 4).map((b, bi) => (
                        <div
                          key={bi}
                          className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center gap-2.5"
                          style={{
                            borderLeft: `4px solid #${bi % 2 === 0 ? pal.primary : pal.secondary}`,
                          }}
                        >
                          <span
                            className="text-xs font-extrabold tabular-nums shrink-0"
                            style={{ color: `#${pal.secondary}` }}
                          >
                            0{bi + 1}
                          </span>
                          <span className="text-xs text-slate-800 leading-snug line-clamp-2">
                            {b}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div
                      className="col-span-4 p-3.5 rounded-xl text-white flex flex-col justify-between"
                      style={{ backgroundColor: `#${pal.heroBg}` }}
                    >
                      <span
                        className="self-start px-2 py-0.5 rounded-full text-[10px] font-bold"
                        style={{ backgroundColor: `#${pal.accent}` }}
                      >
                        THÔNG ĐIỆP CỐT LÕI
                      </span>
                      <p className="font-display text-sm sm:text-base font-bold leading-snug line-clamp-5">
                        {currentSlide.keyMessage ||
                          currentSlide.subtitle ||
                          currentSlide.bullets[0]}
                      </p>
                      <span
                        className="text-[10px] font-medium"
                        style={{ color: `#${pal.heroAccent}` }}
                      >
                        {currentSlide.cloTag || material.courseCode}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer Progress Bar */}
              <div className="space-y-1">
                <div className="h-1 w-full bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.round(((safeIdx + 1) / totalDeck) * 100)}%`,
                      backgroundColor: `#${pal.secondary}`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <span className="truncate">
                    {material.courseCode} · {material.lessonTitle}
                  </span>
                  <span className="font-bold tabular-nums shrink-0" style={{ color: `#${pal.primary}` }}>
                    {safeIdx + 1} / {totalDeck}
                  </span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Filmstrip Thumbnails */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveIdx(0)}
          className={`shrink-0 w-28 p-2 rounded-lg border text-left transition-all ${
            safeIdx === 0
              ? "border-[#1E3A8A] ring-2 ring-[#1E3A8A]/20 bg-blue-50"
              : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <div className="text-[10px] font-bold text-[#1E3A8A]">01 · Trang bìa</div>
          <div className="text-[11px] text-slate-700 truncate mt-0.5">
            {material.lessonTitle}
          </div>
        </button>
        {slides.map((s, idx) => {
          const isCurrent = safeIdx === idx + 1;
          const lay = resolveSlideLayout(s, idx);
          return (
            <button
              key={s.slideNumber}
              type="button"
              onClick={() => setActiveIdx(idx + 1)}
              className={`shrink-0 w-32 p-2 rounded-lg border text-left transition-all ${
                isCurrent
                  ? "border-[#1E3A8A] ring-2 ring-[#1E3A8A]/20 bg-blue-50"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="text-[10px] font-bold text-[#1E3A8A] truncate">
                {String(idx + 2).padStart(2, "0")} · {LAYOUT_LABELS[lay]}
              </div>
              <div className="text-[11px] text-slate-700 truncate mt-0.5">
                {s.title}
              </div>
            </button>
          );
        })}
        {(onAddCustomSlideWithPrompt || onInsertManualSlide) && (
          <button
            type="button"
            onClick={() => {
              setShowAddSlidePanel(true);
              setIsEditingSlide(false);
            }}
            className="shrink-0 w-28 p-2 rounded-lg border-2 border-dashed border-amber-300 bg-amber-50/60 hover:bg-amber-100/70 text-center transition-all flex flex-col items-center justify-center gap-0.5 text-amber-900"
          >
            <Plus className="w-4 h-4" />
            <span className="text-[10px] font-bold">Thêm slide mới</span>
          </button>
        )}
      </div>

      {/* Inline 0-API Slide Editor (có tích hợp Tải / Kéo-thả / Dán ảnh từ máy tính & Đổi vị trí / Xóa slide) */}
      {isEditingSlide && currentSlide && onUpdateSlide && (
        <div className="p-4 bg-blue-50/70 border-2 border-blue-300 rounded-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#1E3A8A] flex items-center gap-1.5">
              <PencilLine className="w-4 h-4" />
              <span>
                Sửa thủ công Slide {currentSlide.slideNumber} (0 API · tự lưu vào bài &amp; xuất .pptx)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {onMoveSlide && safeIdx > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    onMoveSlide(safeIdx - 1, safeIdx - 2);
                    setActiveIdx(safeIdx - 1);
                  }}
                  title="Đẩy slide này lên trước 1 vị trí"
                  className="h-7 inline-flex items-center gap-1 px-2 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>Đẩy lên</span>
                </button>
              )}
              {onMoveSlide && safeIdx >= 1 && safeIdx < slides.length && (
                <button
                  type="button"
                  onClick={() => {
                    onMoveSlide(safeIdx - 1, safeIdx);
                    setActiveIdx(safeIdx + 1);
                  }}
                  title="Đẩy slide này xuống sau 1 vị trí"
                  className="h-7 inline-flex items-center gap-1 px-2 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md"
                >
                  <span>Đẩy xuống</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
              {onDeleteSlide && slides.length > 1 && (
                confirmDeleteSlide ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteSlide(safeIdx - 1);
                        setConfirmDeleteSlide(false);
                        setIsEditingSlide(false);
                      }}
                      className="h-7 px-2 text-[11px] font-bold text-white bg-red-600 hover:bg-red-700 rounded-md"
                    >
                      Xác nhận xóa
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSlide(false)}
                      className="h-7 px-2 text-[11px] text-slate-600 bg-white border border-slate-300 rounded-md"
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSlide(true)}
                    className="h-7 inline-flex items-center gap-1 px-2 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Xóa slide</span>
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => setIsEditingSlide(false)}
                className="p-1 text-slate-500 hover:text-slate-800 rounded"
                aria-label="Đóng khung sửa slide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* MÔ TẢ THÊM ĐỂ AI CHỈNH SỬA RIÊNG SLIDE NÀY (1 API) */}
          {onRefineSingleSlideWithPrompt && (
            <div className="p-3 bg-indigo-50/80 border border-indigo-200 rounded-xl space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1E3A8A] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-700" />
                  <span>Mô tả thêm để AI chỉnh sửa riêng Slide {currentSlide.slideNumber} (1 API)</span>
                </span>
                <div className="flex flex-wrap gap-1">
                  {[
                    "Đổi thành bảng so sánh rõ ràng",
                    "Vẽ sơ đồ SVG minh họa trực quan",
                    "Rút gọn chữ cho thoáng đẹp hơn",
                    "Biến thành trò chơi trắc nghiệm nhanh",
                  ].map((chip, ci) => (
                    <button
                      key={ci}
                      type="button"
                      onClick={() => setEditAiPrompt(chip)}
                      className="px-2 py-0.5 text-[10px] font-semibold text-[#1E3A8A] bg-white hover:bg-indigo-100 border border-indigo-200 rounded-md"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={editAiPrompt}
                  onChange={(e) => setEditAiPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && editAiPrompt.trim() && !isRefiningSingleSlide) {
                      e.preventDefault();
                      void handleSubmitSingleSlideAiRefine();
                    }
                  }}
                  placeholder="Nhập mô tả yêu cầu sửa slide này (VD: thêm ví dụ thực tế doanh nghiệp, đổi thành sơ đồ 4 bước, vẽ biểu đồ cột...)"
                  className="flex-1 h-9 px-3 text-xs bg-white border border-indigo-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
                />
                <button
                  type="button"
                  disabled={isRefiningSingleSlide || !editAiPrompt.trim()}
                  onClick={() => void handleSubmitSingleSlideAiRefine()}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-45 rounded-lg shrink-0 transition-colors"
                >
                  {isRefiningSingleSlide ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{isRefiningSingleSlide ? "AI đang sửa slide..." : "AI Sửa Slide này"}</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Tiêu đề Slide
              </label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Kiểu bố cục đồ họa
              </label>
              <select
                value={editLayout}
                onChange={(e) => setEditLayout(e.target.value as SlideLayoutType)}
                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
              >
                {(Object.keys(LAYOUT_LABELS) as SlideLayoutType[]).map((key) => (
                  <option key={key} value={key}>
                    {LAYOUT_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Phụ đề / Câu hỏi dẫn (tùy chọn)
              </label>
              <input
                type="text"
                value={editSubtitle}
                onChange={(e) => setEditSubtitle(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Thông điệp cốt lõi (khung nhấn chân slide)
              </label>
              <input
                type="text"
                value={editKeyMessage}
                onChange={(e) => setEditKeyMessage(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Các ý chính trên mặt Slide (mỗi dòng 1 ý gọn)
              </label>
              <textarea
                rows={4}
                value={editBulletsText}
                onChange={(e) => setEditBulletsText(e.target.value)}
                className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Lời giảng của Giảng viên (Speaker Notes)
              </label>
              <textarea
                rows={4}
                value={editSpeakerNotes}
                onChange={(e) => setEditSpeakerNotes(e.target.value)}
                className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
              />
            </div>
          </div>

          {(editLayout === "worked_example" || editCodeOrFormula.trim().length > 0) && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Ví dụ / Công thức / Mã nguồn minh họa (khung nền tối)
              </label>
              <textarea
                rows={3}
                value={editCodeOrFormula}
                onChange={(e) => setEditCodeOrFormula(e.target.value)}
                className="w-full p-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
              />
            </div>
          )}

          {/* KHUNG TẢI / KÉO-THẢ / DÁN ẢNH TỪ MÁY TÍNH NGAY TRONG MỤC SỬA THỦ CÔNG */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingEditImg(true);
            }}
            onDragLeave={() => setIsDraggingEditImg(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingEditImg(false);
              const f = e.dataTransfer.files?.[0];
              if (f && f.type.startsWith("image/")) void handleUploadSlideImage(f);
            }}
            onPaste={(e) => {
              const items = Array.from(e.clipboardData?.items || []);
              const imgItem = items.find((it) => it.type.startsWith("image/"));
              const f = imgItem?.getAsFile();
              if (f) {
                e.preventDefault();
                void handleUploadSlideImage(f);
              }
            }}
            className={`p-3 rounded-xl border transition-colors space-y-2.5 ${
              isDraggingEditImg
                ? "bg-teal-50 border-teal-500 border-dashed ring-2 ring-teal-400/30"
                : "bg-white border-teal-200/90"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                <ImagePlus className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Hình ảnh minh họa từ máy tính (tăng tương tác trực quan · 0 API)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isUploadingImage}
                  onClick={() => imageInputRef.current?.click()}
                  className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors"
                >
                  {isUploadingImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{editImageDataUrl ? "Đổi ảnh khác" : "Tải ảnh từ máy tính"}</span>
                </button>
                {editImageDataUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveSlideImage}
                    className="h-8 inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Gỡ ảnh</span>
                  </button>
                )}
              </div>
            </div>

            {editImageDataUrl ? (
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <img
                    src={editImageDataUrl}
                    alt={editImageCaption || editTitle}
                    className="w-28 h-20 object-contain bg-slate-50 rounded-lg border border-slate-200 shrink-0 p-1"
                  />
                  <div className="flex-1 w-full space-y-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Chú thích hiển thị dưới ảnh trên Slide
                      </label>
                      <input
                        type="text"
                        value={editImageCaption}
                        onChange={(e) => setEditImageCaption(e.target.value)}
                        placeholder="VD: Hình 1. Sơ đồ nguyên lý / Hình ảnh thiết bị thực tế..."
                        className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Vị trí hiển thị ảnh:
                      </span>
                      {(
                        [
                          { key: "left", label: "Ảnh trái · Chữ phải" },
                          { key: "right", label: "Chữ trái · Ảnh phải" },
                          { key: "full", label: "Ảnh lớn toàn khung" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleChangeImagePlacement(opt.key)}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                            editImagePlacement === opt.key
                              ? "bg-teal-700 text-white border-teal-700"
                              : "bg-white text-slate-700 border-slate-300 hover:bg-teal-50"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="text-[10px] text-teal-700">
                  ✓ Ảnh đã tự động nén nhẹ và nhúng thẳng vào slide trình chiếu &amp; file .pptx đúng vị trí đã chọn.
                </div>
              </div>
            ) : (
              <div className="p-2.5 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Bấm <strong>Tải ảnh từ máy tính</strong>, <strong>kéo-thả ảnh</strong> (PNG/JPG/WebP) vào khung này, hoặc bấm vào đây rồi nhấn <strong>Ctrl+V</strong> để dán nhanh ảnh chụp màn hình.
                </span>
              </div>
            )}

            {!editImageDataUrl && currentSlide.svgDiagram && (
              <div className="pt-1">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Chú thích sơ đồ SVG hiện có
                </label>
                <input
                  type="text"
                  value={editImageCaption}
                  onChange={(e) => setEditImageCaption(e.target.value)}
                  placeholder="VD: Hình 1. Sơ đồ khối mạch điều khiển..."
                  className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsEditingSlide(false)}
              className="h-8 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSaveInlineSlideEdit}
              className="h-8 inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg shadow-2xs"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Lưu thay đổi Slide</span>
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Speaker Notes & Visual Guide (Cleanly separated from slide face!) */}
      {currentSlide && (
        <div className="border border-slate-200 rounded-xl bg-slate-50 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className="w-full px-3.5 py-2 bg-white border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-800"
          >
            <span className="inline-flex items-center gap-1.5">
              <MessageSquareText className="w-3.5 h-3.5 text-[#1E3A8A]" />
              <span>Lời giảng (Speaker Notes) &amp; Ghi chú minh họa Slide {currentSlide.slideNumber}</span>
            </span>
            <span className="text-[11px] text-[#1E3A8A]">
              {showNotes ? "Thu gọn" : "Mở xem"}
            </span>
          </button>
          {showNotes && (
            <div className="p-3.5 space-y-2.5 text-xs text-slate-700 leading-relaxed">
              <p className="whitespace-pre-line">{currentSlide.speakerNotes}</p>
              {currentSlide.visualSuggestion && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex items-start gap-2">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Ghi chú cho giảng viên (không hiển thị trên mặt slide):</strong>{" "}
                    {currentSlide.visualSuggestion}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
