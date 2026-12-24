import type {
  DigitalMaterial,
  SlideItem,
  SlideLayoutType,
  SlideThemeKey,
} from "../types/vutech";
import { sanitizeLessonDocxName } from "./exporters";
import { auditAndPolishSlideDeck } from "./slideDeckQuality";
import { renderSvgToPngDataUrl } from "./slideVisualUtils";

export interface SlidePalette {
  key: SlideThemeKey;
  name: string;
  heroBg: string;
  heroAccent: string;
  heroAccentSoft: string;
  slideBg: string;
  surface: string;
  surfaceAlt: string;
  primary: string;
  secondary: string;
  accent: string;
  ink: string;
  muted: string;
  border: string;
  codeBg: string;
  codeText: string;
}

export const SLIDE_THEMES: Record<SlideThemeKey, SlidePalette> = {
  vutech_navy: {
    key: "vutech_navy",
    name: "VUTECH Navy Học thuật",
    heroBg: "0F2557",
    heroAccent: "38BDF8",
    heroAccentSoft: "1D4ED8",
    slideBg: "F8FAFC",
    surface: "FFFFFF",
    surfaceAlt: "EFF6FF",
    primary: "1E3A8A",
    secondary: "0284C7",
    accent: "D97706",
    ink: "0F172A",
    muted: "475569",
    border: "CBD5E1",
    codeBg: "0F172A",
    codeText: "E2E8F0",
  },
  modern_teal: {
    key: "modern_teal",
    name: "Kỹ thuật Hiện đại (Teal)",
    heroBg: "0F292E",
    heroAccent: "2DD4BF",
    heroAccentSoft: "0F766E",
    slideBg: "F6FAFA",
    surface: "FFFFFF",
    surfaceAlt: "ECFDF5",
    primary: "0F766E",
    secondary: "0284C7",
    accent: "EA580C",
    ink: "0F172A",
    muted: "475569",
    border: "CBD5E1",
    codeBg: "0B1920",
    codeText: "CCFBF1",
  },
  editorial_light: {
    key: "editorial_light",
    name: "Sáng Tối giản (Editorial)",
    heroBg: "1E293B",
    heroAccent: "60A5FA",
    heroAccentSoft: "334155",
    slideBg: "FFFFFF",
    surface: "F8FAFC",
    surfaceAlt: "F1F5F9",
    primary: "1E293B",
    secondary: "2563EB",
    accent: "059669",
    ink: "0F172A",
    muted: "64748B",
    border: "E2E8F0",
    codeBg: "111827",
    codeText: "F1F5F9",
  },
};

const FONT_HEAD = "Segoe UI";
const FONT_BODY = "Segoe UI";
const FONT_MONO = "Consolas";

function truncate(text: string, max: number): string {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + "…";
}

function adaptiveFontSize(
  text: string,
  baseSize: number,
  softLimitChars: number,
  minSize: number
): number {
  const len = (text || "").trim().length;
  if (len <= softLimitChars) return baseSize;
  const overflowRatio = (len - softLimitChars) / Math.max(1, softLimitChars);
  const reduced = Math.round((baseSize - overflowRatio * 4.5) * 2) / 2;
  return Math.max(minSize, Math.min(baseSize, reduced));
}

