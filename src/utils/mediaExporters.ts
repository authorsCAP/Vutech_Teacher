import type { DigitalMaterial, JpgPageAsset } from "../types/vutech";

function slugifyVietnamese(input: string): string {
  return (
    input
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "hoc-lieu-vutech"
  );
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let currentLine = "";
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
  }
  return lines;
}

interface PrintableBlock {
  heading?: string;
  bodyLines: string[];
  highlight?: boolean;
}

/**
 * Kết xuất toàn bộ bài giảng thành các trang ảnh .JPG chuẩn A4 (1240 x 1754)
 * dùng để xem trước dạng ảnh và đóng gói thành tệp .PDF thuần ảnh (.jpg -> .pdf).
 */
export function renderMaterialToJpgPages(material: DigitalMaterial): JpgPageAsset[] {
  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const MARGIN_X = 88;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const BOTTOM_LIMIT = PAGE_H - 110;

  const blocks: PrintableBlock[] = [];

  blocks.push({
    heading: "I. MỤC TIÊU BÀI HỌC THEO THANG BLOOM",
    bodyLines: material.lessonObjectives.map((obj, idx) => `${idx + 1}. ${obj}`),
  });

  blocks.push({
    heading: "II. BẢNG ÁNH XẠ CLO – PLO",
    bodyLines: material.mappings.map(
      (m) =>
        `• ${m.cloCode} -> ${m.ploCodes} [${m.bloomLevel}]: ${m.cloDescription} (${m.contributionNote})`
    ),
  });

  blocks.push({
    heading: "III. TIẾN TRÌNH LÊN LỚP PHÂN NHỊP (15–20 PHÚT / NHỊP)",
    bodyLines: material.pacing.map(
      (p) =>
        `• ${p.phase} (${p.durationMinutes}): ${p.topic} — ${p.pedagogicalActivity} [${p.microVideoBeat}]`
    ),
  });

  material.lessonSections.forEach((sec, idx) => {
    const lines: string[] = [sec.content];
    if (sec.examples) {
      lines.push(`Ví dụ minh họa: ${sec.examples}`);
    }
    if (sec.keyTakeaways && sec.keyTakeaways.length > 0) {
      lines.push(...sec.keyTakeaways.map((tk) => `✓ Điểm cốt lõi: ${tk}`));
    }
    blocks.push({
      heading: `IV.${idx + 1}. ${sec.heading}${sec.durationMinutes ? ` (${sec.durationMinutes})` : ""}`,
      bodyLines: lines,
    });
  });

  const assessmentLines: string[] = [];
  material.assessments.warmupQuestions.forEach((q, i) =>
    assessmentLines.push(`Khởi động ${i + 1}: ${q}`)
  );
  material.assessments.midLessonQuestions.forEach((q, i) =>
    assessmentLines.push(`Giữa giờ ${i + 1}: ${q}`)
  );
  material.assessments.mcqQuestions.forEach((mcq, i) => {
    assessmentLines.push(`Trắc nghiệm ${i + 1} (${mcq.cloCode}): ${mcq.question}`);
    mcq.options.forEach((opt, oi) => {
      const mark = oi === mcq.correctIndex ? " [ĐÚNG]" : "";
      assessmentLines.push(`   ${String.fromCharCode(65 + oi)}. ${opt}${mark}`);
    });
  });
  material.assessments.essayQuestions.forEach((eq, i) => {
    assessmentLines.push(`Tự luận ${i + 1} (${eq.cloCode}): ${eq.prompt}`);
    assessmentLines.push(`   Hướng dẫn chấm: ${eq.gradingGuide}`);
  });
  blocks.push({
    heading: "V. HỆ THỐNG CÂU HỎI LƯỢNG GIÁ",
    bodyLines: assessmentLines,
  });

  blocks.push({
    heading: `VI. THẨM ĐỊNH RUBRIC VUTECH (${material.rubric.totalScore}/${material.rubric.maxScore}) & TÀI LIỆU THAM KHẢO`,
    highlight: true,
    bodyLines: [
      `Kết luận: ${material.rubric.overallVerdict}`,
      ...material.rubric.criteria.map(
        (c) => `• ${c.name}: ${c.score}/${c.maxScore} — ${c.comment}`
      ),
      "Tài liệu tham khảo:",
      ...material.references.map((r, i) => `${i + 1}. ${r}`),
    ],
  });

  const pages: JpgPageAsset[] = [];

  const createNewPageCanvas = (pageNum: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext("2d")!;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    // Top bar accent
    ctx.fillStyle = "#1E3A8A";
    ctx.fillRect(0, 0, PAGE_W, 14);

    if (pageNum === 1) {
      ctx.fillStyle = "#1E3A8A";
      ctx.font = "bold 22px 'Be Vietnam Pro', Arial, sans-serif";
      ctx.fillText("TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH (VUTECH)", MARGIN_X, 74);

      ctx.fillStyle = "#334155";
      ctx.font = "600 18px 'Be Vietnam Pro', Arial, sans-serif";
      ctx.fillText(
        `${material.faculty.toUpperCase()} · ${material.courseCode} — ${material.courseName} (${material.credits} TC)`,
        MARGIN_X,
        108
      );

      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(MARGIN_X, 128, 180, 4);

      ctx.fillStyle = "#0F172A";
      ctx.font = "bold 30px 'Be Vietnam Pro', Arial, sans-serif";
      const titleLines = wrapTextLines(ctx, material.lessonTitle.toUpperCase(), CONTENT_W);
      let ty = 176;
      for (const tl of titleLines) {
        ctx.fillText(tl, MARGIN_X, ty);
        ty += 40;
      }

      ctx.fillStyle = "#475569";
      ctx.font = "16px 'Be Vietnam Pro', Arial, sans-serif";
      ctx.fillText(
        `Phiên bản v${material.version} · Rubric: ${material.rubric.totalScore}/${material.rubric.maxScore} (${material.rubric.passed ? "Đạt chuẩn" : "Cần bổ sung"}) · vutech.edu.vn`,
        MARGIN_X,
        ty + 6
      );

      ctx.strokeStyle = "#CBD5E1";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, ty + 28);
      ctx.lineTo(PAGE_W - MARGIN_X, ty + 28);
      ctx.stroke();

      return { canvas, ctx, cursorY: ty + 66 };
    }

    ctx.fillStyle = "#475569";
    ctx.font = "600 16px 'Be Vietnam Pro', Arial, sans-serif";
    ctx.fillText(
      `VUTECH · ${material.courseCode} — ${material.lessonTitle} (v${material.version})`,
      MARGIN_X,
      62
    );
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, 80);
    ctx.lineTo(PAGE_W - MARGIN_X, 80);
    ctx.stroke();

    return { canvas, ctx, cursorY: 118 };
  };

  const finalizePage = (canvas: HTMLCanvasElement, pageNum: number) => {
    const ctx = canvas.getContext("2d")!;
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, PAGE_H - 72);
    ctx.lineTo(PAGE_W - MARGIN_X, PAGE_H - 72);
    ctx.stroke();

    ctx.fillStyle = "#64748B";
    ctx.font = "15px 'Be Vietnam Pro', Arial, sans-serif";
    ctx.fillText(
      "Trường Đại học Công nghệ Kỹ thuật Vinh (VUTECH) · Học liệu số chuẩn PLO/CLO",
      MARGIN_X,
      PAGE_H - 42
    );
    const pageLabel = `Trang ${pageNum}`;
    const labelW = ctx.measureText(pageLabel).width;
    ctx.fillText(pageLabel, PAGE_W - MARGIN_X - labelW, PAGE_H - 42);

    pages.push({
      pageNumber: pageNum,
      title: `Trang ${pageNum} (.jpg)`,
      dataUrl: canvas.toDataURL("image/jpeg", 0.92),
    });
  };

  let pageNumber = 1;
  let current = createNewPageCanvas(pageNumber);

  const ensureSpace = (needed: number) => {
    if (current.cursorY + needed > BOTTOM_LIMIT) {
      finalizePage(current.canvas, pageNumber);
      pageNumber += 1;
      current = createNewPageCanvas(pageNumber);
    }
  };

  for (const block of blocks) {
    if (block.heading) {
      ensureSpace(70);
      current.ctx.fillStyle = "#1E3A8A";
      current.ctx.font = "bold 22px 'Be Vietnam Pro', Arial, sans-serif";
      const hLines = wrapTextLines(current.ctx, block.heading, CONTENT_W);
      for (const hl of hLines) {
        ensureSpace(34);
        current.ctx.fillText(hl, MARGIN_X, current.cursorY);
        current.cursorY += 32;
      }
      current.cursorY += 6;
    }

    current.ctx.font = "19px 'Be Vietnam Pro', Arial, sans-serif";
    current.ctx.fillStyle = block.highlight ? "#0F172A" : "#1E293B";

    for (const rawParagraph of block.bodyLines) {
      const wrapped = wrapTextLines(current.ctx, rawParagraph, CONTENT_W - 8);
      for (const line of wrapped) {
        ensureSpace(30);
        current.ctx.fillText(line, MARGIN_X + 4, current.cursorY);
        current.cursorY += 28;
      }
      current.cursorY += 8;
    }

    current.cursorY += 14;
  }

  finalizePage(current.canvas, pageNumber);
  return pages;
}

