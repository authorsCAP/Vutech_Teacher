import type {
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
} from "docx";
import type {
  DigitalMaterial,
  SlideItem,
  TemplateAlignedBlock,
  VideoSceneItem,
  VutechTemplateData,
} from "../types/vutech";
import { stripTemplateMarkers } from "./fileReader";
import { normalizeTemplateHeading } from "./lessonVersioning";
import {
  fillPlaceholdersInBlocks,
  findPlaceholdersInLine,
  resolveTemplatePlaceholderValue,
} from "./templatePlaceholders";

type DocxLib = typeof import("docx");

function slugifyVietnamese(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "hoc-lieu-vutech";
}

export function sanitizeLessonDocxName(lessonTitle: string): string {
  const cleaned = lessonTitle
    .replace(/[\\/:*?"<>|]+/g, " - ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return cleaned || "Bai giang VUTECH";
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function createDocxHelpers(docx: DocxLib) {
  const { BorderStyle, HeadingLevel, Paragraph, TableCell, TextRun } = docx;

  const BORDER_LIGHT = {
    top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  };

  const BORDER_NONE = {
    top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  };

  function makeCell(text: string, bold = false, shaded = false): TableCell {
    return new TableCell({
      borders: BORDER_LIGHT,
      shading: shaded ? { fill: "EFF6FF" } : undefined,
      margins: { top: 100, bottom: 100, left: 140, right: 140 },
      children: [
        new Paragraph({
          children: [
            new TextRun({
              text,
              bold,
              size: 21,
              color: bold ? "1E3A8A" : "0F172A",
              font: "Times New Roman",
            }),
          ],
        }),
      ],
    });
  }

  function makeSectionTitle(text: string): Paragraph {
    return new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 260, after: 120 },
      children: [
        new TextRun({
          text,
          bold: true,
          size: 26,
          color: "1E3A8A",
          font: "Times New Roman",
        }),
      ],
    });
  }

  function makeBodyParagraph(text: string, boldPrefix?: string): Paragraph {
    const runs: TextRun[] = [];
    if (boldPrefix) {
      runs.push(
        new TextRun({
          text: `${boldPrefix} `,
          bold: true,
          size: 22,
          color: "0F172A",
          font: "Times New Roman",
        })
      );
    }
    runs.push(
      new TextRun({
        text,
        size: 22,
        color: "0F172A",
        font: "Times New Roman",
      })
    );
    return new Paragraph({
      spacing: { after: 100, line: 276 },
      children: runs,
    });
  }

  return { BORDER_LIGHT, BORDER_NONE, makeCell, makeSectionTitle, makeBodyParagraph };
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function shouldExpandContentBlock(
  block: TemplateAlignedBlock,
  material: DigitalMaterial
): boolean {
  if (!material.lessonSections || material.lessonSections.length === 0) return false;
  const headingLower = (block.heading || "").toLowerCase();
  const isContentHeading =
    /nội dung|chi tiết|kiến thức|bài giảng/i.test(headingLower) &&
    !/mục tiêu|lượng giá|tham khảo|ánh xạ|tiến trình/i.test(headingLower);
  if (!isContentHeading) return false;

  const joined = (block.paragraphs || []).join("\n");
  const fullSectionChars = material.lessonSections.reduce(
    (sum, s) =>
      sum + (s.heading?.length || 0) + (s.content?.length || 0) + (s.examples?.length || 0),
    0
  );
  const firstHeading = (material.lessonSections[0]?.heading || "")
    .toLowerCase()
    .slice(0, 20);

  return (
    joined.length < Math.min(800, fullSectionChars * 0.65) ||
    /trợ lý vutech đã biên soạn|đã trình bày chi tiết toàn bộ/i.test(joined) ||
    (firstHeading.length >= 6 && !joined.toLowerCase().includes(firstHeading))
  );
}

function buildLessonSectionsNodes(
  material: DigitalMaterial,
  docx: DocxLib
): Paragraph[] {
  const { Paragraph, TextRun } = docx;
  const { makeBodyParagraph } = createDocxHelpers(docx);
  const nodes: Paragraph[] = [];
  material.lessonSections.forEach((sec, idx) => {
    nodes.push(
      new Paragraph({
        spacing: { before: 180, after: 80 },
        children: [
          new TextRun({
            text: `${idx + 1}. ${sec.heading}${
              sec.durationMinutes ? ` (${sec.durationMinutes})` : ""
            }`,
            bold: true,
            size: 24,
            color: "1E3A8A",
            font: "Times New Roman",
          }),
        ],
      })
    );

    if (sec.contextHook?.trim()) {
      nodes.push(makeBodyParagraph(sec.contextHook.trim(), "Bối cảnh dẫn nhập (Context):"));
    }

    (sec.content || "").split(/\r?\n+/).forEach((line) => {
      if (line.trim()) {
        nodes.push(makeBodyParagraph(line.trim()));
      }
    });

    if (sec.examples?.trim()) {
      nodes.push(makeBodyParagraph("", "Ví dụ minh họa:"));
      sec.examples.split(/\r?\n/).forEach((exLine) => {
        if (exLine.trim()) {
          nodes.push(makeBodyParagraph(exLine));
        }
      });
    }

    if (sec.callToAction?.trim()) {
      nodes.push(makeBodyParagraph(sec.callToAction.trim(), "Vận dụng ngay (Call to Action):"));
    }

    if (sec.keyTakeaways && sec.keyTakeaways.length > 0) {
      nodes.push(
        makeBodyParagraph("", "Kiến thức – Kỹ năng – Thái độ cần đạt (CLO):")
      );
      sec.keyTakeaways.forEach((tk) => {
        nodes.push(makeBodyParagraph(`• ${tk}`));
      });
    }

    if (sec.slideContent?.trim()) {
      nodes.push(makeBodyParagraph(sec.slideContent.trim(), "Gợi ý hiển thị trên Slide:"));
    }

    if (sec.speakerNotes?.trim()) {
      nodes.push(
        makeBodyParagraph(sec.speakerNotes.trim(), "Ghi chú giảng viên (Speaker Notes):")
      );
    }
  });
  return nodes;
}

function buildTemplateBlocksChildren(
  blocks: TemplateAlignedBlock[],
  material: DigitalMaterial,
  docx: DocxLib
): Array<Paragraph | Table> {
  const { Paragraph, Table, TableRow, TextRun, WidthType } = docx;
  const { makeCell, makeSectionTitle, makeBodyParagraph } = createDocxHelpers(docx);
  const children: Array<Paragraph | Table> = [];
  let expandedContentOnce = false;

  const isSectionHeadingPresentInBlocks = (() => {
    const firstHeading = (material.lessonSections?.[0]?.heading || "")
      .toLowerCase()
      .trim()
      .slice(0, 20);
    if (firstHeading.length < 6) return true;
    return blocks.some((b) =>
      (b.paragraphs || []).join("\n").toLowerCase().includes(firstHeading)
    );
  })();

  const appendBlockTable = (block: TemplateAlignedBlock) => {
    const headers = (block.tableHeaders || []).map((h) =>
      stripTemplateMarkers(String(h || ""))
    );
    const rows = block.tableRows || [];
    if (headers.length > 0 || rows.length > 0) {
      const tableRows: TableRow[] = [];
      if (headers.some(Boolean)) {
        tableRows.push(
          new TableRow({
            children: headers.map((h) => makeCell(h, true, true)),
          })
        );
      }
      for (const row of rows) {
        if (!Array.isArray(row) || row.length === 0) continue;
        const cleanedRow = row.map((cell) =>
          stripTemplateMarkers(String(cell || ""))
        );
        if (!cleanedRow.some(Boolean)) continue;
        tableRows.push(
          new TableRow({
            children: cleanedRow.map((cell) => makeCell(cell)),
          })
        );
      }
      if (tableRows.length > 0) {
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: tableRows,
          })
        );
      }
    }
  };

  const resolvedBlocks = fillPlaceholdersInBlocks(blocks, material);
  for (const block of resolvedBlocks) {
    const cleanHeading = stripTemplateMarkers(block.heading || "");
    const cleanHeadingLower = cleanHeading.toLowerCase();

    // If no block explicitly matched the content heading yet and we are about to enter
    // assessment/references while full lessonSections aren't present, inject full lecture content here.
    if (
      !expandedContentOnce &&
      !isSectionHeadingPresentInBlocks &&
      material.lessonSections?.length > 0 &&
      /lượng giá|đánh giá|câu hỏi|tài liệu tham khảo|kiểm tra/i.test(
        cleanHeadingLower
      )
    ) {
      expandedContentOnce = true;
      children.push(makeSectionTitle("NỘI DUNG CHI TIẾT BÀI GIẢNG"));
      children.push(...buildLessonSectionsNodes(material, docx));
    }

    if (cleanHeading) {
      children.push(
        new Paragraph({
          spacing: { before: 240, after: 100 },
          children: [
            new TextRun({
              text: cleanHeading,
              bold: true,
              size: block.blockType === "header" ? 26 : 24,
              color: "1E3A8A",
              font: "Times New Roman",
            }),
          ],
        })
      );
    }

    const sanitizedBlock: TemplateAlignedBlock = {
      ...block,
      heading: cleanHeading,
      paragraphs: (block.paragraphs || [])
        .map((p) => stripTemplateMarkers(String(p || "")))
        .filter(Boolean),
    };

    if (
      !expandedContentOnce &&
      shouldExpandContentBlock(sanitizedBlock, material)
    ) {
      expandedContentOnce = true;
      children.push(...buildLessonSectionsNodes(material, docx));
    } else {
      for (const para of sanitizedBlock.paragraphs) {
        const lines = para.split(/\r?\n+/);
        for (const line of lines) {
          const cleanedLine = stripTemplateMarkers(line);
          if (cleanedLine) {
            children.push(makeBodyParagraph(cleanedLine));
          }
        }
      }
    }

    appendBlockTable(block);
  }

  // Keep uploaded template structure strictly locked: never append headings outside the uploaded template
  if (
    !material.usedUploadedTemplate &&
    !expandedContentOnce &&
    !isSectionHeadingPresentInBlocks &&
    material.lessonSections?.length > 0
  ) {
    children.push(makeSectionTitle("NỘI DUNG CHI TIẾT BÀI GIẢNG"));
    children.push(...buildLessonSectionsNodes(material, docx));
  }

  return children;
}