function resolveLayout(s: SlideItem, idx: number): SlideLayoutType {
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

/**
 * Trình xuất Slide PowerPoint (.pptx) chuẩn Đồ họa & UI/UX:
 * - Bố cục 16:9 hiện đại với 8 layout vector đa dạng (sơ đồ quy trình mũi tên, thẻ chỉ số,
 *   bảng so sánh 2 vế, khung code/công thức nền tối, ô trắc nghiệm 2x2, thẻ tổng kết...).
 * - Tuyệt đối không đặt khung xám "Gợi ý sơ đồ" thô lên mặt slide (đưa sạch vào Speaker Notes).
 */
async function createGraphicSlidesPptxInstance(
  material: DigitalMaterial,
  rawSlides: SlideItem[],
  themeKey: SlideThemeKey = material.slideTheme || "vutech_navy"
) {
  const { slides } = auditAndPolishSlideDeck(rawSlides, material, {
    preserveUserEdits: true,
  });
  const { default: PptxGenJS } = await import("pptxgenjs");
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 13.33" x 7.5"
  pptx.author = "VUTECH Teacher AI — Knowledge Factory";
  pptx.subject = `${material.courseCode} - ${material.lessonTitle}`;
  pptx.title = material.lessonTitle;

  const pal = SLIDE_THEMES[themeKey] || SLIDE_THEMES.vutech_navy;
  const totalDeckSlides = slides.length + 2; // Cover + Objectives/Agenda + Content slides

  // =========================================================================
  // SLIDE 1: COVER HERO (ĐỒ HỌA HÌNH HỌC HIỆN ĐẠI)
  // =========================================================================
  const cover = pptx.addSlide();
  cover.background = { color: pal.heroBg };

  // Decorative geometric shapes (right-side layered modern circles & diagonal bar)
  cover.addShape(pptx.ShapeType.ellipse, {
    x: 9.6,
    y: -1.4,
    w: 5.2,
    h: 5.2,
    fill: { color: pal.heroAccentSoft, transparency: 55 },
    line: { color: pal.heroAccent, width: 1, transparency: 65 },
  });
  cover.addShape(pptx.ShapeType.ellipse, {
    x: 10.6,
    y: 4.1,
    w: 3.8,
    h: 3.8,
    fill: { color: pal.accent, transparency: 78 },
    line: { color: pal.accent, width: 1, transparency: 70 },
  });
  cover.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 0.22,
    h: 7.5,
    fill: { color: pal.heroAccent },
  });

  // Institution eyebrow pill
  cover.addShape(pptx.ShapeType.roundRect, {
    x: 0.85,
    y: 0.85,
    w: 6.4,
    h: 0.44,
    fill: { color: pal.heroAccentSoft, transparency: 35 },
    line: { color: pal.heroAccent, width: 0.75, transparency: 50 },
    rectRadius: 0.22,
  });
  cover.addText("TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH · VUTECH", {
    x: 1.0,
    y: 0.89,
    w: 6.1,
    h: 0.36,
    fontFace: FONT_HEAD,
    fontSize: 11,
    bold: true,
    color: pal.heroAccent,
    valign: "middle",
  });

  // Course subtitle
  cover.addText(`${material.courseCode}  |  ${material.courseName}  ·  ${material.faculty}`, {
    x: 0.85,
    y: 1.55,
    w: 9.8,
    h: 0.42,
    fontFace: FONT_BODY,
    fontSize: 14,
    color: "CBD5E1",
  });

  // Main lesson title (adaptive font size prevents overflow on long Vietnamese titles)
  cover.addText(material.lessonTitle, {
    x: 0.85,
    y: 2.15,
    w: 9.5,
    h: 2.2,
    fontFace: FONT_HEAD,
    fontSize: adaptiveFontSize(material.lessonTitle, 36, 48, 24),
    bold: true,
    color: "FFFFFF",
    valign: "top",
    breakLine: true,
  });

  // Accent divider
  cover.addShape(pptx.ShapeType.rect, {
    x: 0.85,
    y: 4.55,
    w: 1.8,
    h: 0.08,
    fill: { color: pal.accent },
  });

  // Metadata cards strip at bottom
  const metaPills = [
    material.lecturer ? `Giảng viên: ${material.lecturer}` : `Học phần: ${material.credits} tín chỉ`,
    material.periods
      ? `Thời lượng: ${material.periods}`
      : `Chuẩn đầu ra: ${material.mappings.map((m) => m.cloCode).slice(0, 3).join(", ") || "OBE"}`,
    `Phiên bản: ${material.versionLabel || `v${material.version}.0`} · vutech.edu.vn`,
  ];
  metaPills.forEach((txt, pi) => {
    const px = 0.85 + pi * 3.85;
    cover.addShape(pptx.ShapeType.roundRect, {
      x: px,
      y: 6.2,
      w: 3.6,
      h: 0.56,
      fill: { color: "FFFFFF", transparency: 90 },
      line: { color: "FFFFFF", width: 0.6, transparency: 78 },
      rectRadius: 0.1,
    });
    cover.addText(truncate(txt, 40), {
      x: px + 0.15,
      y: 6.24,
      w: 3.3,
      h: 0.48,
      fontFace: FONT_BODY,
      fontSize: 11,
      color: "E2E8F0",
      valign: "middle",
    });
  });

  // =========================================================================
  // SLIDE 2: OBJECTIVES & AGENDA (MỤC TIÊU CHUẨN ĐẦU RA & LỘ TRÌNH)
  // =========================================================================
  const agenda = pptx.addSlide();
  agenda.background = { color: pal.slideBg };
  drawStandardChrome(agenda, pptx, pal, {
    eyebrow: "MỤC TIÊU & LỘ TRÌNH BUỔI HỌC",
    title: "Chuẩn đầu ra & Mạch kiến thức trọng tâm",
    cloTag: material.mappings.map((m) => m.cloCode).slice(0, 3).join(" · ") || "CLO",
    pageIndex: 2,
    totalPages: totalDeckSlides,
    footerTitle: `${material.courseCode} · ${material.lessonTitle}`,
  });

  // Left: Objectives pillar cards
  const objs = (material.lessonObjectives || []).slice(0, 4);
  objs.forEach((obj, oi) => {
    const oy = 1.55 + oi * 1.28;
    agenda.addShape(pptx.ShapeType.roundRect, {
      x: 0.65,
      y: oy,
      w: 6.4,
      h: 1.1,
      fill: { color: pal.surface },
      line: { color: pal.border, width: 0.8 },
      rectRadius: 0.12,
    });
    agenda.addShape(pptx.ShapeType.ellipse, {
      x: 0.85,
      y: oy + 0.27,
      w: 0.56,
      h: 0.56,
      fill: { color: pal.primary },
    });
    agenda.addText(`0${oi + 1}`, {
      x: 0.85,
      y: oy + 0.27,
      w: 0.56,
      h: 0.56,
      fontFace: FONT_HEAD,
      fontSize: 13,
      bold: true,
      color: "FFFFFF",
      align: "center",
      valign: "middle",
    });
    agenda.addText(truncate(obj, 130), {
      x: 1.58,
      y: oy + 0.12,
      w: 5.3,
      h: 0.86,
      fontFace: FONT_BODY,
      fontSize: 13.5,
      color: pal.ink,
      valign: "middle",
    });
  });

  // Right: Pacing timeline card
  agenda.addShape(pptx.ShapeType.roundRect, {
    x: 7.35,
    y: 1.55,
    w: 5.33,
    h: 5.05,
    fill: { color: pal.heroBg },
    rectRadius: 0.16,
  });
  agenda.addText("TIẾN TRÌNH PHÂN NHỊP (15–20 PHÚT)", {
    x: 7.65,
    y: 1.8,
    w: 4.75,
    h: 0.36,
    fontFace: FONT_HEAD,
    fontSize: 11.5,
    bold: true,
    color: pal.heroAccent,
  });
  const beats = (material.pacing || []).slice(0, 6);
  const beatStep = beats.length > 5 ? 0.7 : 0.84;
  beats.forEach((beat, bi) => {
    const by = 2.26 + bi * beatStep;
    agenda.addShape(pptx.ShapeType.roundRect, {
      x: 7.65,
      y: by,
      w: 1.12,
      h: 0.4,
      fill: { color: pal.accent },
      rectRadius: 0.08,
    });
    agenda.addText(truncate(beat.durationMinutes || "15'", 10), {
      x: 7.65,
      y: by,
      w: 1.12,
      h: 0.4,
      fontFace: FONT_HEAD,
      fontSize: 10.5,
      bold: true,
      color: "FFFFFF",
      align: "center",
      valign: "middle",
    });
    agenda.addText(truncate(`${beat.phase}: ${beat.topic}`, 62), {
      x: 8.92,
      y: by - 0.04,
      w: 3.55,
      h: 0.56,
      fontFace: FONT_BODY,
      fontSize: beats.length > 5 ? 11.5 : 12,
      color: "F1F5F9",
      valign: "middle",
    });
  });

  // =========================================================================
  // CONTENT SLIDES (11 DIVERSE GRAPHIC LAYOUTS: TABLES, CHARTS, SVG & IMAGES)
  // =========================================================================
  for (let idx = 0; idx < slides.length; idx++) {
    const s = slides[idx];
    const slide = pptx.addSlide();
    const layout = resolveLayout(s, idx);
    const pageIndex = idx + 3;
    const footerTitle = `${material.courseCode} · ${material.lessonTitle}`;

    if (layout === "section_hero") {
      slide.background = { color: pal.heroBg };
      slide.addShape(pptx.ShapeType.ellipse, {
        x: 9.8,
        y: -0.9,
        w: 4.5,
        h: 4.5,
        fill: { color: pal.heroAccentSoft, transparency: 55 },
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 0.2,
        h: 7.5,
        fill: { color: pal.accent },
      });
      slide.addText(
        `PHẦN ${String(s.slideNumber).padStart(2, "0")}${s.cloTag ? `  ·  ${s.cloTag}` : ""}`,
        {
          x: 0.85,
          y: 1.15,
          w: 6,
          h: 0.4,
          fontFace: FONT_HEAD,
          fontSize: 12,
          bold: true,
          color: pal.heroAccent,
        }
      );
      slide.addText(s.title, {
        x: 0.85,
        y: 1.7,
        w: 9.6,
        h: 1.5,
        fontFace: FONT_HEAD,
        fontSize: 34,
        bold: true,
        color: "FFFFFF",
      });
      if (s.subtitle || s.keyMessage) {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.85,
          y: 3.55,
          w: 9.8,
          h: 1.35,
          fill: { color: "FFFFFF", transparency: 90 },
          line: { color: pal.heroAccent, width: 1, transparency: 55 },
          rectRadius: 0.14,
        });
        slide.addText(truncate(s.subtitle || s.keyMessage || "", 200), {
          x: 1.15,
          y: 3.72,
          w: 9.2,
          h: 1.0,
          fontFace: FONT_BODY,
          fontSize: 17,
          color: "E2E8F0",
          valign: "middle",
        });
      }
      if (s.bullets.length > 0) {
        s.bullets.slice(0, 3).forEach((b, bi) => {
          const bx = 0.85 + bi * 3.9;
          slide.addShape(pptx.ShapeType.roundRect, {
            x: bx,
            y: 5.25,
            w: 3.65,
            h: 1.25,
            fill: { color: pal.heroAccentSoft, transparency: 40 },
            rectRadius: 0.12,
          });
          slide.addText(truncate(b, 85), {
            x: bx + 0.18,
            y: 5.38,
            w: 3.3,
            h: 1.0,
            fontFace: FONT_BODY,
            fontSize: 13,
            color: "FFFFFF",
            valign: "middle",
          });
        });
      }
    } else if (layout === "process_flow") {
      slide.background = { color: pal.slideBg };
      drawStandardChrome(slide, pptx, pal, {
        eyebrow: "SƠ ĐỒ QUY TRÌNH & KIẾN TRÚC",
        title: s.title,
        cloTag: s.cloTag,
        pageIndex,
        totalPages: totalDeckSlides,
        footerTitle,
      });

      const nodes =
        s.diagramNodes && s.diagramNodes.length >= 2
          ? s.diagramNodes.slice(0, 4)
          : s.bullets.slice(0, 4).map((b, bi) => ({
              step: `0${bi + 1}`,
              title: truncate(b.split(":")[0] || `Bước ${bi + 1}`, 26),
              detail: truncate(b.includes(":") ? b.split(":").slice(1).join(":") : b, 90),
            }));

      const count = Math.max(2, nodes.length);
      const gap = 0.42;
      const totalW = 12.03;
      const cardW = (totalW - gap * (count - 1)) / count;

      nodes.forEach((node, ni) => {
        const cx = 0.65 + ni * (cardW + gap);
        const topColor = ni % 2 === 0 ? pal.primary : pal.secondary;

        // Card container
        slide.addShape(pptx.ShapeType.roundRect, {
          x: cx,
          y: 1.9,
          w: cardW,
          h: 3.55,
          fill: { color: pal.surface },
          line: { color: pal.border, width: 1 },
          rectRadius: 0.14,
        });
        // Top accent strip
        slide.addShape(pptx.ShapeType.rect, {
          x: cx,
          y: 1.9,
          w: cardW,
          h: 0.14,
          fill: { color: topColor },
        });
        // Number circle badge
        slide.addShape(pptx.ShapeType.ellipse, {
          x: cx + cardW / 2 - 0.36,
          y: 1.54,
          w: 0.72,
          h: 0.72,
          fill: { color: topColor },
          line: { color: "FFFFFF", width: 2 },
        });
        slide.addText(node.step || `0${ni + 1}`, {
          x: cx + cardW / 2 - 0.36,
          y: 1.54,
          w: 0.72,
          h: 0.72,
          fontFace: FONT_HEAD,
          fontSize: 15,
          bold: true,
          color: "FFFFFF",
          align: "center",
          valign: "middle",
        });
        slide.addText(truncate(node.title, 44), {
          x: cx + 0.16,
          y: 2.42,
          w: cardW - 0.32,
          h: 0.82,
          fontFace: FONT_HEAD,
          fontSize: 15,
          bold: true,
          color: pal.primary,
          align: "center",
          valign: "middle",
        });
        slide.addText(truncate(node.detail, 130), {
          x: cx + 0.16,
          y: 3.3,
          w: cardW - 0.32,
          h: 1.95,
          fontFace: FONT_BODY,
          fontSize: 13,
          color: pal.muted,
          align: "center",
          valign: "top",
        });

        // Arrow connector to next step
        if (ni < count - 1) {
          slide.addShape(pptx.ShapeType.rightArrow, {
            x: cx + cardW + 0.06,
            y: 3.42,
            w: gap - 0.12,
            h: 0.36,
            fill: { color: pal.accent },
          });
        }
      });

      drawBottomKeyMessage(slide, pptx, pal, s.keyMessage || s.subtitle || s.bullets[0]);
    } else if (layout === "comparison_grid") {
      slide.background = { color: pal.slideBg };
      drawStandardChrome(slide, pptx, pal, {
        eyebrow: "SO SÁNH & ĐỐI CHIẾU CHUYÊN SÂU",
        title: s.title,
        cloTag: s.cloTag,
        pageIndex,
        totalPages: totalDeckSlides,
        footerTitle,
      });

      const comp = s.comparison || {
        leftTitle: "Đặc điểm / Hướng tiếp cận A",
        leftPoints: s.bullets.slice(0, Math.ceil(s.bullets.length / 2)),
        rightTitle: "Đặc điểm / Hướng tiếp cận B",
        rightPoints: s.bullets.slice(Math.ceil(s.bullets.length / 2)),
      };

      const cols = [
        { x: 0.65, title: comp.leftTitle, pts: comp.leftPoints, color: pal.primary },
        { x: 6.95, title: comp.rightTitle, pts: comp.rightPoints, color: pal.secondary },
      ];
      cols.forEach((col) => {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: col.x,
          y: 1.65,
          w: 5.73,
          h: 4.15,
          fill: { color: pal.surface },
          line: { color: pal.border, width: 1 },
          rectRadius: 0.14,
        });
        slide.addShape(pptx.ShapeType.roundRect, {
          x: col.x,
          y: 1.65,
          w: 5.73,
          h: 0.72,
          fill: { color: col.color },
          rectRadius: 0.12,
        });
        slide.addText(truncate(col.title, 42), {
          x: col.x + 0.25,
          y: 1.72,
          w: 5.23,
          h: 0.58,
          fontFace: FONT_HEAD,
          fontSize: 16,
          bold: true,
          color: "FFFFFF",
          valign: "middle",
        });
        const items = col.pts.slice(0, 4).map((pt) => ({
          text: truncate(pt, 95),
          options: { bullet: true, breakLine: true, paraSpaceAfter: 10 },
        }));
        slide.addText(items, {
          x: col.x + 0.28,
          y: 2.55,
          w: 5.2,
          h: 3.1,
          fontFace: FONT_BODY,
          fontSize: 14.5,
          color: pal.ink,
          valign: "top",
        });
      });

      // Center VS badge
      slide.addShape(pptx.ShapeType.ellipse, {
        x: 6.32,
        y: 3.4,
        w: 0.69,
        h: 0.69,
        fill: { color: pal.accent },
        line: { color: "FFFFFF", width: 2.5 },
      });
      slide.addText("VS", {
        x: 6.32,
        y: 3.4,
        w: 0.69,
        h: 0.69,
        fontFace: FONT_HEAD,
        fontSize: 13,
        bold: true,
        color: "FFFFFF",
        align: "center",
        valign: "middle",
      });

      drawBottomKeyMessage(slide, pptx, pal, s.keyMessage || s.subtitle);
    } else if (layout === "kpi_highlights") {
      slide.background = { color: pal.slideBg };
      drawStandardChrome(slide, pptx, pal, {
        eyebrow: "TRỤ CỘT KIẾN THỨC & CHỈ SỐ TRỌNG TÂM",
        title: s.title,
        cloTag: s.cloTag,
        pageIndex,
        totalPages: totalDeckSlides,
        footerTitle,
      });

      const stats =
        s.highlightStats && s.highlightStats.length >= 2
          ? s.highlightStats.slice(0, 4)
          : s.bullets.slice(0, 3).map((b, bi) => ({
              value: `0${bi + 1}`,
              label: truncate(b.split(":")[0] || "Trọng tâm", 28),
              caption: truncate(b.includes(":") ? b.split(":").slice(1).join(":") : b, 95),
            }));

      const n = Math.max(2, stats.length);
      const gap = 0.32;
      const cardW = (12.03 - gap * (n - 1)) / n;
      const accents = [pal.primary, pal.secondary, pal.accent, "059669"];

      stats.forEach((st, si) => {
        const sx = 0.65 + si * (cardW + gap);
        const col = accents[si % accents.length];
        slide.addShape(pptx.ShapeType.roundRect, {
          x: sx,
          y: 1.75,
          w: cardW,
          h: 3.85,
          fill: { color: pal.surface },
          line: { color: pal.border, width: 1 },
          rectRadius: 0.16,
        });
        slide.addShape(pptx.ShapeType.rect, {
          x: sx,
          y: 1.75,
          w: cardW,
          h: 0.12,
          fill: { color: col },
        });
        slide.addText(truncate(st.value, 14), {
          x: sx + 0.18,
          y: 2.15,
          w: cardW - 0.36,
          h: 1.0,
          fontFace: FONT_HEAD,
          fontSize: st.value.length > 7 ? 24 : 34,
          bold: true,
          color: col,
          align: "center",
          valign: "middle",
        });
        slide.addText(truncate(st.label, 48), {
          x: sx + 0.18,
          y: 3.25,
          w: cardW - 0.36,
          h: 0.72,
          fontFace: FONT_HEAD,
          fontSize: 14.5,
          bold: true,
          color: pal.ink,
          align: "center",
          valign: "middle",
        });
        if (st.caption) {
          slide.addText(truncate(st.caption, 120), {
            x: sx + 0.18,
            y: 4.02,
            w: cardW - 0.36,
            h: 1.38,
            fontFace: FONT_BODY,
            fontSize: 12.5,
            color: pal.muted,
            align: "center",
            valign: "top",
          });
        }
      });

      drawBottomKeyMessage(slide, pptx, pal, s.keyMessage || s.subtitle);
    } else if (layout === "worked_example") {
      slide.background = { color: pal.slideBg };
      drawStandardChrome(slide, pptx, pal, {
        eyebrow: "VÍ DỤ THỰC TIỄN & MÔ PHỎNG",
        title: s.title,
        cloTag: s.cloTag,
        pageIndex,
        totalPages: totalDeckSlides,
        footerTitle,
      });

      // Left problem / context card
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65,
        y: 1.65,
        w: 5.15,
        h: 4.8,
        fill: { color: pal.surface },
        line: { color: pal.border, width: 1 },
        rectRadius: 0.14,
      });
      slide.addText("BỐI CẢNH & PHÂN TÍCH TỪNG BƯỚC", {
        x: 0.9,
        y: 1.88,
        w: 4.65,
        h: 0.35,
        fontFace: FONT_HEAD,
        fontSize: 11.5,
        bold: true,
        color: pal.primary,
      });
      const stepItems = (s.bullets.length > 0 ? s.bullets : [s.subtitle || s.keyMessage || ""])
        .slice(0, 4)
        .map((b) => ({
          text: truncate(b, 110),
          options: { bullet: true, breakLine: true, paraSpaceAfter: 12 },
        }));
      slide.addText(stepItems, {
        x: 0.9,
        y: 2.35,
        w: 4.65,
        h: 3.85,
        fontFace: FONT_BODY,
        fontSize: 14,
        color: pal.ink,
        valign: "top",
      });

      // Right dark code / formula panel
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 6.1,
        y: 1.65,
        w: 6.58,
        h: 4.8,
        fill: { color: pal.codeBg },
        line: { color: pal.secondary, width: 1 },
        rectRadius: 0.16,
      });
      // Window dots
      ["EF4444", "F59E0B", "10B981"].forEach((dotCol, di) => {
        slide.addShape(pptx.ShapeType.ellipse, {
          x: 6.38 + di * 0.24,
          y: 1.88,
          w: 0.14,
          h: 0.14,
          fill: { color: dotCol },
        });
      });
      slide.addText("CÔNG THỨC / MÃ NGUỒN / KẾT QUẢ", {
        x: 7.25,
        y: 1.82,
        w: 5.1,
        h: 0.28,
        fontFace: FONT_HEAD,
        fontSize: 10,
        bold: true,
        color: pal.heroAccent,
        align: "right",
      });
      slide.addText(
        truncate(
          s.codeOrFormula ||
            s.keyMessage ||
            s.bullets.join("\n"),
          550
        ),
        {
          x: 6.38,
          y: 2.28,
          w: 6.02,
          h: 3.92,
          fontFace: FONT_MONO,
          fontSize: 12.5,
          color: pal.codeText,
          valign: "top",
        }
      );
    } else if (layout === "quiz_interactive") {
      slide.background = { color: pal.slideBg };
      drawStandardChrome(slide, pptx, pal, {
        eyebrow: "KIỂM TRA NHANH TẠI LỚP (CHECKPOINT QUIZ)",
        title: s.title,
        cloTag: s.cloTag,
        pageIndex,
        totalPages: totalDeckSlides,
        footerTitle,
      });

      // Question banner
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65,
        y: 1.6,
        w: 12.03,
        h: 1.35,
        fill: { color: pal.heroBg },
        rectRadius: 0.14,
      });
      slide.addText(truncate(s.subtitle || s.keyMessage || s.bullets[0] || s.title, 190), {
        x: 0.95,
        y: 1.75,
        w: 11.43,
        h: 1.05,
        fontFace: FONT_HEAD,
        fontSize: 17.5,
        bold: true,
        color: "FFFFFF",
        valign: "middle",
      });

      // 2x2 Option tiles
      const opts =
        s.quizOptions && s.quizOptions.length >= 2
          ? s.quizOptions.slice(0, 4)
          : s.bullets.slice(0, 4);
      const badgeColors = [pal.primary, pal.secondary, pal.accent, "059669"];
      opts.forEach((opt, oi) => {
        const colIdx = oi % 2;
        const rowIdx = Math.floor(oi / 2);
        const ox = 0.65 + colIdx * 6.18;
        const oy = 3.25 + rowIdx * 1.55;
        slide.addShape(pptx.ShapeType.roundRect, {
          x: ox,
          y: oy,
          w: 5.85,
          h: 1.32,
          fill: { color: pal.surface },
          line: { color: pal.border, width: 1.2 },
          rectRadius: 0.14,
        });
        slide.addShape(pptx.ShapeType.roundRect, {
          x: ox + 0.18,
          y: oy + 0.28,
          w: 0.76,
          h: 0.76,
          fill: { color: badgeColors[oi % 4] },
          rectRadius: 0.12,
        });
        slide.addText(String.fromCharCode(65 + oi), {
          x: ox + 0.18,
          y: oy + 0.28,
          w: 0.76,
          h: 0.76,
          fontFace: FONT_HEAD,
          fontSize: 20,
          bold: true,
          color: "FFFFFF",
          align: "center",
          valign: "middle",
        });
        slide.addText(truncate(opt, 105), {
          x: ox + 1.12,
          y: oy + 0.16,
          w: 4.55,
          h: 1.0,
          fontFace: FONT_BODY,
          fontSize: 14,
          color: pal.ink,
          valign: "middle",
        });
      });
    } else if (layout === "summary_takeaways") {
      slide.background = { color: pal.slideBg };
      drawStandardChrome(slide, pptx, pal, {
        eyebrow: "TỔNG KẾT & NHIỆM VỤ VẬN DỤNG (CALL TO ACTION)",
        title: s.title,
        cloTag: s.cloTag,
        pageIndex,
        totalPages: totalDeckSlides,
        footerTitle,
      });

      const pts = s.bullets.slice(0, 3);
      const cardW = 3.8;
      pts.forEach((pt, pi) => {
        const px = 0.65 + pi * 4.12;
        slide.addShape(pptx.ShapeType.roundRect, {
          x: px,
          y: 1.75,
          w: cardW,
          h: 3.35,
          fill: { color: pal.surface },
          line: { color: pal.border, width: 1 },
          rectRadius: 0.14,
        });
        slide.addText(`0${pi + 1}`, {
          x: px + 0.25,
          y: 1.95,
          w: 1.2,
          h: 0.65,
          fontFace: FONT_HEAD,
          fontSize: 28,
          bold: true,
          color: pal.secondary,
        });
        slide.addText(truncate(pt, 130), {
          x: px + 0.25,
          y: 2.72,
          w: cardW - 0.5,
          h: 2.15,
          fontFace: FONT_BODY,
          fontSize: 14.5,
          color: pal.ink,
          valign: "top",
        });
      });

      // Call to Action banner
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65,
        y: 5.4,
        w: 12.03,
        h: 1.15,
        fill: { color: pal.heroBg },
        rectRadius: 0.14,
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.65,
        y: 5.4,
        w: 0.16,
        h: 1.15,
        fill: { color: pal.accent },
      });
      slide.addText("VẬN DỤNG NGAY (CALL TO ACTION)", {
        x: 1.0,
        y: 5.52,
        w: 11.4,
        h: 0.3,
        fontFace: FONT_HEAD,
        fontSize: 10.5,
        bold: true,
        color: pal.heroAccent,
      });
      slide.addText(
        truncate(s.keyMessage || s.subtitle || "Hoàn thành bài trắc nghiệm nhanh & chuẩn bị nội dung buổi kế tiếp.", 160),
        {
          x: 1.0,
          y: 5.84,
          w: 11.4,
          h: 0.58,
          fontFace: FONT_BODY,
          fontSize: 14.5,
          bold: true,
          color: "FFFFFF",
          valign: "middle",
        }
      );
    } else if (layout === "table_matrix" && s.tableData && s.tableData.headers.length >= 2) {
      slide.background = { color: pal.slideBg };
      drawStandardChrome(slide, pptx, pal, {
        eyebrow: "BẢNG BIỂU & ĐỐI CHIẾU DỮ LIỆU",
        title: s.title,
        cloTag: s.cloTag,
        pageIndex,
        totalPages: totalDeckSlides,
        footerTitle,
      });

      const headers = s.tableData.headers.slice(0, 5);
      const rows = s.tableData.rows.slice(0, 6);
      const colCount = headers.length;
      const totalTableW = 12.03;
      const colW: number[] =
        colCount === 2
          ? [3.8, totalTableW - 3.8]
          : colCount === 3
            ? [2.6, 3.2, totalTableW - 5.8]
            : colCount === 4
              ? [1.8, 1.8, 2.0, totalTableW - 5.6]
              : Array.from({ length: colCount }, () => Number((totalTableW / colCount).toFixed(2)));

      const fontSize = rows.length >= 5 || colCount >= 5 ? 10.5 : 11.5;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const tableRows: any[] = [
        headers.map((h) => ({
          text: truncate(h, 42),
          options: {
            bold: true,
            color: "FFFFFF",
            fill: { color: pal.primary },
            fontFace: FONT_HEAD,
            fontSize,
            align: "left",
            valign: "middle",
            margin: [0.08, 0.1, 0.08, 0.1],
          },
        })),
        ...rows.map((r, rIdx) =>
          headers.map((_, cIdx) => ({
            text: truncate(r[cIdx] || "—", cIdx === colCount - 1 ? 120 : 52),
            options: {
              bold: cIdx === 0,
              color: cIdx === 0 ? pal.primary : pal.ink,
              fill: { color: rIdx % 2 === 0 ? pal.surface : pal.surfaceAlt },
              fontFace: cIdx === 0 ? FONT_HEAD : FONT_BODY,
              fontSize,
              align: "left",
              valign: "middle",
              margin: [0.07, 0.1, 0.07, 0.1],
            },
          }))
        ),
      ];

      slide.addTable(tableRows, {
        x: 0.65,
        y: 1.65,
        w: totalTableW,
        colW,
        border: { type: "solid", color: pal.border, pt: 0.75 },
        rowH: Math.min(0.68, 3.7 / (rows.length + 1)),
      });

      if (s.tableData.caption) {
        slide.addText(truncate(s.tableData.caption, 110), {
          x: 0.65,
          y: 5.52,
          w: 12.03,
          h: 0.34,
          fontFace: FONT_BODY,
          fontSize: 10.5,
          italic: true,
          color: pal.muted,
        });
      }

      drawBottomKeyMessage(slide, pptx, pal, s.keyMessage || s.subtitle);
    } else if (
      layout === "chart_visual" &&
      s.chartData &&
      s.chartData.labels.length >= 2 &&
      s.chartData.values.length >= 2
    ) {
      slide.background = { color: pal.slideBg };
      drawStandardChrome(slide, pptx, pal, {
        eyebrow: "BIỂU ĐỒ TRỰC QUAN & PHÂN TÍCH SỐ LIỆU",
        title: s.title,
        cloTag: s.cloTag,
        pageIndex,
        totalPages: totalDeckSlides,
        footerTitle,
      });

      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65,
        y: 1.62,
        w: 7.45,
        h: 4.18,
        fill: { color: pal.surface },
        line: { color: pal.border, width: 1 },
        rectRadius: 0.14,
      });

      const chartType =
        s.chartData.chartType === "line"
          ? pptx.ChartType.line
          : s.chartData.chartType === "pie"
            ? pptx.ChartType.pie
            : pptx.ChartType.bar;

      const chartDataSeries = [
        {
          name: s.chartData.seriesName || s.chartData.unit || "Giá trị",
          labels: s.chartData.labels.map((l) => truncate(l, 22)),
          values: s.chartData.values,
        },
      ];

      const hasDecimals = s.chartData.values.some((v) => Math.abs(v % 1) > 0.001);
      slide.addChart(chartType, chartDataSeries, {
        x: 0.82,
        y: 1.76,
        w: 7.1,
        h: 3.9,
        chartColors: [pal.primary, pal.secondary, pal.accent, "0D9488", "6366F1", "EC4899"],
        showTitle: Boolean(s.chartData.title),
        title: s.chartData.title || "",
        titleColor: pal.primary,
        titleFontFace: FONT_HEAD,
        titleFontSize: 12,
        showLegend: s.chartData.chartType === "pie",
        legendPos: "b",
        showValue: true,
        dataLabelFormatCode: hasDecimals ? "0.0" : "#,##0",
        dataLabelColor: pal.ink,
        dataLabelFontSize: 10,
        barDir: "col",
        catAxisLabelColor: pal.muted,
        catAxisLabelFontSize: 10,
        valAxisLabelColor: pal.muted,
        valAxisLabelFontSize: 10,
      });

      const insights = (s.bullets.length > 0 ? s.bullets : [s.keyMessage || s.title]).slice(0, 4);
      const cardGap = 0.14;
      const cardH = Math.min(1.0, (4.18 - cardGap * Math.max(0, insights.length - 1)) / Math.max(1, insights.length));
      insights.forEach((b, bi) => {
        const by = 1.62 + bi * (cardH + cardGap);
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 8.32,
          y: by,
          w: 4.36,
          h: cardH,
          fill: { color: pal.surface },
          line: { color: pal.border, width: 0.9 },
          rectRadius: 0.12,
        });
        slide.addShape(pptx.ShapeType.rect, {
          x: 8.32,
          y: by,
          w: 0.1,
          h: cardH,
          fill: { color: bi % 2 === 0 ? pal.primary : pal.secondary },
        });
        slide.addText(truncate(b, 105), {
          x: 8.56,
          y: by + 0.08,
          w: 3.98,
          h: cardH - 0.16,
          fontFace: FONT_BODY,
          fontSize: adaptiveFontSize(b, 12.5, 65, 10.5),
          color: pal.ink,
          valign: "middle",
        });
      });

      drawBottomKeyMessage(slide, pptx, pal, s.keyMessage || s.subtitle);
    } else if (layout === "diagram_showcase" && (s.imageDataUrl || s.svgDiagram)) {
      slide.background = { color: pal.slideBg };
      drawStandardChrome(slide, pptx, pal, {
        eyebrow: s.imageDataUrl ? "HÌNH ẢNH MINH HỌA THỰC TẾ" : "SƠ ĐỒ KỸ THUẬT VECTOR",
        title: s.title,
        cloTag: s.cloTag,
        pageIndex,
        totalPages: totalDeckSlides,
        footerTitle,
      });

      const placement = s.imagePlacement || "left";
      let embeddedDataUrl: string | null = s.imageDataUrl || null;
      if (!embeddedDataUrl && s.svgDiagram) {
        embeddedDataUrl = await renderSvgToPngDataUrl(s.svgDiagram, 1280, 720);
      }

      if (placement === "full") {
        // Ảnh / Sơ đồ lớn toàn khung trung tâm
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.65,
          y: 1.58,
          w: 12.03,
          h: 4.24,
          fill: { color: pal.surface },
          line: { color: pal.border, width: 1 },
          rectRadius: 0.14,
        });
        if (embeddedDataUrl) {
          slide.addImage({
            data: embeddedDataUrl,
            x: 0.85,
            y: 1.7,
            w: 11.63,
            h: s.imageCaption ? 3.58 : 4.0,
            sizing: { type: "contain", w: 11.63, h: s.imageCaption ? 3.58 : 4.0 },
          });
        }
        if (s.imageCaption) {
          slide.addText(truncate(s.imageCaption, 110), {
            x: 0.85,
            y: 5.36,
            w: 11.63,
            h: 0.36,
            fontFace: FONT_BODY,
            fontSize: 10.5,
            italic: true,
            color: pal.muted,
            align: "center",
            valign: "middle",
          });
        }
      } else {
        const imgBoxX = placement === "right" ? 5.23 : 0.65;
        const ptsBoxX = placement === "right" ? 0.65 : 8.32;

        slide.addShape(pptx.ShapeType.roundRect, {
          x: imgBoxX,
          y: 1.62,
          w: 7.45,
          h: 4.18,
          fill: { color: pal.surface },
          line: { color: pal.border, width: 1 },
          rectRadius: 0.14,
        });

        if (embeddedDataUrl) {
          slide.addImage({
            data: embeddedDataUrl,
            x: imgBoxX + 0.15,
            y: 1.74,
            w: 7.15,
            h: s.imageCaption ? 3.55 : 3.92,
            sizing: { type: "contain", w: 7.15, h: s.imageCaption ? 3.55 : 3.92 },
          });
        } else {
          slide.addText(
            "Sơ đồ vector SVG (tự xuất ảnh sắc nét khi tải trực tiếp trên trình duyệt).",
            {
              x: imgBoxX + 0.35,
              y: 3.2,
              w: 6.75,
              h: 0.8,
              fontFace: FONT_BODY,
              fontSize: 13,
              color: pal.muted,
              align: "center",
              valign: "middle",
            }
          );
        }

        if (s.imageCaption) {
          slide.addText(truncate(s.imageCaption, 95), {
            x: imgBoxX + 0.17,
            y: 5.36,
            w: 7.1,
            h: 0.34,
            fontFace: FONT_BODY,
            fontSize: 10,
            italic: true,
            color: pal.muted,
            align: "center",
            valign: "middle",
          });
        }

        const pts = (s.bullets.length > 0 ? s.bullets : [s.keyMessage || s.title]).slice(0, 4);
        const ptGap = 0.14;
        const ptH = Math.min(1.0, (4.18 - ptGap * Math.max(0, pts.length - 1)) / Math.max(1, pts.length));
        pts.forEach((b, bi) => {
          const by = 1.62 + bi * (ptH + ptGap);
          slide.addShape(pptx.ShapeType.roundRect, {
            x: ptsBoxX,
            y: by,
            w: 4.36,
            h: ptH,
            fill: { color: pal.surface },
            line: { color: pal.border, width: 0.9 },
            rectRadius: 0.12,
          });
          slide.addShape(pptx.ShapeType.ellipse, {
            x: ptsBoxX + 0.16,
            y: by + (ptH - 0.36) / 2,
            w: 0.36,
            h: 0.36,
            fill: { color: pal.surfaceAlt },
            line: { color: pal.secondary, width: 0.9 },
          });
          slide.addText(`${bi + 1}`, {
            x: ptsBoxX + 0.16,
            y: by + (ptH - 0.36) / 2,
            w: 0.36,
            h: 0.36,
            fontFace: FONT_HEAD,
            fontSize: 11,
            bold: true,
            color: pal.primary,
            align: "center",
            valign: "middle",
          });
          slide.addText(truncate(b, 105), {
            x: ptsBoxX + 0.64,
            y: by + 0.08,
            w: 3.58,
            h: ptH - 0.16,
            fontFace: FONT_BODY,
            fontSize: adaptiveFontSize(b, 12.5, 62, 10.5),
            color: pal.ink,
            valign: "middle",
          });
        });
      }

      drawBottomKeyMessage(slide, pptx, pal, s.keyMessage || s.subtitle);
    } else {
      // DEFAULT: "split_cards" (Left numbered takeaway cards + Right Key Message Hero Card)
      slide.background = { color: pal.slideBg };
      drawStandardChrome(slide, pptx, pal, {
        eyebrow: "KIẾN THỨC CỐT LÕI",
        title: s.title,
        cloTag: s.cloTag,
        pageIndex,
        totalPages: totalDeckSlides,
        footerTitle,
      });

      const list = s.bullets.slice(0, 4);
      const rowH = list.length <= 3 ? 1.42 : 1.12;
      const gapY = list.length <= 3 ? 0.24 : 0.16;
      list.forEach((b, bi) => {
        const by = 1.65 + bi * (rowH + gapY);
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.65,
          y: by,
          w: 7.45,
          h: rowH,
          fill: { color: pal.surface },
          line: { color: pal.border, width: 0.9 },
          rectRadius: 0.12,
        });
        slide.addShape(pptx.ShapeType.rect, {
          x: 0.65,
          y: by,
          w: 0.12,
          h: rowH,
          fill: { color: bi % 2 === 0 ? pal.primary : pal.secondary },
        });
        slide.addText(`0${bi + 1}`, {
          x: 0.92,
          y: by + rowH / 2 - 0.24,
          w: 0.55,
          h: 0.48,
          fontFace: FONT_HEAD,
          fontSize: 15,
          bold: true,
          color: pal.secondary,
          align: "center",
          valign: "middle",
        });
        slide.addText(truncate(b, 130), {
          x: 1.56,
          y: by + 0.12,
          w: 6.35,
          h: rowH - 0.24,
          fontFace: FONT_BODY,
          fontSize: adaptiveFontSize(b, 14.5, 72, 11.5),
          color: pal.ink,
          valign: "middle",
        });
      });

      // Right Key-Message Spotlight Card (clean internal geometry, never overflows card border)
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 8.4,
        y: 1.65,
        w: 4.28,
        h: 4.88,
        fill: { color: pal.heroBg },
        rectRadius: 0.16,
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: 8.72,
        y: 5.62,
        w: 1.25,
        h: 0.06,
        fill: { color: pal.heroAccent },
      });
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 8.72,
        y: 2.0,
        w: 2.35,
        h: 0.38,
        fill: { color: pal.accent },
        rectRadius: 0.18,
      });
      slide.addText("THÔNG ĐIỆP CỐT LÕI", {
        x: 8.72,
        y: 2.0,
        w: 2.35,
        h: 0.38,
        fontFace: FONT_HEAD,
        fontSize: 10,
        bold: true,
        color: "FFFFFF",
        align: "center",
        valign: "middle",
      });
      slide.addText(
        truncate(s.keyMessage || s.subtitle || s.bullets[0] || s.title, 180),
        {
          x: 8.72,
          y: 2.65,
          w: 3.65,
          h: 2.8,
          fontFace: FONT_HEAD,
          fontSize: 18,
          bold: true,
          color: "FFFFFF",
          valign: "top",
        }
      );
      if (s.cloTag) {
        slide.addText(`Chuẩn đầu ra: ${s.cloTag}`, {
          x: 8.72,
          y: 5.88,
          w: 3.65,
          h: 0.36,
          fontFace: FONT_BODY,
          fontSize: 11.5,
          color: pal.heroAccent,
        });
      }
    }

    // Speaker Notes (includes both lecturer script & visual cue cleanly off-canvas)
    const notesParts: string[] = [];
    if (s.speakerNotes?.trim()) notesParts.push(s.speakerNotes.trim());
    if (s.visualSuggestion?.trim()) {
      notesParts.push(`[Gợi ý hình ảnh/sơ đồ cho giảng viên]: ${s.visualSuggestion.trim()}`);
    }
    if (notesParts.length > 0) {
      slide.addNotes(notesParts.join("\n\n"));
    }
  }

  return pptx;
}