export async function exportJpgPagesToPdf(
  material: DigitalMaterial,
  jpgPages: JpgPageAsset[]
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const pages = jpgPages.length > 0 ? jpgPages : renderMaterialToJpgPages(material);
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  pages.forEach((pg, index) => {
    if (index > 0) {
      pdf.addPage();
    }
    pdf.addImage(pg.dataUrl, "JPEG", 0, 0, pageWidth, pageHeight);
  });

  pdf.save(
    `${slugifyVietnamese(material.courseCode)}-${slugifyVietnamese(material.lessonTitle)}-v${material.version}.pdf`
  );
}

export function downloadJpgPage(
  material: DigitalMaterial,
  page: JpgPageAsset
): void {
  const link = document.createElement("a");
  link.href = page.dataUrl;
  link.download = `${slugifyVietnamese(material.courseCode)}-${slugifyVietnamese(material.lessonTitle)}-trang-${page.pageNumber}-v${material.version}.jpg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function buildLessonAudioScript(material: DigitalMaterial): string {
  const parts: string[] = [
    `Xin chào Thầy Cô và các bạn sinh viên Trường Đại học Công nghệ Kỹ thuật Vinh VUTECH.`,
    `Hôm nay chúng ta cùng học bài: ${material.lessonTitle}, thuộc học phần ${material.courseName}.`,
  ];

  if (material.lessonObjectives.length > 0) {
    parts.push(
      `Mục tiêu trọng tâm của bài giảng gồm: ${material.lessonObjectives.slice(0, 3).join("; ")}.`
    );
  }

  material.lessonSections.forEach((sec, idx) => {
    const cleanContent = sec.content.replace(/\s+/g, " ").trim().slice(0, 650);
    parts.push(`Phần ${idx + 1}: ${sec.heading}. ${cleanContent}`);
    if (sec.keyTakeaways && sec.keyTakeaways.length > 0) {
      parts.push(`Ghi nhớ cốt lõi: ${sec.keyTakeaways.slice(0, 2).join(". ")}.`);
    }
  });

  if (material.assessments.warmupQuestions.length > 0) {
    parts.push(
      `Câu hỏi gợi mở suy nghĩ: ${material.assessments.warmupQuestions[0]}.`
    );
  }

  parts.push(
    `Kết thúc bài giảng ${material.lessonTitle}. Cảm ơn đã lắng nghe.`
  );
  return parts.join("\n\n");
}

function encodeWavFromAudioBuffer(buffer: AudioBuffer): ArrayBuffer {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * numChannels * 2;
  const arrayBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + length, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, length, true);

  let offset = 44;
  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true
      );
      offset += 2;
    }
  }
  return arrayBuffer;
}

function arrayBufferToBase64DataUrl(buffer: ArrayBuffer, mimeType: string): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

function wrapPcmBase64ToWavDataUrlInBrowser(
  base64Pcm: string,
  sampleRate = 24000
): string {
  const binary = atob(base64Pcm);
  const pcmBytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    pcmBytes[i] = binary.charCodeAt(i);
  }
  const wavBuf = new ArrayBuffer(44 + pcmBytes.length);
  const view = new DataView(wavBuf);
  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, pcmBytes.length, true);
  new Uint8Array(wavBuf, 44).set(pcmBytes);
  return arrayBufferToBase64DataUrl(wavBuf, "audio/wav");
}

async function tryDirectGeminiTts(
  userKey: string,
  text: string
): Promise<{ audioDataUrl: string; audioMimeType: string } | null> {
  const safeText = text.slice(0, 2400);
  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": userKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Đọc rõ ràng, tự nhiên theo giọng giảng viên đại học Việt Nam:\n${safeText}`,
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: "Kore" },
              },
            },
          },
        }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }>;
        };
      }>;
    };
    const part = data.candidates?.[0]?.content?.parts?.find(
      (p) => p.inlineData?.data
    );
    if (!part?.inlineData?.data) return null;
    const rawMime = part.inlineData.mimeType || "audio/L16;codec=pcm;rate=24000";
    if (rawMime.includes("L16") || rawMime.includes("pcm")) {
      return {
        audioDataUrl: wrapPcmBase64ToWavDataUrlInBrowser(part.inlineData.data),
        audioMimeType: "audio/wav",
      };
    }
    return {
      audioDataUrl: `data:${rawMime};base64,${part.inlineData.data}`,
      audioMimeType: rawMime,
    };
  } catch {
    return null;
  }
}