function looksLikeHeadingInDocx(text: string): boolean {
  const trimmed = (text || "").trim();
  if (!trimmed || trimmed.length > 140) return false;
  if (/^\[[^\]]+\]$/.test(trimmed)) return false;
  return (
    /^([IVXLC]+\.|[0-9]+\.|[0-9]+\.[0-9]+|PHẦN|CHƯƠNG|MỤC|BÀI)\b/i.test(trimmed) ||
    (trimmed.length >= 5 &&
      trimmed.length <= 90 &&
      trimmed === trimmed.toUpperCase() &&
      /[A-ZÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÈÉẺẼẸÊẾỀỂỄỆÌÍỈĨỊÒÓỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÙÚỦŨỤƯỨỪỬỮỰỲÝỶỸỴ]/.test(
        trimmed
      ))
  );
}

function setWParagraphMultilinePreservingStyle(
  xmlDoc: XMLDocument,
  pEl: Element,
  newText: string
): void {
  const lines = String(newText || "").split(/\r?\n/);
  const firstRun = pEl.getElementsByTagName("w:r")[0];
  const savedRPr = firstRun?.getElementsByTagName("w:rPr")[0]?.cloneNode(true) || null;
  const savedPPr = pEl.getElementsByTagName("w:pPr")[0]?.cloneNode(true) || null;

  while (pEl.firstChild) {
    pEl.removeChild(pEl.firstChild);
  }
  if (savedPPr) {
    pEl.appendChild(savedPPr);
  }
  const run = xmlDoc.createElementNS(W_NS, "w:r");
  if (savedRPr) {
    run.appendChild(savedRPr);
  }
  lines.forEach((line, idx) => {
    if (idx > 0) {
      run.appendChild(xmlDoc.createElementNS(W_NS, "w:br"));
    }
    const tEl = xmlDoc.createElementNS(W_NS, "w:t");
    tEl.setAttribute("xml:space", "preserve");
    tEl.textContent = line;
    run.appendChild(tEl);
  });
  pEl.appendChild(run);
}

function getParentTableContext(
  pEl: Element
): { table: Element; colHeader: string; prevCellText: string } | null {
  let curr: Node | null = pEl.parentNode;
  let tcEl: Element | null = null;
  let trEl: Element | null = null;
  let tblEl: Element | null = null;
  while (curr && curr.nodeType === 1) {
    const el = curr as Element;
    if (!tcEl && el.tagName === "w:tc") tcEl = el;
    else if (!trEl && el.tagName === "w:tr") trEl = el;
    else if (!tblEl && el.tagName === "w:tbl") {
      tblEl = el;
      break;
    }
    curr = curr.parentNode;
  }
  if (!tblEl || !trEl || !tcEl) return null;

  const rowCells = Array.from(trEl.childNodes).filter(
    (n) => n.nodeType === 1 && (n as Element).tagName === "w:tc"
  ) as Element[];
  const colIdx = rowCells.indexOf(tcEl);
  const prevCellText =
    colIdx > 0
      ? (rowCells[colIdx - 1].textContent || "").replace(/\s+/g, " ").trim()
      : "";

  const tblRows = Array.from(tblEl.childNodes).filter(
    (n) => n.nodeType === 1 && (n as Element).tagName === "w:tr"
  ) as Element[];
  let colHeader = "";
  if (tblRows.length > 0 && tblRows[0] !== trEl && colIdx >= 0) {
    const headerCells = Array.from(tblRows[0].childNodes).filter(
      (n) => n.nodeType === 1 && (n as Element).tagName === "w:tc"
    ) as Element[];
    if (headerCells[colIdx]) {
      colHeader = (headerCells[colIdx].textContent || "").replace(/\s+/g, " ").trim();
    }
  }
  return { table: tblEl, colHeader, prevCellText };
}

