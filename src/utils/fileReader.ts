let pdfWorkerConfigured = false;

export async function extractTextFromUploadedFile(file: File): Promise<string> {
  const nameLower = file.name.toLowerCase();

  if (
    nameLower.endsWith(".txt") ||
    nameLower.endsWith(".md") ||
    nameLower.endsWith(".csv") ||
    file.type.startsWith("text/")
  ) {
    const content = (await file.text()).trim();
    if (!content) {
      throw new Error(`Tệp "${file.name}" không có nội dung văn bản.`);
    }
    return content;
  }

  if (nameLower.endsWith(".docx")) {
    const { default: mammoth } = await import("mammoth");
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    const text = (result.value || "").trim();
    if (!text) {
      throw new Error(
        `Không trích xuất được văn bản từ tệp Word "${file.name}". Vui lòng kiểm tra tệp có phải định dạng .docx hợp lệ không.`
      );
    }
    return text;
  }

  if (nameLower.endsWith(".pdf")) {
    const pdfjsLib = await import("pdfjs-dist");
    if (!pdfWorkerConfigured) {
      try {
        pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url
        ).toString();
        pdfWorkerConfigured = true;
      } catch {
        // Fallback if worker URL cannot be resolved in current bundler
      }
    }

    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
    const pdf = await loadingTask.promise;
    const pages: string[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageLines = textContent.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (pageLines) {
        pages.push(`--- Trang ${pageNum} ---\n${pageLines}`);
      }
    }

    const fullText = pages.join("\n\n").trim();
    if (!fullText) {
      throw new Error(
        `Tệp PDF "${file.name}" không chứa lớp văn bản (có thể là PDF dạng ảnh scan). Thầy/Cô vui lòng dùng tệp PDF có chữ hoặc dán nội dung trực tiếp.`
      );
    }
    return fullText;
  }

  throw new Error(
    `Định dạng tệp "${file.name}" chưa được hỗ trợ. Hệ thống hỗ trợ .pdf, .docx và .txt.`
  );
}