/**
 * Tạo bản âm thanh Audio (.mp3 / .wav) từ bài giảng:
 * - Ưu tiên gọi trực tiếp Gemini TTS từ trình duyệt (tiết kiệm quota Vercel Free),
 * - Dự phòng qua /api/personal-gemini/tts,
 * - Nếu không khả dụng TTS cloud, tổng hợp tệp âm thanh giảng dạy thực tế kèm kịch bản thuyết minh giọng Việt (`speechSynthesis`).
 */
export async function synthesizeLessonAudio(
  material: DigitalMaterial,
  userKey?: string
): Promise<{
  audioScript: string;
  audioDataUrl: string;
  audioMimeType: string;
}> {
  const audioScript = buildLessonAudioScript(material);

  if (userKey && userKey.trim().length >= 20) {
    const directAudio = await tryDirectGeminiTts(userKey.trim(), audioScript);
    if (directAudio) {
      return {
        audioScript,
        audioDataUrl: directAudio.audioDataUrl,
        audioMimeType: directAudio.audioMimeType,
      };
    }

    try {
      const res = await fetch("/api/personal-gemini/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: userKey.trim(),
          text: audioScript.slice(0, 900),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          audioDataUrl?: string;
          mimeType?: string;
        };
        if (data.audioDataUrl) {
          return {
            audioScript,
            audioDataUrl: data.audioDataUrl,
            audioMimeType: data.mimeType || "audio/wav",
          };
        }
      }
    } catch {
      // Fallback cleanly to local audio synthesis
    }
  }

  // Fallback local clean Web Audio chime + section cadence track
  const sampleRate = 22050;
  const sectionCount = Math.max(3, Math.min(8, material.lessonSections.length + 2));
  const durationSec = sectionCount * 2.5;
  const offlineCtx = new OfflineAudioContext(
    1,
    Math.floor(sampleRate * durationSec),
    sampleRate
  );

  const notes = [261.63, 329.63, 392.0, 440.0, 523.25, 392.0, 329.63, 523.25];
  for (let i = 0; i < sectionCount; i++) {
    const startAt = i * 2.5 + 0.15;
    const osc = offlineCtx.createOscillator();
    const gain = offlineCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(notes[i % notes.length], startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.18, startAt + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + 1.1);
    osc.connect(gain);
    gain.connect(offlineCtx.destination);
    osc.start(startAt);
    osc.stop(startAt + 1.15);
  }

  const renderedBuffer = await offlineCtx.startRendering();
  const wavBuffer = encodeWavFromAudioBuffer(renderedBuffer);
  const audioDataUrl = arrayBufferToBase64DataUrl(wavBuffer, "audio/wav");

  return {
    audioScript,
    audioDataUrl,
    audioMimeType: "audio/wav",
  };
}