function replacePlaceholdersInXmlDoc(
  xmlDoc: XMLDocument,
  material: DigitalMaterial,
  slotCounter: { count: number },
  options?: { isHeaderOrFooter?: boolean }
): {
  replacedCount: number;
  filledParagraphs: Set<Element>;
  filledTables: Set<Element>;
} {
  const paragraphs = Array.from(xmlDoc.getElementsByTagName("w:p"));
  const filledParagraphs = new Set<Element>();
  const filledTables = new Set<Element>();
  let replacedCount = 0;
  let currentHeading = "";

  for (const p of paragraphs) {
    if (paragraphHasMedia(p)) continue;
    const tNodes = Array.from(p.getElementsByTagName("w:t"));
    if (tNodes.length === 0) continue;
    const fullText = tNodes.map((n) => n.textContent || "").join("");
    const spans = findPlaceholdersInLine(fullText);

    const tblCtx = options?.isHeaderOrFooter ? null : getParentTableContext(p);
    if (spans.length === 0) {
      if (!tblCtx && looksLikeHeadingInDocx(fullText)) {
        currentHeading = fullText.trim();
      }
      continue;
    }

    let nextText = "";
    let cursor = 0;
    for (let si = 0; si < spans.length; si++) {
      const sp = spans[si];
      nextText += fullText.slice(cursor, sp.start);
      slotCounter.count += 1;
      const slotId = `SLOT_${slotCounter.count}`;

      // Tách ngữ cảnh sát ngay trước từng [...] khi 1 dòng có nhiều chỗ trống liên tiếp
      const prevEnd = si > 0 ? spans[si - 1].end : 0;
      let localSeg = fullText.slice(prevEnd, sp.end).trim();
      const sepIdx = Math.max(
        localSeg.lastIndexOf("·"),
        localSeg.lastIndexOf(";"),
        localSeg.lastIndexOf("—"),
        localSeg.lastIndexOf("|")
      );
      if (sepIdx !== -1 && sepIdx < localSeg.length - sp.rawMarker.length - 2) {
        localSeg = localSeg.slice(sepIdx + 1).trim();
      }
      const spanCtxParts: string[] = [];
      if (tblCtx?.colHeader) spanCtxParts.push(`Cột "${tblCtx.colHeader}"`);
      if (
        tblCtx?.prevCellText &&
        findPlaceholdersInLine(tblCtx.prevCellText).length === 0 &&
        tblCtx.prevCellText.length <= 80
      ) {
        spanCtxParts.push(`Nhãn dòng "${tblCtx.prevCellText}"`);
      }
      spanCtxParts.push(localSeg.slice(0, 180));

      const resolved = resolveTemplatePlaceholderValue(
        {
          slotId,
          rawMarker: sp.rawMarker,
          hintText: sp.hintText,
          sectionHeading: currentHeading || undefined,
          surroundingContext: spanCtxParts.join(" · "),
        },
        material
      );
      nextText += resolved;
      replacedCount += 1;
      cursor = sp.end;
    }
    nextText += fullText.slice(cursor);

    if (nextText !== fullText) {
      const isWholeParagraphPlaceholder =
        spans.length === 1 &&
        fullText.trim() === spans[0].rawMarker.trim() &&
        !tblCtx &&
        !options?.isHeaderOrFooter &&
        nextText.includes("\n");

      if (isWholeParagraphPlaceholder && p.parentNode) {
        const lines = nextText
          .split(/\r?\n+/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length > 0) {
          setWParagraphTextPreservingStyle(xmlDoc, p, lines[0]);
          filledParagraphs.add(p);
          let insertAfter: Node = p;
          for (let li = 1; li < lines.length; li++) {
            const extraP = createStyledParagraph(xmlDoc, p, lines[li]);
            if (insertAfter.nextSibling) {
              p.parentNode.insertBefore(extraP, insertAfter.nextSibling);
            } else {
              p.parentNode.appendChild(extraP);
            }
            filledParagraphs.add(extraP);
            insertAfter = extraP;
          }
        }
      } else if (nextText.includes("\n")) {
        setWParagraphMultilinePreservingStyle(xmlDoc, p, nextText);
        filledParagraphs.add(p);
      } else {
        setWParagraphTextPreservingStyle(xmlDoc, p, nextText);
        filledParagraphs.add(p);
      }

      if (tblCtx) {
        filledTables.add(tblCtx.table);
      }
    }

    if (!tblCtx && looksLikeHeadingInDocx(nextText)) {
      currentHeading = nextText.trim();
    }
  }

  return { replacedCount, filledParagraphs, filledTables };
}