export async function buildGraphicSlidesPptxBlob(
  material: DigitalMaterial,
  rawSlides: SlideItem[],
  themeKey: SlideThemeKey = material.slideTheme || "vutech_navy"
): Promise<Blob> {
  const pptx = await createGraphicSlidesPptxInstance(material, rawSlides, themeKey);
  const out = await pptx.write({ outputType: "blob" });
  return out as Blob;
}

export async function exportGraphicSlidesToPptx(
  material: DigitalMaterial,
  rawSlides: SlideItem[],
  customFileName?: string,
  themeKey: SlideThemeKey = material.slideTheme || "vutech_navy"
): Promise<void> {
  const pptx = await createGraphicSlidesPptxInstance(material, rawSlides, themeKey);
  await pptx.writeFile({
    fileName:
      customFileName ||
      `${sanitizeLessonDocxName(material.lessonTitle)} - Slide v${material.version}.pptx`,
  });
}

function drawStandardChrome(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  slide: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pptx: any,
  pal: SlidePalette,
  opts: {
    eyebrow: string;
    title: string;
    cloTag?: string;
    pageIndex: number;
    totalPages: number;
    footerTitle: string;
  }
) {
  // Subtle top bar accent
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.33,
    h: 0.08,
    fill: { color: pal.primary },
  });
  // Eyebrow
  slide.addText(opts.eyebrow, {
    x: 0.65,
    y: 0.28,
    w: 9.2,
    h: 0.28,
    fontFace: FONT_HEAD,
    fontSize: 10,
    bold: true,
    color: pal.secondary,
  });
  // Main slide title (adaptive font size prevents wrapping collisions)
  slide.addText(truncate(opts.title, 76), {
    x: 0.65,
    y: 0.56,
    w: 10.1,
    h: 0.7,
    fontFace: FONT_HEAD,
    fontSize: adaptiveFontSize(opts.title, 24, 42, 17),
    bold: true,
    color: pal.primary,
    valign: "middle",
  });
  // Right CLO badge
  if (opts.cloTag) {
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 10.95,
      y: 0.45,
      w: 1.73,
      h: 0.42,
      fill: { color: pal.surfaceAlt },
      line: { color: pal.secondary, width: 0.9 },
      rectRadius: 0.2,
    });
    slide.addText(truncate(opts.cloTag, 18), {
      x: 10.95,
      y: 0.45,
      w: 1.73,
      h: 0.42,
      fontFace: FONT_HEAD,
      fontSize: 10.5,
      bold: true,
      color: pal.primary,
      align: "center",
      valign: "middle",
    });
  }
  // Thin divider under header
  slide.addShape(pptx.ShapeType.rect, {
    x: 0.65,
    y: 1.32,
    w: 12.03,
    h: 0.02,
    fill: { color: pal.border },
  });
  // Progress track & footer
  const progressW = Math.max(0.4, (opts.pageIndex / Math.max(1, opts.totalPages)) * 12.03);
  slide.addShape(pptx.ShapeType.rect, {
    x: 0.65,
    y: 6.86,
    w: 12.03,
    h: 0.04,
    fill: { color: pal.border },
  });
  slide.addShape(pptx.ShapeType.rect, {
    x: 0.65,
    y: 6.86,
    w: progressW,
    h: 0.04,
    fill: { color: pal.secondary },
  });
  slide.addText(truncate(opts.footerTitle, 78), {
    x: 0.65,
    y: 6.96,
    w: 9.8,
    h: 0.32,
    fontFace: FONT_BODY,
    fontSize: 9.5,
    color: pal.muted,
  });
  slide.addText(`${opts.pageIndex} / ${opts.totalPages}`, {
    x: 11.2,
    y: 6.96,
    w: 1.48,
    h: 0.32,
    fontFace: FONT_HEAD,
    fontSize: 10,
    bold: true,
    color: pal.primary,
    align: "right",
  });
}

function drawBottomKeyMessage(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  slide: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pptx: any,
  pal: SlidePalette,
  text?: string
) {
  if (!text?.trim()) return;
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.65,
    y: 5.98,
    w: 12.03,
    h: 0.68,
    fill: { color: pal.surfaceAlt },
    line: { color: pal.secondary, width: 0.8 },
    rectRadius: 0.1,
  });
  slide.addShape(pptx.ShapeType.rect, {
    x: 0.65,
    y: 5.98,
    w: 0.12,
    h: 0.68,
    fill: { color: pal.accent },
  });
  slide.addText(truncate(text, 145), {
    x: 0.92,
    y: 6.02,
    w: 11.55,
    h: 0.6,
    fontFace: FONT_HEAD,
    fontSize: 13,
    bold: true,
    color: pal.primary,
    valign: "middle",
  });
}