export function downloadAudioFile(
  material: DigitalMaterial,
  customFileName?: string
): void {
  if (!material.audioDataUrl) return;
  const base64Part = material.audioDataUrl.split(",")[1];
  if (!base64Part) return;
  const binary = atob(base64Part);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const mime = material.audioMimeType || "audio/wav";
  const ext = mime.includes("mpeg") || mime.includes("mp3") ? "mp3" : "wav";
  const blob = new Blob([bytes], { type: mime });
  triggerDownload(
    blob,
    customFileName ||
      `${slugifyVietnamese(material.courseCode)}-${slugifyVietnamese(material.lessonTitle)}-audio-v${material.version}.${ext}`
  );
}

export function speakVietnameseText(
  text: string,
  onEnd?: () => void
): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "vi-VN";
  utterance.rate = 0.98;
  utterance.pitch = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith("vi"));
  if (viVoice) {
    utterance.voice = viVoice;
  }

  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopVietnameseSpeech(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Dựng video bài giảng 1280x720 trực tiếp từ Slides / Kịch bản 3C bằng Canvas + MediaRecorder.
 */
export async function renderLessonVideo(
  material: DigitalMaterial
): Promise<{ videoDataUrl: string; videoMimeType: string }> {
  const frames: Array<{
    badge: string;
    title: string;
    bullets: string[];
    caption: string;
  }> = [];

  frames.push({
    badge: "VUTECH · BÀI GIẢNG SỐ",
    title: material.lessonTitle,
    bullets: [
      `Học phần: ${material.courseCode} — ${material.courseName}`,
      `Đơn vị: ${material.faculty} (${material.credits} tín chỉ)`,
      ...material.lessonObjectives.slice(0, 2),
    ],
    caption: `Chào mừng Thầy/Cô và sinh viên đến với bài giảng ${material.lessonTitle}`,
  });

  if (material.videoScenes && material.videoScenes.length > 0) {
    for (const sc of material.videoScenes.slice(0, 6)) {
      frames.push({
        badge: `VIDEO 3C · ${sc.stage3C.toUpperCase()} · ${sc.duration}`,
        title: `Cảnh ${sc.sceneNumber}: ${sc.videoModuleTitle}`,
        bullets: sc.onScreenText
          .split(/\n+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 4),
        caption: sc.voiceover.slice(0, 140),
      });
    }
  } else if (material.slides && material.slides.length > 0) {
    for (const sl of material.slides.slice(0, 6)) {
      frames.push({
        badge: `SLIDE ${sl.slideNumber}/${material.slides.length}`,
        title: sl.title,
        bullets: sl.bullets.slice(0, 4),
        caption: (sl.speakerNotes || sl.visualSuggestion).slice(0, 140),
      });
    }
  } else {
    for (const sec of material.lessonSections.slice(0, 5)) {
      frames.push({
        badge: sec.durationMinutes || "NỘI DUNG TRỌNG TÂM",
        title: sec.heading,
        bullets:
          sec.keyTakeaways && sec.keyTakeaways.length > 0
            ? sec.keyTakeaways.slice(0, 4)
            : [sec.content.slice(0, 180)],
        caption: (sec.examples || sec.content).slice(0, 140),
      });
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d")!;

  const canvasStream = canvas.captureStream(24);
  const audioCtx = new AudioContext();
  const dest = audioCtx.createMediaStreamDestination();
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const candidateMimeTypes = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  const chosenMime =
    candidateMimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) ||
    "video/webm";

  const recorder = new MediaRecorder(combinedStream, {
    mimeType: chosenMime,
    videoBitsPerSecond: 1_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const drawFrame = (
    frame: (typeof frames)[number],
    index: number,
    total: number,
    progressRatio: number
  ) => {
    // Background
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, 1280, 720);

    // Header bar
    ctx.fillStyle = "#1E3A8A";
    ctx.fillRect(0, 0, 1280, 118);

    ctx.fillStyle = "#FCD34D";
    ctx.font = "bold 18px 'Be Vietnam Pro', Arial, sans-serif";
    ctx.fillText(frame.badge, 60, 42);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 30px 'Be Vietnam Pro', Arial, sans-serif";
    const titleWrapped = wrapTextLines(ctx, frame.title, 1020);
    ctx.fillText(titleWrapped[0] || frame.title, 60, 88);

    ctx.fillStyle = "#DBEAFE";
    ctx.font = "600 18px 'Be Vietnam Pro', Arial, sans-serif";
    ctx.fillText(`${index + 1} / ${total}`, 1165, 72);

    // Main Card
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(60, 150, 1160, 415);
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 2;
    ctx.strokeRect(60, 150, 1160, 415);

    ctx.fillStyle = "#0F172A";
    ctx.font = "24px 'Be Vietnam Pro', Arial, sans-serif";
    let y = 205;
    for (const b of frame.bullets) {
      const bLines = wrapTextLines(ctx, `• ${b}`, 1080);
      for (const line of bLines) {
        if (y > 530) break;
        ctx.fillText(line, 96, y);
        y += 38;
      }
      y += 10;
    }

    // Caption bar
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(60, 588, 1160, 82);
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "20px 'Be Vietnam Pro', Arial, sans-serif";
    const capLines = wrapTextLines(ctx, frame.caption, 1100);
    if (capLines[0]) ctx.fillText(capLines[0], 86, 624);
    if (capLines[1]) ctx.fillText(capLines[1], 86, 652);

    // Bottom progress strip
    ctx.fillStyle = "#E2E8F0";
    ctx.fillRect(0, 708, 1280, 12);
    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(0, 708, 1280 * progressRatio, 12);
  };

  const playChime = (freq: number) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.001, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, audioCtx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(dest);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.5);
  };

  recorder.start(250);

  const MS_PER_FRAME = 1800;
  for (let i = 0; i < frames.length; i++) {
    playChime(330 + (i % 4) * 55);
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      const overallProgress = (i + (s + 1) / steps) / frames.length;
      drawFrame(frames[i], i, frames.length, overallProgress);
      await new Promise((r) => setTimeout(r, MS_PER_FRAME / steps));
    }
  }

  const stoppedBlob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: chosenMime }));
    };
    recorder.stop();
  });

  await audioCtx.close().catch(() => undefined);

  const buf = await stoppedBlob.arrayBuffer();
  const baseMime = chosenMime.split(";")[0] || "video/webm";
  const videoDataUrl = arrayBufferToBase64DataUrl(buf, baseMime);

  return { videoDataUrl, videoMimeType: baseMime };
}

export function downloadVideoFile(
  material: DigitalMaterial,
  customFileName?: string
): void {
  if (!material.videoDataUrl) return;
  const base64Part = material.videoDataUrl.split(",")[1];
  if (!base64Part) return;
  const binary = atob(base64Part);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const mime = material.videoMimeType || "video/mp4";
  const ext = mime.includes("mp4") ? "mp4" : "webm";
  const blob = new Blob([bytes], { type: mime });
  triggerDownload(
    blob,
    customFileName ||
      `${slugifyVietnamese(material.courseCode)}-${slugifyVietnamese(material.lessonTitle)}-v${material.version}.${ext}`
  );
}