async function spliceGeneratedBodyIntoOriginalDocx(
  originalDocxBase64: string,
  generatedBlob: Blob
): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const origZip = await JSZip.loadAsync(base64ToUint8Array(originalDocxBase64));
  const genZip = await JSZip.loadAsync(await generatedBlob.arrayBuffer());

  const origXmlFile = origZip.file("word/document.xml");
  const genXmlFile = genZip.file("word/document.xml");
  if (!origXmlFile || !genXmlFile) {
    return generatedBlob;
  }

  const parser = new DOMParser();
  const origDoc = parser.parseFromString(
    await origXmlFile.async("string"),
    "application/xml"
  );
  const genDoc = parser.parseFromString(
    await genXmlFile.async("string"),
    "application/xml"
  );

  const origBody = origDoc.getElementsByTagName("w:body")[0];
  const genBody = genDoc.getElementsByTagName("w:body")[0];
  if (!origBody || !genBody) {
    return generatedBlob;
  }

  const origSectPr = Array.from(origBody.childNodes).find(
    (n) => n.nodeType === 1 && (n as Element).tagName === "w:sectPr"
  );

  // Remove existing body children except original w:sectPr (preserves margins & header/footer refs)
  Array.from(origBody.childNodes).forEach((child) => {
    if (child !== origSectPr) {
      origBody.removeChild(child);
    }
  });

  // Import generated w:p and w:tbl elements from docx-generated body
  Array.from(genBody.childNodes).forEach((child) => {
    if (child.nodeType === 1 && (child as Element).tagName !== "w:sectPr") {
      const imported = origDoc.importNode(child, true);
      if (origSectPr) {
        origBody.insertBefore(imported, origSectPr);
      } else {
        origBody.appendChild(imported);
      }
    }
  });

  const serializer = new XMLSerializer();
  origZip.file("word/document.xml", serializer.serializeToString(origDoc));
  return origZip.generateAsync({ type: "blob" });
}

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function readWParagraphText(pEl: Element): string {
  return Array.from(pEl.getElementsByTagName("w:t"))
    .map((t) => t.textContent || "")
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function paragraphHasMedia(pEl: Element): boolean {
  return (
    pEl.getElementsByTagName("w:drawing").length > 0 ||
    pEl.getElementsByTagName("w:pict").length > 0 ||
    pEl.getElementsByTagName("w:object").length > 0
  );
}

function setWParagraphTextPreservingStyle(
  xmlDoc: XMLDocument,
  pEl: Element,
  newText: string
): void {
  const firstRun = pEl.getElementsByTagName("w:r")[0];
  const savedRPr = firstRun?.getElementsByTagName("w:rPr")[0]?.cloneNode(true) || null;
  const savedPPr = pEl.getElementsByTagName("w:pPr")[0]?.cloneNode(true) || null;

  while (pEl.firstChild) {
    pEl.removeChild(pEl.firstChild);
  }
  if (savedPPr) {
    pEl.appendChild(savedPPr);
  }
  const run = xmlDoc.createElementNS(W_NS, "w:r");
  if (savedRPr) {
    run.appendChild(savedRPr);
  }
  const tEl = xmlDoc.createElementNS(W_NS, "w:t");
  tEl.setAttribute("xml:space", "preserve");
  tEl.textContent = newText;
  run.appendChild(tEl);
  pEl.appendChild(run);
}

function createStyledParagraph(
  xmlDoc: XMLDocument,
  styleSource: Element | null,
  text: string,
  boldPrefix?: string
): Element {
  const p = xmlDoc.createElementNS(W_NS, "w:p");
  const pPr = styleSource?.getElementsByTagName("w:pPr")[0];
  if (pPr) {
    p.appendChild(pPr.cloneNode(true));
  }
  const baseRPr = styleSource?.getElementsByTagName("w:r")[0]?.getElementsByTagName("w:rPr")[0];

  if (boldPrefix) {
    const rBold = xmlDoc.createElementNS(W_NS, "w:r");
    const rPrBold = baseRPr
      ? (baseRPr.cloneNode(true) as Element)
      : xmlDoc.createElementNS(W_NS, "w:rPr");
    if (rPrBold.getElementsByTagName("w:b").length === 0) {
      rPrBold.appendChild(xmlDoc.createElementNS(W_NS, "w:b"));
    }
    rBold.appendChild(rPrBold);
    const tBold = xmlDoc.createElementNS(W_NS, "w:t");
    tBold.setAttribute("xml:space", "preserve");
    tBold.textContent = `${boldPrefix} `;
    rBold.appendChild(tBold);
    p.appendChild(rBold);
  }

  const r = xmlDoc.createElementNS(W_NS, "w:r");
  if (baseRPr) {
    r.appendChild(baseRPr.cloneNode(true));
  }
  const t = xmlDoc.createElementNS(W_NS, "w:t");
  t.setAttribute("xml:space", "preserve");
  t.textContent = text;
  r.appendChild(t);
  p.appendChild(r);
  return p;
}

function fillMetadataFieldInParagraph(
  xmlDoc: XMLDocument,
  pEl: Element,
  material: DigitalMaterial
): boolean {
  if (paragraphHasMedia(pEl)) return false;
  const raw = readWParagraphText(pEl);
  if (!raw || raw.length > 120) return false;
  const norm = normalizeTemplateHeading(raw);

  const pairs: Array<[RegExp, string]> = [
    [/^(ten bai|bai giang|ten bai giang|chu de)\b/, material.lessonTitle],
    [/^(ma hoc phan|ma mon|ma hp)\b/, material.courseCode],
    [/^(ten hoc phan|hoc phan|ten mon|mon hoc)\b/, `${material.courseCode} - ${material.courseName}`],
    [/^(so tin chi|tin chi|so tc)\b/, `${material.credits}`],
    [/^(khoa|bo mon|don vi)\b/, material.faculty],
    ...(material.lecturer ? [[/^(giang vien|gv)\b/, material.lecturer] as [RegExp, string]] : []),
    ...(material.room ? [[/^(phong hoc|phong|dia diem)\b/, material.room] as [RegExp, string]] : []),
    ...(material.periods ? [[/^(so tiet|thoi luong|tiet)\b/, material.periods] as [RegExp, string]] : []),
    ...(material.scheduleDate
      ? [[/^(ngay day|ngay|thoi gian thuc hien)\b/, material.scheduleDate] as [RegExp, string]]
      : []),
  ];

  for (const [regex, val] of pairs) {
    if (!regex.test(norm) || !val) continue;
    const colonIdx = raw.indexOf(":");
    if (colonIdx !== -1) {
      const prefix = raw.slice(0, colonIdx + 1);
      const after = raw.slice(colonIdx + 1).trim();
      // Only fill if empty, dots/underscores placeholder, or bracket placeholder
      if (!after || /^[._…\-\s\[\]()xX]+$/.test(after)) {
        setWParagraphTextPreservingStyle(xmlDoc, pEl, `${prefix} ${val}`);
        return true;
      }
    }
  }
  return false;
}

function fillExistingTableRowsPreservingStyle(
  xmlDoc: XMLDocument,
  tblEl: Element,
  rowsData: string[][]
): boolean {
  const trs = Array.from(tblEl.getElementsByTagName("w:tr")).filter(
    (tr) => tr.parentNode === tblEl
  );
  if (trs.length < 2 || rowsData.length === 0) return false;

  // Preserve tr[0] header row untouched; use tr[1] as exact style template
  const templateRow = trs[1].cloneNode(true) as Element;
  const colCount = Array.from(templateRow.childNodes).filter(
    (n) => n.nodeType === 1 && (n as Element).tagName === "w:tc"
  ).length;
  if (colCount === 0) return false;

  // Remove old data rows (keep header row tr[0])
  for (let i = 1; i < trs.length; i++) {
    tblEl.removeChild(trs[i]);
  }

  for (const dataRow of rowsData) {
    if (!Array.isArray(dataRow) || !dataRow.some((c) => String(c || "").trim())) {
      continue;
    }
    const newRow = templateRow.cloneNode(true) as Element;
    const tcs = Array.from(newRow.childNodes).filter(
      (n) => n.nodeType === 1 && (n as Element).tagName === "w:tc"
    ) as Element[];

    for (let c = 0; c < tcs.length; c++) {
      const tc = tcs[c];
      const cellVal = stripTemplateMarkers(String(dataRow[c] ?? "")).trim();
      const ps = Array.from(tc.getElementsByTagName("w:p"));
      if (ps.length > 0) {
        setWParagraphTextPreservingStyle(xmlDoc, ps[0], cellVal);
        for (let pi = 1; pi < ps.length; pi++) {
          ps[pi].parentNode?.removeChild(ps[pi]);
        }
      }
    }
    tblEl.appendChild(newRow);
  }
  return true;
}

function getBlockLinesForInPlaceFill(
  block: TemplateAlignedBlock,
  material: DigitalMaterial
): Array<{ text: string; boldPrefix?: string }> {
  const out: Array<{ text: string; boldPrefix?: string }> = [];

  if (shouldExpandContentBlock(block, material)) {
    material.lessonSections.forEach((sec, idx) => {
      out.push({
        text: `${idx + 1}. ${sec.heading}${sec.durationMinutes ? ` (${sec.durationMinutes})` : ""}`,
        boldPrefix: undefined,
      });
      (sec.content || "").split(/\r?\n+/).forEach((line) => {
        if (line.trim()) out.push({ text: stripTemplateMarkers(line.trim()) });
      });
      if (sec.examples?.trim()) {
        out.push({ text: "", boldPrefix: "Ví dụ minh họa:" });
        sec.examples.split(/\r?\n/).forEach((ex) => {
          if (ex.trim()) out.push({ text: stripTemplateMarkers(ex.trim()) });
        });
      }
      if (sec.keyTakeaways && sec.keyTakeaways.length > 0) {
        out.push({ text: "", boldPrefix: "Kiến thức – Kỹ năng – Thái độ (CLO):" });
        sec.keyTakeaways.forEach((tk) => {
          out.push({ text: `• ${stripTemplateMarkers(tk)}` });
        });
      }
      if (sec.speakerNotes?.trim()) {
        out.push({
          text: stripTemplateMarkers(sec.speakerNotes.trim()),
          boldPrefix: "Ghi chú giảng viên:",
        });
      }
    });
    return out;
  }

  for (const rawPara of block.paragraphs || []) {
    const cleaned = stripTemplateMarkers(String(rawPara || ""));
    if (!cleaned) continue;
    cleaned.split(/\r?\n+/).forEach((line) => {
      if (line.trim()) out.push({ text: line.trim() });
    });
  }
  return out;
}

async function fillUploadedDocxTemplateInPlace(
  originalDocxBase64: string,
  material: DigitalMaterial
): Promise<{ blob: Blob; matchedCount: number }> {
  const { default: JSZip } = await import("jszip");
  const origZip = await JSZip.loadAsync(base64ToUint8Array(originalDocxBase64));
  const docXmlFile = origZip.file("word/document.xml");
  if (!docXmlFile) {
    throw new Error("Thiếu word/document.xml trong file mẫu.");
  }

  const parser = new DOMParser();
  const serializer = new XMLSerializer();
  const slotCounter = { count: 0 };
  let totalMatches = 0;

  // Step 1: Thay thế toàn bộ [...] / {{...}} trong header/footer (đồng bộ thứ tự với fileReader)
  const hfNames = Object.keys(origZip.files)
    .filter((name) => /^word\/(header|footer)\d*\.xml$/i.test(name))
    .sort();
  for (const hfName of hfNames) {
    const hfFile = origZip.file(hfName);
    if (!hfFile) continue;
    const hfDoc = parser.parseFromString(await hfFile.async("string"), "application/xml");
    const hfRes = replacePlaceholdersInXmlDoc(hfDoc, material, slotCounter, {
      isHeaderOrFooter: true,
    });
    if (hfRes.replacedCount > 0) {
      origZip.file(hfName, serializer.serializeToString(hfDoc));
      totalMatches += hfRes.replacedCount;
    }
  }

  // Step 2: Thay thế trực tiếp toàn bộ [...] / {{...}} trong word/document.xml (cả đoạn văn, tiêu đề và ô bảng)
  const rawDocXml = await docXmlFile.async("string");
  const xmlDoc = parser.parseFromString(rawDocXml, "application/xml");
  const docPlaceholderRes = replacePlaceholdersInXmlDoc(xmlDoc, material, slotCounter);
  totalMatches += docPlaceholderRes.replacedCount;
  const filledParagraphs = docPlaceholderRes.filledParagraphs;
  const filledTables = docPlaceholderRes.filledTables;

  // Step 3: In-place XML slot filling preserving 100% original layout, banner, tables, fonts, headings
  const blocks = fillPlaceholdersInBlocks(material.templateAlignedBlocks || [], material);
  const body = xmlDoc.getElementsByTagName("w:body")[0];
  if (!body) {
    throw new Error("Không tìm thấy w:body trong file mẫu.");
  }

  const bodyNodes = Array.from(body.childNodes).filter(
    (n) => n.nodeType === 1 && (n as Element).tagName !== "w:sectPr"
  ) as Element[];

  // 3A. Fill metadata fields inside existing paragraphs/table cells (label: ....)
  for (const node of bodyNodes) {
    if (node.tagName === "w:p") {
      if (fillMetadataFieldInParagraph(xmlDoc, node, material)) {
        totalMatches++;
      }
    } else if (node.tagName === "w:tbl") {
      const trs = Array.from(node.getElementsByTagName("w:tr")).filter(
        (tr) => tr.parentNode === node
      );
      for (const tr of trs) {
        const tcs = Array.from(tr.childNodes).filter(
          (n) => n.nodeType === 1 && (n as Element).tagName === "w:tc"
        ) as Element[];
        for (let ci = 0; ci < tcs.length; ci++) {
          const ps = Array.from(tcs[ci].getElementsByTagName("w:p"));
          for (const p of ps) {
            if (fillMetadataFieldInParagraph(xmlDoc, p, material)) {
              totalMatches++;
            }
          }
          // Handle 2-column label/empty-value table rows (e.g. | Tên bài giảng | [empty] |)
          if (ci + 1 < tcs.length) {
            const labelNorm = normalizeTemplateHeading(
              tcs[ci].textContent || ""
            );
            const nextCellText = (tcs[ci + 1].textContent || "").trim();
            const isEmptySlot =
              !nextCellText || /^[._…\-\s\[\]()xX]+$/.test(nextCellText);
            if (isEmptySlot) {
              const valueMap: Array<[RegExp, string]> = [
                [/^(ten bai|ten bai giang|chu de)$/, material.lessonTitle],
                [/^(ma hoc phan|ma mon|ma hp)$/, material.courseCode],
                [/^(hoc phan|ten hoc phan|ten mon)$/, material.courseName],
                [/^(so tin chi|tin chi)$/, `${material.credits}`],
                [/^(khoa|bo mon)$/, material.faculty],
                ...(material.lecturer
                  ? [[/^(giang vien|gv)$/, material.lecturer] as [RegExp, string]]
                  : []),
                ...(material.room
                  ? [[/^(phong hoc|phong)$/, material.room] as [RegExp, string]]
                  : []),
                ...(material.periods
                  ? [[/^(so tiet|thoi luong)$/, material.periods] as [RegExp, string]]
                  : []),
                ...(material.scheduleDate
                  ? [[/^(ngay day|thoi gian thuc hien)$/, material.scheduleDate] as [RegExp, string]]
                  : []),
              ];
              for (const [rx, val] of valueMap) {
                if (rx.test(labelNorm) && val) {
                  const targetP = tcs[ci + 1].getElementsByTagName("w:p")[0];
                  if (targetP) {
                    setWParagraphTextPreservingStyle(xmlDoc, targetP, val);
                    totalMatches++;
                  }
                  break;
                }
              }
            }
          }
        }
      }
    }
  }

  // 3B. Match exact template headings in order and fill their slots in-place
  const headingAnchors: Array<{ nodeIndex: number; block: TemplateAlignedBlock }> = [];
  let searchFrom = 0;

  const resolvedBlocks = fillPlaceholdersInBlocks(blocks, material);
  for (const block of resolvedBlocks) {
    const bNorm = normalizeTemplateHeading(block.heading || "");
    if (bNorm.length < 3) continue;
    for (let i = searchFrom; i < bodyNodes.length; i++) {
      const node = bodyNodes[i];
      if (node.tagName !== "w:p" || paragraphHasMedia(node)) continue;
      const pText = readWParagraphText(node);
      if (!pText || pText.length > 160) continue;
      const pNorm = normalizeTemplateHeading(pText);
      if (
        pNorm === bNorm ||
        (bNorm.length >= 6 && (pNorm.includes(bNorm) || bNorm.includes(pNorm)))
      ) {
        headingAnchors.push({ nodeIndex: i, block });
        searchFrom = i + 1;
        break;
      }
    }
  }

  // Apply replacements from bottom to top so node indices remain stable
  for (let a = headingAnchors.length - 1; a >= 0; a--) {
    const { nodeIndex, block } = headingAnchors[a];
    const nextNodeIndex =
      a + 1 < headingAnchors.length
        ? headingAnchors[a + 1].nodeIndex
        : bodyNodes.length;
    const headingNode = bodyNodes[nodeIndex];
    const sliceNodes = bodyNodes.slice(nodeIndex + 1, nextNodeIndex);

    // Fill existing table inside this section if present
    let filledTable = false;
    if (block.tableRows && block.tableRows.length > 0) {
      const tblNode = sliceNodes.find((n) => n.tagName === "w:tbl");
      if (tblNode) {
        const directRows = Array.from(tblNode.childNodes).filter(
          (n) => n.nodeType === 1 && (n as Element).tagName === "w:tr"
        ) as Element[];
        const sampleCols = directRows[1]
          ? Array.from(directRows[1].childNodes).filter(
              (n) => n.nodeType === 1 && (n as Element).tagName === "w:tc"
            ).length
          : 0;
        const blockCols = block.tableRows[0]?.length || 0;
        // Chỉ mở rộng nhiều dòng bảng khi là bảng dữ liệu (1 dòng mẫu + khớp số cột) hoặc chưa được điền từng ô ở Bước 2
        const shouldExpandDataTable =
          !filledTables.has(tblNode) ||
          (directRows.length <= 2 && block.tableRows.length >= 2 && sampleCols === blockCols);
        if (shouldExpandDataTable) {
          filledTable = fillExistingTableRowsPreservingStyle(
            xmlDoc,
            tblNode,
            block.tableRows
          );
          if (filledTable) totalMatches++;
        }
      }
    }

    // Fill text lines strictly under the untouched heading node using cloned template style
    const lines = getBlockLinesForInPlaceFill(block, material);
    if (lines.length > 0) {
      const plainTextParas = sliceNodes.filter(
        (n) => n.tagName === "w:p" && !paragraphHasMedia(n)
      );
      const alreadyFilledViaPlaceholders = plainTextParas.some((p) =>
        filledParagraphs.has(p)
      );
      const filledCharsInSection = plainTextParas
        .map((p) => readWParagraphText(p).length)
        .reduce((a, b) => a + b, 0);
      const needsRichContentExpansion =
        shouldExpandContentBlock(block, material) && filledCharsInSection < 350;

      // Giữ nguyên các đoạn văn mẫu đã được điền chính xác theo từng [...] ở Bước 2 (giữ trọn nhãn con & định dạng gốc!)
      if (!alreadyFilledViaPlaceholders || needsRichContentExpansion) {
        const styleTemplate = plainTextParas[0] || null;
        const insertAfterAnchor = headingNode;

        // Remove only plain text placeholder paragraphs inside this section (keep tables & media intact!)
        for (const oldP of plainTextParas) {
          oldP.parentNode?.removeChild(oldP);
        }

        let cursor: Node = insertAfterAnchor;
        for (const item of lines) {
          const newP = createStyledParagraph(
            xmlDoc,
            styleTemplate,
            item.text,
            item.boldPrefix
          );
          if (cursor.nextSibling) {
            body.insertBefore(newP, cursor.nextSibling);
          } else {
            body.appendChild(newP);
          }
          cursor = newP;
        }
        totalMatches++;
      }
    }
  }

  origZip.file("word/document.xml", serializer.serializeToString(xmlDoc));
  const blob = await origZip.generateAsync({ type: "blob" });
  return { blob, matchedCount: totalMatches };
}

export async function buildLessonDocxBlob(
  material: DigitalMaterial,
  templateData?: VutechTemplateData | null
): Promise<Blob> {
  const useUploadedTemplate =
    Boolean(material.usedUploadedTemplate) || templateData?.source === "upload";

  // 1. Ưu tiên tuyệt đối: Nhân bản file mẫu .docx gốc và điền IN-PLACE giữ nguyên 100% cấu trúc, header/footer, banner, font, bảng biểu
  if (useUploadedTemplate && templateData?.originalDocxBase64) {
    try {
      const res = await fillUploadedDocxTemplateInPlace(
        templateData.originalDocxBase64,
        material
      );
      if (res.matchedCount > 0) {
        return res.blob;
      }
    } catch {
      // Fallback to structured template blocks below
    }
  }

  const docx = await import("docx");
  const {
    AlignmentType,
    Document,
    Packer,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = docx;
  const { BORDER_NONE, makeCell, makeSectionTitle, makeBodyParagraph } =
    createDocxHelpers(docx);

  // 2. Nếu có templateAlignedBlocks từ file mẫu đã tải lên (giữ nguyên cấu trúc file mẫu)
  if (
    useUploadedTemplate &&
    material.templateAlignedBlocks &&
    material.templateAlignedBlocks.length > 0
  ) {
    const alignedDoc = new Document({
      sections: [
        {
          children: buildTemplateBlocksChildren(
            material.templateAlignedBlocks,
            material,
            docx
          ),
        },
      ],
    });
    const generatedBlob = await Packer.toBlob(alignedDoc);

    if (templateData?.originalDocxBase64) {
      try {
        const splicedBlob = await spliceGeneratedBodyIntoOriginalDocx(
          templateData.originalDocxBase64,
          generatedBlob
        );
        return splicedBlob;
      } catch {
        // Fallback to clean generatedBlob
      }
    }

    return generatedBlob;
  }
  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            borders: BORDER_NONE,
            width: { size: 52, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH",
                    bold: true,
                    size: 20,
                    color: "1E3A8A",
                    font: "Times New Roman",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: material.faculty.toUpperCase(),
                    bold: true,
                    size: 20,
                    color: "0F172A",
                    font: "Times New Roman",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "VUTECH — vutech.edu.vn",
                    italics: true,
                    size: 18,
                    color: "475569",
                    font: "Times New Roman",
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            borders: BORDER_NONE,
            width: { size: 48, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
                    bold: true,
                    size: 20,
                    color: "0F172A",
                    font: "Times New Roman",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "Độc lập - Tự do - Hạnh phúc",
                    bold: true,
                    size: 20,
                    color: "0F172A",
                    font: "Times New Roman",
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const infoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell("Học phần", true, true),
          makeCell(`${material.courseCode} — ${material.courseName}`),
          makeCell("Số tín chỉ", true, true),
          makeCell(`${material.credits} TC`),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Tên bài / Chương", true, true),
          makeCell(material.lessonTitle),
          makeCell("Phiên bản & Rubric", true, true),
          makeCell(
            `v${material.version} · ${material.rubric.totalScore}/${material.rubric.maxScore} (${
              material.rubric.passed ? "Đạt chuẩn" : "Cần bổ sung"
            })`
          ),
        ],
      }),
    ],
  });

  const mappingTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell("Mã CLO", true, true),
          makeCell("Mô tả CLO", true, true),
          makeCell("Ánh xạ PLO", true, true),
          makeCell("Mức Bloom", true, true),
          makeCell("Mức độ đóng góp", true, true),
        ],
      }),
      ...material.mappings.map(
        (m) =>
          new TableRow({
            children: [
              makeCell(m.cloCode, true),
              makeCell(m.cloDescription),
              makeCell(m.ploCodes),
              makeCell(m.bloomLevel),
              makeCell(m.contributionNote),
            ],
          })
      ),
    ],
  });

  const pacingTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell("Giai đoạn", true, true),
          makeCell("Thời lượng", true, true),
          makeCell("Nội dung trọng tâm", true, true),
          makeCell("Hoạt động sư phạm", true, true),
          makeCell("Nhịp Video 3–7'", true, true),
        ],
      }),
      ...material.pacing.map(
        (p) =>
          new TableRow({
            children: [
              makeCell(p.phase, true),
              makeCell(p.durationMinutes),
              makeCell(p.topic),
              makeCell(p.pedagogicalActivity),
              makeCell(p.microVideoBeat),
            ],
          })
      ),
    ],
  });

  const contentParagraphs: Paragraph[] = buildLessonSectionsNodes(material, docx);

  const assessmentParagraphs: Paragraph[] = [
    makeBodyParagraph(
      material.assessments.warmupQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n"),
      "A. Câu hỏi khởi động đầu giờ:"
    ),
    makeBodyParagraph(
      material.assessments.midLessonQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n"),
      "B. Câu hỏi kiểm tra nhanh giữa giờ:"
    ),
  ];

  material.assessments.mcqQuestions.forEach((mcq, idx) => {
    assessmentParagraphs.push(
      makeBodyParagraph(
        `${mcq.question} (${mcq.cloCode})\n` +
          mcq.options.map((opt, oi) => `   ${String.fromCharCode(65 + oi)}. ${opt}`).join("\n") +
          `\n   Đáp án đúng: ${String.fromCharCode(65 + mcq.correctIndex)} — ${mcq.explanation}`,
        `Câu trắc nghiệm ${idx + 1}:`
      )
    );
  });

  material.assessments.essayQuestions.forEach((eq, idx) => {
    assessmentParagraphs.push(
      makeBodyParagraph(
        `${eq.prompt} (${eq.cloCode})\n   Hướng dẫn chấm: ${eq.gradingGuide}`,
        `Câu tự luận / vận dụng ${idx + 1}:`
      )
    );
  });

  const rubricTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell("Tiêu chí Rubric VUTECH", true, true),
          makeCell("Điểm", true, true),
          makeCell("Nhận xét thẩm định", true, true),
        ],
      }),
      ...material.rubric.criteria.map(
        (c) =>
          new TableRow({
            children: [
              makeCell(c.name, true),
              makeCell(`${c.score}/${c.maxScore}`),
              makeCell(c.comment),
            ],
          })
      ),
    ],
  });

  const doc = new Document({
    sections: [
      {
        children: [
          headerTable,
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 240, after: 180 },
            children: [
              new TextRun({
                text: `BÀI GIẢNG CHUẨN ĐẦU RA: ${material.lessonTitle.toUpperCase()}`,
                bold: true,
                size: 28,
                color: "1E3A8A",
                font: "Times New Roman",
              }),
            ],
          }),
          infoTable,
          makeSectionTitle("I. MỤC TIÊU BÀI HỌC THEO THANG BLOOM"),
          ...material.lessonObjectives.map((obj, idx) =>
            makeBodyParagraph(`${idx + 1}. ${obj}`)
          ),
          makeSectionTitle("II. BẢNG ÁNH XẠ CLO – PLO"),
          mappingTable,
          makeSectionTitle("III. TIẾN TRÌNH LÊN LỚP PHÂN NHỊP (15–20 PHÚT / NHỊP)"),
          pacingTable,
          makeSectionTitle("IV. NỘI DUNG CHI TIẾT BÀI GIẢNG"),
          ...contentParagraphs,
          makeSectionTitle("V. HỆ THỐNG CÂU HỎI LƯỢNG GIÁ"),
          ...assessmentParagraphs,
          makeSectionTitle(
            `VI. KẾT QUẢ THẨM ĐỊNH CHẤT LƯỢNG (${material.rubric.totalScore}/${material.rubric.maxScore})`
          ),
          rubricTable,
          makeSectionTitle("VII. TÀI LIỆU THAM KHẢO"),
          ...material.references.map((ref, idx) => makeBodyParagraph(`${idx + 1}. ${ref}`)),
        ],
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function exportLessonToDocx(
  material: DigitalMaterial,
  templateData?: VutechTemplateData | null,
  customFileName?: string
): Promise<void> {
  const outputFileName =
    customFileName || `${sanitizeLessonDocxName(material.lessonTitle)}.docx`;
  const blob = await buildLessonDocxBlob(material, templateData);
  triggerDownload(blob, outputFileName);
}

export async function exportSlidesToPptx(
  material: DigitalMaterial,
  slides: SlideItem[],
  customFileName?: string
): Promise<void> {
  const { exportGraphicSlidesToPptx } = await import("./slideDeckExporter");
  await exportGraphicSlidesToPptx(
    material,
    slides,
    customFileName,
    material.slideTheme || "vutech_navy"
  );
}

export function exportAudioScriptToText(
  material: DigitalMaterial,
  scriptText: string,
  customFileName?: string
): void {
  const blob = new Blob([scriptText.trim() + "\n"], {
    type: "text/plain;charset=utf-8",
  });
  triggerDownload(
    blob,
    customFileName ||
      `${slugifyVietnamese(material.courseCode)}-${slugifyVietnamese(material.lessonTitle)}-audio-script.txt`
  );
}

export function exportVideoScriptToText(
  material: DigitalMaterial,
  scenes: VideoSceneItem[]
): void {
  const header = [
    "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH (VUTECH)",
    `KỊCH BẢN VIDEO VI MÔ (3–7 PHÚT · CẤU TRÚC 3C)`,
    `Học phần: ${material.courseCode} — ${material.courseName}`,
    `Bài giảng: ${material.lessonTitle} (Phiên bản v${material.version})`,
    "=".repeat(80),
    "",
  ].join("\n");

  const body = scenes
    .map(
      (sc) =>
        `CẢNH ${sc.sceneNumber} | Module: ${sc.videoModuleTitle} | Giai đoạn 3C: ${sc.stage3C} | Thời lượng: ${sc.duration}\n` +
        `- Nội dung hiển thị trên màn hình: ${sc.onScreenText}\n` +
        `- Lời bình (Voiceover): ${sc.voiceover}\n` +
        `- Prompt tạo hình ảnh minh họa (Text): ${sc.imagePrompt}\n` +
        "-".repeat(72)
    )
    .join("\n");

  const blob = new Blob([`${header}${body}`], {
    type: "text/plain;charset=utf-8",
  });
  triggerDownload(
    blob,
    `${slugifyVietnamese(material.courseCode)}-${slugifyVietnamese(material.lessonTitle)}-video-3c-v${material.version}.txt`
  );
}

export function exportLessonToMarkdown(material: DigitalMaterial): void {
  const versionStr =
    material.versionLabel || `v${Math.max(1, material.version || 1)}.0`;
  const clean = (t: string) => stripTemplateMarkers(t || "");

  const lines: string[] = [
    `# ${clean(material.lessonTitle)}`,
    "",
    `- **Học phần:** ${material.courseCode} — ${material.courseName} (${material.credits} TC · ${material.faculty})`,
    `- **Phiên bản:** ${versionStr}`,
    `- **Trạng thái:** ${
      material.status === "Approved"
        ? "Đã duyệt"
        : material.status === "In Review"
          ? "Đang duyệt"
          : "Bản nháp"
    }`,
  ];

  if (material.scheduleDate) {
    lines.push(
      `- **Lịch dạy:** Buổi ${material.sessionNumber || ""} (${material.scheduleDayLabel || ""} ${material.scheduleDate}) · ${material.periods || ""}`
    );
  }
  if (material.usedPrimaryDocs?.length) {
    lines.push(`- **Tài liệu chính:** ${material.usedPrimaryDocs.join(", ")}`);
  }
  if (material.usedReferenceDocs?.length) {
    lines.push(`- **Tài liệu tham khảo:** ${material.usedReferenceDocs.join(", ")}`);
  }

  lines.push("", "## I. Mục tiêu bài học (CLO / Bloom)", "");
  (material.lessonObjectives || []).forEach((obj, i) => {
    lines.push(`${i + 1}. ${clean(obj)}`);
  });

  if (material.mappings?.length) {
    lines.push(
      "",
      "## II. Ánh xạ CLO – PLO",
      "",
      "| Mã CLO | Mô tả CLO | Ánh xạ PLO | Mức Bloom | Đóng góp |",
      "| --- | --- | --- | --- | --- |",
      ...material.mappings.map(
        (m) =>
          `| ${m.cloCode} | ${clean(m.cloDescription)} | ${m.ploCodes} | ${m.bloomLevel} | ${clean(m.contributionNote)} |`
      )
    );
  }

  lines.push("", "## III. Nội dung chi tiết bài giảng", "");
  (material.lessonSections || []).forEach((sec, idx) => {
    lines.push(
      `### ${idx + 1}. ${clean(sec.heading)}${
        sec.durationMinutes ? ` (${sec.durationMinutes})` : ""
      }`,
      "",
      clean(sec.content)
    );
    if (sec.examples?.trim()) {
      lines.push("", "**Ví dụ minh họa:**", "", clean(sec.examples));
    }
    if (sec.keyTakeaways?.length) {
      lines.push("", "**Kiến thức – Kỹ năng – Thái độ cần đạt (CLO):**");
      sec.keyTakeaways.forEach((tk) => lines.push(`- ${clean(tk)}`));
    }
    if (sec.slideContent?.trim()) {
      lines.push("", "**Nội dung Slide:**", "", clean(sec.slideContent));
    }
    if (sec.speakerNotes?.trim()) {
      lines.push("", "**Ghi chú giảng viên:**", "", clean(sec.speakerNotes));
    }
    lines.push("");
  });

  if (material.assessments) {
    lines.push("## IV. Câu hỏi lượng giá", "");
    if (material.assessments.warmupQuestions?.length) {
      lines.push("**Khởi động đầu giờ:**");
      material.assessments.warmupQuestions.forEach((q, i) =>
        lines.push(`${i + 1}. ${clean(q)}`)
      );
      lines.push("");
    }
    if (material.assessments.midLessonQuestions?.length) {
      lines.push("**Kiểm tra nhanh giữa giờ:**");
      material.assessments.midLessonQuestions.forEach((q, i) =>
        lines.push(`${i + 1}. ${clean(q)}`)
      );
      lines.push("");
    }
    if (material.assessments.mcqQuestions?.length) {
      lines.push("**Trắc nghiệm:**");
      material.assessments.mcqQuestions.forEach((q, i) => {
        lines.push(`${i + 1}. ${clean(q.question)} (${q.cloCode})`);
        q.options.forEach((opt, oi) =>
          lines.push(`   - ${String.fromCharCode(65 + oi)}. ${clean(opt)}`)
        );
        lines.push(
          `   - *Đáp án:* ${String.fromCharCode(65 + q.correctIndex)} — ${clean(q.explanation)}`
        );
      });
      lines.push("");
    }
    if (material.assessments.essayQuestions?.length) {
      lines.push("**Tự luận / Vận dụng:**");
      material.assessments.essayQuestions.forEach((eq, i) => {
        lines.push(
          `${i + 1}. ${clean(eq.prompt)} (${eq.cloCode})`,
          `   - *Hướng dẫn chấm:* ${clean(eq.gradingGuide)}`
        );
      });
      lines.push("");
    }
  }

  if (material.references?.length) {
    lines.push("## V. Tài liệu tham khảo", "");
    material.references.forEach((r, i) => lines.push(`${i + 1}. ${clean(r)}`));
  }

  const blob = new Blob([lines.join("\n").trim() + "\n"], {
    type: "text/markdown;charset=utf-8",
  });
  triggerDownload(
    blob,
    `${sanitizeLessonDocxName(material.lessonTitle)}-${versionStr}.md`
  );
}

