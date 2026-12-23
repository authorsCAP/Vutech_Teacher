import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Palette,
  PencilLine,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import type {
  DigitalMaterial,
  SlideItem,
  SlideLayoutType,
  SlideThemeKey,
} from "../types/vutech";
import { SLIDE_THEMES } from "../utils/slideDeckExporter";
import { auditAndPolishSlideDeck } from "../utils/slideDeckQuality";

interface SlideDeckPreviewProps {
  material: DigitalMaterial;
  slides: SlideItem[];
  themeKey: SlideThemeKey;
  isGeneratingSlides: boolean;
  onChangeTheme: (theme: SlideThemeKey) => void;
  onUpdateSlide?: (slideIndex: number, updatedSlide: SlideItem) => void;
  onRegenerateSlides: () => void;
  onBuildInstantSlides?: () => void;
  onDownloadPptx: () => void;
}

const LAYOUT_LABELS: Record<SlideLayoutType, string> = {
  section_hero: "Mở bài Hero",
  kpi_highlights: "Thẻ chỉ số / Trụ cột",
  process_flow: "Sơ đồ quy trình",
  comparison_grid: "So sánh 2 vế",
  worked_example: "Ví dụ / Code / Công thức",
  split_cards: "Thẻ nội dung + Điểm nhấn",
  quiz_interactive: "Quiz tương tác 2×2",
  summary_takeaways: "Tổng kết & Vận dụng",
};

function resolveSlideLayout(s: SlideItem, idx: number): SlideLayoutType {
  if (s.layout) return s.layout;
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

export const SlideDeckPreview: React.FC<SlideDeckPreviewProps> = ({
  material,
  slides: rawSlides,
  themeKey,
  isGeneratingSlides,
  onChangeTheme,
  onUpdateSlide,
  onRegenerateSlides,
  onBuildInstantSlides,
  onDownloadPptx,
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [showNotes, setShowNotes] = useState(true);
  const [showSlideQa, setShowSlideQa] = useState(false);
  const [isEditingSlide, setIsEditingSlide] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editSubtitle, setEditSubtitle] = useState("");
  const [editLayout, setEditLayout] = useState<SlideLayoutType>("split_cards");
  const [editKeyMessage, setEditKeyMessage] = useState("");
  const [editBulletsText, setEditBulletsText] = useState("");
  const [editCodeOrFormula, setEditCodeOrFormula] = useState("");
  const [editSpeakerNotes, setEditSpeakerNotes] = useState("");

  const { slides, report: slideQa } = auditAndPolishSlideDeck(rawSlides, material);

  useEffect(() => {
    setActiveIdx(0);
    setIsEditingSlide(false);
  }, [material.id, slides.length]);

  const pal = SLIDE_THEMES[themeKey] || SLIDE_THEMES.vutech_navy;
  const totalDeck = slides.length + 1; // Index 0 = Cover slide, 1..N = slides
  const safeIdx = Math.max(0, Math.min(totalDeck - 1, activeIdx));
  const currentSlide = safeIdx === 0 ? null : slides[safeIdx - 1];
  const currentLayout = currentSlide
    ? resolveSlideLayout(currentSlide, safeIdx - 1)
    : "section_hero";

  useEffect(() => {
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
    setEditSpeakerNotes(currentSlide.speakerNotes || "");
  }, [safeIdx, currentSlide]);

  const handleSaveInlineSlideEdit = () => {
    if (!currentSlide || !onUpdateSlide || safeIdx <= 0) return;
    const cleanedBullets = editBulletsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const updated: SlideItem = {
      ...currentSlide,
      title: editTitle.trim() || currentSlide.title,
      subtitle: editSubtitle.trim() || undefined,
      layout: editLayout,
      keyMessage: editKeyMessage.trim() || undefined,
      bullets: cleanedBullets.length > 0 ? cleanedBullets : currentSlide.bullets,
      codeOrFormula: editCodeOrFormula.trim() || undefined,
      speakerNotes: editSpeakerNotes.trim() || currentSlide.speakerNotes,
    };
    if (editLayout === "quiz_interactive" && cleanedBullets.length >= 2) {
      updated.quizOptions = cleanedBullets.slice(0, 4);
    }
    onUpdateSlide(safeIdx - 1, updated);
    setIsEditingSlide(false);
  };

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
            <button
              type="button"
              onClick={() => setIsEditingSlide((v) => !v)}
              title="Sửa trực tiếp tiêu đề, nội dung, bố cục hoặc lời giảng của slide này (0 API)"
              className={`h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold rounded-lg border transition-colors ${
                isEditingSlide
                  ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                  : "bg-white text-slate-800 border-slate-300 hover:bg-blue-50 hover:text-[#1E3A8A]"
              }`}
            >
              <PencilLine className="w-3.5 h-3.5" />
              <span>{isEditingSlide ? "Đang sửa slide" : "Sửa slide này (0 API)"}</span>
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
      </div>

      {/* Inline 0-API Slide Editor */}
      {isEditingSlide && currentSlide && onUpdateSlide && (
        <div className="p-4 bg-blue-50/70 border-2 border-blue-300 rounded-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#1E3A8A] flex items-center gap-1.5">
              <PencilLine className="w-4 h-4" />
              <span>
                Sửa nhanh Slide {currentSlide.slideNumber} (không tốn lượt API · tự lưu vào bài &amp; xuất .pptx)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsEditingSlide(false)}
              className="p-1 text-slate-500 hover:text-slate-800 rounded"
              aria-label="Đóng khung sửa slide"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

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
