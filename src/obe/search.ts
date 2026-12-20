import type { LearningResource, ResourceChunk } from "./types";

function normalizeVietnameseForSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text: string): string[] {
  return normalizeVietnameseForSearch(text)
    .split(" ")
    .filter((w) => w.length >= 2);
}

/**
 * Chia văn bản tài liệu thành các đoạn (chunk) theo cấu trúc trang/chương/mục,
 * giữ nguyên locator để trích dẫn truy xuất nguồn chính xác (M05).
 */
export function buildResourceChunks(
  resourceId: string,
  fileName: string,
  rawText: string,
  maxChunkChars = 1100
): ResourceChunk[] {
  const clean = rawText.replace(/\r\n/g, "\n").trim();
  if (!clean) return [];

  const sections: Array<{ heading: string; pageOrSection: string; text: string }> = [];
  const lines = clean.split("\n");

  let currentHeading = "Nội dung chung";
  let currentPage = "Mục 1";
  let buffer: string[] = [];

  const flush = () => {
    const body = buffer.join("\n").trim();
    if (!body) return;
    if (body.length <= maxChunkChars) {
      sections.push({
        heading: currentHeading,
        pageOrSection: currentPage,
        text: body,
      });
    } else {
      const paragraphs = body.split(/\n{2,}/);
      let piece = "";
      let partIdx = 1;
      for (const para of paragraphs) {
        if ((piece + "\n\n" + para).length > maxChunkChars && piece) {
          sections.push({
            heading: currentHeading,
            pageOrSection: `${currentPage} (đoạn ${partIdx})`,
            text: piece.trim(),
          });
          partIdx += 1;
          piece = para;
        } else {
          piece = piece ? `${piece}\n\n${para}` : para;
        }
      }
      if (piece.trim()) {
        sections.push({
          heading: currentHeading,
          pageOrSection: partIdx > 1 ? `${currentPage} (đoạn ${partIdx})` : currentPage,
          text: piece.trim(),
        });
      }
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const pageMatch = trimmed.match(/^---\s*(Trang\s+\d+|Slide\s+\d+|Sheet\s+[^-]+)\s*---$/i);
    if (pageMatch) {
      flush();
      currentPage = pageMatch[1].trim();
      continue;
    }

    const headingMatch = trimmed.match(
      /^(Chương\s+\d+[^.\n]*|Bài\s+\d+[^.\n]*|Phần\s+[IVX0-9]+[^.\n]*|#{1,3}\s+.+|\d+\.\d*\s+[A-ZÀ-Ỹ].{3,80})$/i
    );
    if (headingMatch && trimmed.length <= 120) {
      flush();
      currentHeading = trimmed.replace(/^#+\s*/, "");
      continue;
    }

    buffer.push(line);
  }
  flush();

  return sections.map((sec, idx) => ({
    id: `chunk_${resourceId}_${idx + 1}`,
    resourceId,
    heading: sec.heading,
    pageOrSection: sec.pageOrSection,
    sourceLocator: `${fileName} | ${sec.pageOrSection} | ${sec.heading}`,
    text: sec.text,
  }));
}

export interface ChunkSearchResult {
  chunk: ResourceChunk;
  resource: LearningResource;
  score: number;
}

/**
 * Tìm kiếm văn bản có xếp hạng (BM25-lite) hoàn toàn cục bộ, 0 chi phí API,
 * chỉ tìm trong danh sách tài liệu được cấp quyền & phạm vi giảng viên chọn (M05).
 */
export function searchAuthorizedChunks({
  query,
  allowedResources,
  allChunks,
  topK = 8,
}: {
  query: string;
  allowedResources: LearningResource[];
  allChunks: ResourceChunk[];
  topK?: number;
}): ChunkSearchResult[] {
  const resourceMap = new Map(
    allowedResources
      .filter((r) => !r.deletedAt)
      .map((r) => [r.id, r])
  );
  const scopedChunks = allChunks.filter((c) => resourceMap.has(c.resourceId));
  if (scopedChunks.length === 0) return [];

  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return scopedChunks.slice(0, topK).map((chunk) => ({
      chunk,
      resource: resourceMap.get(chunk.resourceId)!,
      score: 1,
    }));
  }

  const df = new Map<string, number>();
  const docTokensList = scopedChunks.map((ch) => {
    const tokens = tokenize(`${ch.heading} ${ch.pageOrSection} ${ch.text}`);
    const unique = new Set(tokens);
    for (const t of unique) {
      df.set(t, (df.get(t) || 0) + 1);
    }
    return tokens;
  });

  const N = scopedChunks.length;
  const avgLen =
    docTokensList.reduce((sum, arr) => sum + arr.length, 0) / Math.max(1, N);
  const k1 = 1.2;
  const b = 0.75;

  const scored: ChunkSearchResult[] = [];
  for (let i = 0; i < scopedChunks.length; i++) {
    const docTokens = docTokensList[i];
    const freq = new Map<string, number>();
    for (const t of docTokens) {
      freq.set(t, (freq.get(t) || 0) + 1);
    }

    let score = 0;
    for (const qt of queryTokens) {
      const tf = freq.get(qt) || 0;
      if (tf === 0) continue;
      const docFreq = df.get(qt) || 1;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      score += (idf * (tf * (k1 + 1))) / (tf + k1 * (1 - b + (b * docTokens.length) / avgLen));
    }

    if (score > 0) {
      scored.push({
        chunk: scopedChunks[i],
        resource: resourceMap.get(scopedChunks[i].resourceId)!,
        score,
      });
    }
  }

  scored.sort((a, bItem) => bItem.score - a.score);
  return scored.slice(0, topK);
}
