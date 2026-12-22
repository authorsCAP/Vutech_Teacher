import type {
  CourseItem,
  CourseSchedule,
  CourseScheduleType,
  PracticeSessionSlot,
  ScheduleDayOfWeek,
  ScheduleRow,
  ScheduleTemplateData,
  ScheduleTemplateFieldRole,
  SyllabusLessonItem,
} from "../types/vutech";
import {
  buildHolidayMapForRange,
  countPeriodsFromString,
  formatDDMMYYYY,
  getDayLabel,
  getJsDay,
  parseDDMMYYYY,
  summarizeRangeHolidays,
  toDateObj,
} from "./vietnameseCalendar";

export const ROLE_LABELS: Record<ScheduleTemplateFieldRole, string> = {
  order: "STT / Buổi",
  week: "Tuần",
  date: "Thời gian thực hiện / Ngày dạy (DD/MM/YYYY)",
  day: "Thứ",
  periods: "Tiết dạy / Ca học",
  periodCount: "Số tiết",
  duration: "Thời lượng (Số giờ)",
  room: "Phòng học",
  lecturer: "Giảng viên",
  content: "Nội dung giảng dạy (Tầng 2)",
  notes: "Ghi chú",
  none: "Giữ trống",
};

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function normalizeColText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function inferColumnRole(colName: string): ScheduleTemplateFieldRole {
  const n = normalizeColText(colName);
  if (!n) return "none";
  if (
    /^(stt|tt|buoi|buoi hoc|lan|so tt|so thu tu)\b/.test(n) ||
    n.includes("buoi thu")
  ) {
    return "order";
  }
  if (n.includes("tuan")) return "week";
  if (
    n.includes("noi dung") ||
    n.includes("ten bai") ||
    n.includes("chuong") ||
    n.includes("chu de") ||
    n.includes("bai giang") ||
    n.includes("bai hoc")
  ) {
    return "content";
  }
  if (
    n.includes("thoi luong") ||
    n.includes("so gio") ||
    n.includes("tong gio") ||
    n.includes("tong so gio") ||
    n.includes("tong so") ||
    n.includes("gio hoc")
  ) {
    return "duration";
  }
  if (n.includes("so tiet")) return "periodCount";
  if (
    n.includes("thoi gian thuc hien") ||
    n.includes("thoi gian day") ||
    n.includes("thoi gian len lop") ||
    n.includes("ngay thuc hien") ||
    n.includes("ngay day") ||
    n.includes("lich hoc") ||
    n.includes("lich day") ||
    n.includes("ngay")
  ) {
    return "date";
  }
  if (n.includes("tiet") || n.includes("ca hoc") || n.includes("thoi gian hoc")) {
    return "periods";
  }
  if (n.includes("thoi gian")) return "date";
  if (n === "thu" || n.includes("thu trong tuan") || n.includes("thu day")) return "day";
  if (n.includes("phong") || n.includes("dia diem") || n.includes("giang duong")) {
    return "room";
  }
  if (
    n.includes("giang vien") ||
    n.includes("giao vien") ||
    /\bgv\b/.test(n) ||
    n.includes("nguoi day")
  ) {
    return "lecturer";
  }
  if (n.includes("ghi chu") || n.includes("luu y") || n.includes("nhan xet")) {
    return "notes";
  }
  return "none";
}

function assignColumnRoles(columns: string[]): ScheduleTemplateFieldRole[] {
  const roles = columns.map(inferColumnRole);
  // Ensure at least one content column if clearly recognizable failed
  if (!roles.includes("content")) {
    let bestIdx = -1;
    let bestScore = -1;
    columns.forEach((c, idx) => {
      if (roles[idx] !== "none") return;
      const n = normalizeColText(c);
      if (n.includes("bai") || n.includes("muc") || n.includes("hoc")) {
        if (c.length > bestScore) {
          bestScore = c.length;
          bestIdx = idx;
        }
      }
    });
    if (bestIdx !== -1) roles[bestIdx] = "content";
  }
  return roles;
}

function scoreHeaderRow(cells: string[]): number {
  const nonEmpty = cells.filter((c) => c.trim().length > 0);
  if (nonEmpty.length < 2) return -1;
  let score = nonEmpty.length;
  for (const c of nonEmpty) {
    if (inferColumnRole(c) !== "none") score += 3;
  }
  return score;
}

export async function parseScheduleTemplateFile(
  file: File
): Promise<ScheduleTemplateData> {
  const nameLower = file.name.toLowerCase();
  const arrayBuffer = await file.arrayBuffer();
  const originalFileBase64 = arrayBufferToBase64(arrayBuffer);

  if (nameLower.endsWith(".docx")) {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(arrayBuffer);
    const docXmlFile = zip.file("word/document.xml");
    if (!docXmlFile) {
      throw new Error(`Tệp Word "${file.name}" thiếu word/document.xml hợp lệ.`);
    }
    const xmlDoc = new DOMParser().parseFromString(
      await docXmlFile.async("string"),
      "application/xml"
    );
    const body = xmlDoc.getElementsByTagName("w:body")[0];
    if (!body) throw new Error(`Không đọc được nội dung tệp "${file.name}".`);

    const readP = (p: Element): string =>
      Array.from(p.getElementsByTagName("w:t"))
        .map((t) => t.textContent || "")
        .join("")
        .replace(/\s+/g, " ")
        .trim();

    const readTableMatrix = (tbl: Element): string[][] => {
      const trs = Array.from(tbl.childNodes).filter(
        (n) => n.nodeType === 1 && (n as Element).tagName === "w:tr"
      ) as Element[];
      return trs.map((tr) => {
        const tcs = Array.from(tr.childNodes).filter(
          (n) => n.nodeType === 1 && (n as Element).tagName === "w:tc"
        ) as Element[];
        return tcs.map((tc) =>
          Array.from(tc.getElementsByTagName("w:p"))
            .map(readP)
            .filter(Boolean)
            .join(" ")
            .trim()
        );
      });
    };

    const tables = Array.from(body.childNodes).filter(
      (n) => n.nodeType === 1 && (n as Element).tagName === "w:tbl"
    ) as Element[];

    if (tables.length === 0) {
      throw new Error(
        `Không tìm thấy bảng lịch trình trong tệp Word "${file.name}". Vui lòng sử dụng mẫu có bảng biểu.`
      );
    }

    // Pick the table most likely to be the schedule table (highest column count & matching header keywords)
    let bestTableIdx = 0;
    let bestTableScore = -1;
    let bestHeaderRowIdx = 0;
    let bestColumns: string[] = [];

    tables.forEach((tbl, tIdx) => {
      const matrix = readTableMatrix(tbl);
      const scanLimit = Math.min(matrix.length, 4);
      for (let r = 0; r < scanLimit; r++) {
        const sc = scoreHeaderRow(matrix[r]);
        if (sc > bestTableScore) {
          bestTableScore = sc;
          bestTableIdx = tIdx;
          bestHeaderRowIdx = r;
          bestColumns = matrix[r].map((c, ci) => c.trim() || `Cột ${ci + 1}`);
        }
      }
    });

    if (bestColumns.length < 2) {
      throw new Error(
        `Bảng trong "${file.name}" không có đủ tiêu đề cột hợp lệ.`
      );
    }

    const preambleLines: string[] = [];
    for (const node of Array.from(body.childNodes)) {
      if (node.nodeType !== 1) continue;
      const el = node as Element;
      if (el === tables[bestTableIdx]) break;
      if (el.tagName === "w:p") {
        const txt = readP(el);
        if (txt) preambleLines.push(txt);
      }
    }

    return {
      fileName: file.name,
      fileType: "docx",
      originalFileBase64,
      tableIndex: bestTableIdx,
      headerRowIndex: bestHeaderRowIdx,
      preambleLines,
      columns: bestColumns,
      columnRoles: assignColumnRoles(bestColumns),
      uploadedAt: Date.now(),
    };
  }

  if (nameLower.endsWith(".xlsx") || nameLower.endsWith(".xls")) {
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(new Uint8Array(arrayBuffer), { type: "array" });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error(`Tệp Excel "${file.name}" không có sheet dữ liệu.`);
    }
    const sheet = workbook.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: "",
      blankrows: false,
    });
    if (rows.length === 0) {
      throw new Error(`Sheet "${firstSheetName}" trong "${file.name}" đang trống.`);
    }

    let bestHeaderIdx = 0;
    let bestScore = -1;
    const scanLimit = Math.min(rows.length, 15);
    for (let r = 0; r < scanLimit; r++) {
      const cells = (rows[r] as unknown[]).map((v) => String(v ?? "").trim());
      const sc = scoreHeaderRow(cells);
      if (sc > bestScore) {
        bestScore = sc;
        bestHeaderIdx = r;
      }
    }

    const headerCells = (rows[bestHeaderIdx] as unknown[]).map((v) =>
      String(v ?? "").trim()
    );
    // Trim only trailing completely empty columns
    let lastNonEmpty = headerCells.length - 1;
    while (lastNonEmpty > 0 && !headerCells[lastNonEmpty]) {
      lastNonEmpty--;
    }
    const columns = headerCells
      .slice(0, lastNonEmpty + 1)
      .map((c, ci) => c || `Cột ${ci + 1}`);

    const preambleLines = rows
      .slice(0, bestHeaderIdx)
      .map((r) =>
        (r as unknown[])
          .map((v) => String(v ?? "").trim())
          .filter(Boolean)
          .join(" | ")
      )
      .filter(Boolean);

    return {
      fileName: file.name,
      fileType: "xlsx",
      originalFileBase64,
      sheetName: firstSheetName,
      headerRowIndex: bestHeaderIdx,
      preambleLines,
      columns,
      columnRoles: assignColumnRoles(columns),
      uploadedAt: Date.now(),
    };
  }

  if (nameLower.endsWith(".csv") || nameLower.endsWith(".txt") || nameLower.endsWith(".md")) {
    const raw = (await file.text()).trim();
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      throw new Error(`Tệp "${file.name}" không có nội dung.`);
    }

    const splitLine = (line: string): string[] => {
      if (line.includes("|")) {
        return line
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((s) => s.trim());
      }
      if (line.includes("\t")) {
        return line.split("\t").map((s) => s.trim());
      }
      return line.split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
    };

    let bestHeaderIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < Math.min(lines.length, 10); i++) {
      const cells = splitLine(lines[i]);
      const sc = scoreHeaderRow(cells);
      if (sc > bestScore) {
        bestScore = sc;
        bestHeaderIdx = i;
      }
    }
    const columns = splitLine(lines[bestHeaderIdx]).map(
      (c, ci) => c || `Cột ${ci + 1}`
    );

    if (columns.length < 2) {
      throw new Error(
        `Tệp "${file.name}" cần chứa bảng gồm ít nhất 2 cột (phân tách bằng dấu phẩy, tab hoặc "|").`
      );
    }

    return {
      fileName: file.name,
      fileType: nameLower.endsWith(".csv") ? "csv" : "txt",
      headerRowIndex: bestHeaderIdx,
      preambleLines: lines.slice(0, bestHeaderIdx),
      columns,
      columnRoles: assignColumnRoles(columns),
      uploadedAt: Date.now(),
    };
  }

  throw new Error(
    `Định dạng "${file.name}" chưa được hỗ trợ cho mẫu lịch trình. Vui lòng chọn tệp .docx, .xlsx, .csv hoặc .txt.`
  );
}

export const PRACTICE_SESSION_PRESETS: Record<
  PracticeSessionSlot,
  { label: string; shortLabel: string; defaultPeriodsText: string; periodCount: number; hours: number }
> = {
  morning: {
    label: "Sáng (4 tiết · 4 giờ)",
    shortLabel: "Sáng",
    defaultPeriodsText: "Sáng (Tiết 1–4 · 4 giờ)",
    periodCount: 4,
    hours: 4,
  },
  afternoon: {
    label: "Chiều (4 tiết · 4 giờ)",
    shortLabel: "Chiều",
    defaultPeriodsText: "Chiều (Tiết 5–8 · 4 giờ)",
    periodCount: 4,
    hours: 4,
  },
  evening: {
    label: "Tối (4 tiết · 4 giờ)",
    shortLabel: "Tối",
    defaultPeriodsText: "Tối (Tiết 9–12 · 4 giờ)",
    periodCount: 4,
    hours: 4,
  },
};

export function computeEndDateAfterWeeks(
  startDateDDMMYYYY: string,
  weeks: number
): string | null {
  const parsed = parseDDMMYYYY(startDateDDMMYYYY);
  if (!parsed || !Number.isFinite(weeks) || weeks <= 0) return null;
  const dt = toDateObj(parsed);
  dt.setDate(dt.getDate() + Math.round(weeks) * 7 - 1);
  return formatDDMMYYYY(dt);
}

export function getJsDayLabel(jsDay: number): string {
  const map: Record<number, string> = {
    1: "Thứ 2",
    2: "Thứ 3",
    3: "Thứ 4",
    4: "Thứ 5",
    5: "Thứ 6",
    6: "Thứ 7",
    0: "Chủ nhật",
  };
  return map[jsDay] || "Thứ 2";
}

export interface ScheduleValidationInput {
  scheduleType: CourseScheduleType;
  template: ScheduleTemplateData | null;
  startDate: string;
  endDate: string;
  daysOfWeek: ScheduleDayOfWeek[];
  practiceSessionSlots: PracticeSessionSlot[];
  periods: string;
  room: string;
  lecturer: string;
}

export function validateScheduleInput(input: ScheduleValidationInput): string[] {
  const errors: string[] = [];
  if (!input.template) {
    errors.push("Thiếu Mẫu lịch trình gốc (template_file). Vui lòng tải tệp mẫu (.docx, .xlsx, .csv, .txt).");
  }
  const startParsed = input.startDate.trim() ? parseDDMMYYYY(input.startDate) : null;
  if (!input.startDate.trim()) {
    errors.push("Thiếu Ngày bắt đầu (start_date).");
  } else if (!startParsed) {
    errors.push("Ngày bắt đầu không đúng định dạng DD/MM/YYYY hoặc ngày không tồn tại trên lịch.");
  }

  const endParsed = input.endDate.trim() ? parseDDMMYYYY(input.endDate) : null;
  if (!input.endDate.trim()) {
    errors.push("Thiếu Ngày kết thúc (end_date).");
  } else if (!endParsed) {
    errors.push("Ngày kết thúc không đúng định dạng DD/MM/YYYY hoặc ngày không tồn tại trên lịch.");
  }

  if (startParsed && endParsed) {
    if (toDateObj(endParsed).getTime() <= toDateObj(startParsed).getTime()) {
      errors.push("Ngày kết thúc phải lớn hơn Ngày bắt đầu (end_date > start_date).");
    }
  }

  if (input.scheduleType === "theory") {
    if (!input.daysOfWeek || input.daysOfWeek.length === 0) {
      errors.push("Môn lý thuyết: Vui lòng chọn ít nhất 01 thứ dạy cố định trong tuần.");
    }
    if (!input.periods.trim()) {
      errors.push("Môn lý thuyết: Thiếu Tiết dạy (periods), ví dụ: Tiết 1, 2, 3.");
    }
  } else {
    if (!input.practiceSessionSlots || input.practiceSessionSlots.length === 0) {
      errors.push("Môn thực hành: Vui lòng chọn ít nhất 01 buổi thực hành (Sáng, Chiều hoặc Tối).");
    }
    if (!input.daysOfWeek || input.daysOfWeek.length === 0) {
      errors.push("Môn thực hành: Vui lòng chọn ít nhất 01 ngày học trong tuần (VD: Thứ 2 → Thứ 6).");
    }
  }

  if (!input.room.trim()) {
    errors.push("Thiếu Phòng học / Xưởng thực hành (room), ví dụ: Phòng A2.101.");
  }
  if (!input.lecturer.trim()) {
    errors.push("Thiếu Giảng viên phụ trách (lecturer).");
  }
  if (input.template && !input.template.columnRoles.includes("content")) {
    errors.push(
      "Chưa xác định cột ánh xạ cho 'Nội dung giảng dạy (Tầng 2)'. Vui lòng chọn đúng cột trong phần đối soát cột."
    );
  }
  return errors;
}

export function generateCourseSchedule({
  course,
  scheduleType,
  template,
  startDate,
  endDate,
  daysOfWeek,
  practiceSessionSlots,
  plannedWeeks,
  periods,
  room,
  lecturer,
}: {
  course: CourseItem;
  scheduleType: CourseScheduleType;
  template: ScheduleTemplateData;
  startDate: string;
  endDate: string;
  daysOfWeek: ScheduleDayOfWeek[];
  practiceSessionSlots: PracticeSessionSlot[];
  plannedWeeks?: number;
  periods: string;
  room: string;
  lecturer: string;
}): CourseSchedule {
  const startSimple = parseDDMMYYYY(startDate);
  const endSimple = parseDDMMYYYY(endDate);
  if (!startSimple || !endSimple) {
    throw new Error("Ngày bắt đầu / Ngày kết thúc không hợp lệ (DD/MM/YYYY).");
  }
  const startObj = toDateObj(startSimple);
  const endObj = toDateObj(endSimple);
  if (endObj.getTime() <= startObj.getTime()) {
    throw new Error("Ngày kết thúc phải lớn hơn Ngày bắt đầu.");
  }

  const normalizedDays = Array.from(new Set(daysOfWeek)).sort((a, b) => a - b);
  const allowedJsDays = new Set(normalizedDays.map(getJsDay));
  const holidayMap = buildHolidayMapForRange(startObj, endObj);

  const validDates: Date[] = [];
  const matchedHolidayKeys: string[] = [];

  const cursor = new Date(startObj.getTime());
  while (cursor.getTime() <= endObj.getTime()) {
    if (allowedJsDays.has(cursor.getDay())) {
      const k = formatDDMMYYYY(cursor);
      if (holidayMap.has(k)) {
        matchedHolidayKeys.push(k);
      } else {
        validDates.push(new Date(cursor.getTime()));
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  // Record where each skipped holiday class day was pushed to
  const matchedClassHolidayDates = new Map<string, string | undefined>();
  for (const hKey of matchedHolidayKeys) {
    const hDateObj = holidayMap.get(hKey)?.date;
    if (!hDateObj) {
      matchedClassHolidayDates.set(hKey, undefined);
      continue;
    }
    const nextValid = validDates.find((vd) => vd.getTime() > hDateObj.getTime());
    matchedClassHolidayDates.set(
      hKey,
      nextValid ? formatDDMMYYYY(nextValid) : undefined
    );
  }

  const orderedSlotKeys: PracticeSessionSlot[] = (
    ["morning", "afternoon", "evening"] as PracticeSessionSlot[]
  ).filter((s) => practiceSessionSlots.includes(s));

  interface CandidateSlot {
    date: Date;
    dayLabel: string;
    periodsText: string;
    periodCount: number;
    durationMinutes: number;
    sessionSlotLabel?: string;
  }

  const candidateSlots: CandidateSlot[] = [];
  const theoryPeriodCount = countPeriodsFromString(periods);

  if (scheduleType === "practice") {
    for (const d of validDates) {
      const dayLbl = getJsDayLabel(d.getDay());
      for (const slotKey of orderedSlotKeys) {
        const preset = PRACTICE_SESSION_PRESETS[slotKey];
        candidateSlots.push({
          date: d,
          dayLabel: dayLbl,
          periodsText: preset.defaultPeriodsText,
          periodCount: preset.periodCount, // 4 tiết
          durationMinutes: preset.hours * 60, // 4 giờ = 240 phút
          sessionSlotLabel: preset.shortLabel,
        });
      }
    }
  } else {
    for (const d of validDates) {
      candidateSlots.push({
        date: d,
        dayLabel: getJsDayLabel(d.getDay()),
        periodsText: periods.trim(),
        periodCount: theoryPeriodCount,
        durationMinutes: theoryPeriodCount * 50,
      });
    }
  }

  const looksLikeSectionHeader = (title: string): boolean =>
    /^(chương|chuong|phần|phan)\s+([ivxlc]+|\d+)\b/i.test(title.trim()) ||
    /^[ivxlc]+\.\s+/i.test(title.trim());

  const parseHoursFromSyllabusTable = (
    syllabusText: string,
    title: string
  ): number | undefined => {
    if (!syllabusText || !title) return undefined;
    const normTitle = normalizeColText(title).slice(0, 28);
    if (normTitle.length < 4) return undefined;
    const lines = syllabusText.split(/\r?\n/);
    let totalColIdx = -1;

    for (const line of lines) {
      if (!line.includes("|")) continue;
      const cols = line
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((c) => c.trim());
      const normCols = cols.map(normalizeColText);
      const headerMatchIdx = normCols.findIndex(
        (c) => c === "tong so" || c === "tong" || c.includes("tong so gio") || c === "thoi luong"
      );
      if (headerMatchIdx !== -1 && totalColIdx === -1) {
        totalColIdx = headerMatchIdx;
        continue;
      }
      const rowJoined = normCols.join(" ");
      if (rowJoined.includes(normTitle)) {
        const candidateStr =
          totalColIdx !== -1 && cols[totalColIdx]
            ? cols[totalColIdx]
            : cols.find((c, ci) => ci > 0 && /^\d+(\.\d+)?$/.test(c));
        if (candidateStr) {
          const val = Number(candidateStr.replace(/[^\d.]/g, ""));
          if (Number.isFinite(val) && val > 0 && val <= 200) return val;
        }
      }
    }
    return undefined;
  };

  // Resolve structured syllabus items (section headers vs individual lessons with exact hours from Tổng số)
  let rawItems: SyllabusLessonItem[] = [];
  if (course.syllabusLessons && course.syllabusLessons.length > 0) {
    rawItems = course.syllabusLessons;
  } else {
    const flat = course.chapters.filter((ch) => ch.trim().length > 0);
    const headerFlags = flat.map(looksLikeSectionHeader);
    const hasBothHeadersAndChildren =
      headerFlags.some(Boolean) && headerFlags.some((f) => !f);
    let currentHeader = "";
    rawItems = flat.map((title, idx) => {
      const isHeader = hasBothHeadersAndChildren ? headerFlags[idx] : false;
      if (isHeader) {
        currentHeader = title;
        return {
          id: `legacy_h_${idx}`,
          title,
          isSectionHeader: true,
        };
      }
      return {
        id: `legacy_l_${idx}`,
        title,
        isSectionHeader: false,
        parentHeaderTitle: currentHeader || undefined,
        totalHours: parseHoursFromSyllabusTable(course.syllabusText, title),
      };
    });
  }

  // Group lessons under their respective section header (if any) without ever double-counting header hours
  const actualLessons = rawItems.filter((item) => !item.isSectionHeader);
  const totalCourseSessions = actualLessons.length;
  const defaultLessonHours =
    scheduleType === "practice" ? 4 : Math.max(1, theoryPeriodCount);

  interface ScheduledLessonResult {
    item: SyllabusLessonItem;
    lessonIndex: number; // 1-based
    durationHours: number;
    durationMinutes: number;
    periodCount: number;
    dateStr: string;
    dayLabel: string;
    weekNum: number;
    periodsText: string;
    sessionSlotLabel?: string;
    scheduled: boolean;
  }

  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const scheduledLessons: ScheduledLessonResult[] = [];
  let totalHoursFromSyllabus = 0;

  if (scheduleType === "practice") {
    // Pack exact lesson hours sequentially into 4-hour daily slots (Sáng / Chiều / Tối)
    let slotIdx = 0;
    let remainingInSlot = candidateSlots.length > 0 ? 4 : 0;

    actualLessons.forEach((lesson, idx) => {
      const neededHours =
        lesson.totalHours && lesson.totalHours > 0
          ? lesson.totalHours
          : defaultLessonHours;
      totalHoursFromSyllabus += neededHours;

      let left = neededHours;
      const usedDates: string[] = [];
      const usedSlotsText: string[] = [];
      let firstSlot: CandidateSlot | null = null;
      let assignedAny = false;

      while (left > 0.001 && slotIdx < candidateSlots.length) {
        const curSlot = candidateSlots[slotIdx];
        if (!firstSlot) firstSlot = curSlot;
        const dStr = formatDDMMYYYY(curSlot.date);
        if (!usedDates.includes(dStr)) usedDates.push(dStr);
        if (!usedSlotsText.includes(curSlot.periodsText)) {
          usedSlotsText.push(curSlot.periodsText);
        }
        const consume = Math.min(left, remainingInSlot);
        left -= consume;
        remainingInSlot -= consume;
        assignedAny = true;

        if (remainingInSlot <= 0.001) {
          slotIdx++;
          remainingInSlot = slotIdx < candidateSlots.length ? 4 : 0;
        }
      }

      if (assignedAny && left <= 0.001 && firstSlot) {
        const weekNum =
          Math.floor((firstSlot.date.getTime() - startObj.getTime()) / weekMs) + 1;
        scheduledLessons.push({
          item: lesson,
          lessonIndex: idx + 1,
          durationHours: neededHours,
          durationMinutes: Math.round(neededHours * 60),
          periodCount: Math.max(1, Math.round(neededHours)),
          dateStr: usedDates.join("; "),
          dayLabel: firstSlot.dayLabel,
          weekNum,
          periodsText: usedSlotsText.join("; "),
          sessionSlotLabel: firstSlot.sessionSlotLabel,
          scheduled: true,
        });
      } else {
        scheduledLessons.push({
          item: lesson,
          lessonIndex: idx + 1,
          durationHours: neededHours,
          durationMinutes: Math.round(neededHours * 60),
          periodCount: Math.max(1, Math.round(neededHours)),
          dateStr: "",
          dayLabel: "",
          weekNum: 0,
          periodsText: "",
          scheduled: false,
        });
      }
    });
  } else {
    // Theory: assign each lesson sequentially to fixed weekday slot(s)
    let slotIdx = 0;
    actualLessons.forEach((lesson, idx) => {
      const neededHours =
        lesson.totalHours && lesson.totalHours > 0
          ? lesson.totalHours
          : defaultLessonHours;
      totalHoursFromSyllabus += neededHours;

      const slotsNeeded = Math.max(
        1,
        Math.ceil(neededHours / Math.max(1, theoryPeriodCount))
      );
      const usedDates: string[] = [];
      let firstSlot: CandidateSlot | null = null;
      let taken = 0;
      while (taken < slotsNeeded && slotIdx < candidateSlots.length) {
        const s = candidateSlots[slotIdx++];
        if (!firstSlot) firstSlot = s;
        const dStr = formatDDMMYYYY(s.date);
        if (!usedDates.includes(dStr)) usedDates.push(dStr);
        taken++;
      }

      if (taken === slotsNeeded && firstSlot) {
        const weekNum =
          Math.floor((firstSlot.date.getTime() - startObj.getTime()) / weekMs) + 1;
        scheduledLessons.push({
          item: lesson,
          lessonIndex: idx + 1,
          durationHours: neededHours,
          durationMinutes: Math.round(neededHours * 50),
          periodCount: Math.max(1, Math.round(neededHours)),
          dateStr: usedDates.join("; "),
          dayLabel: firstSlot.dayLabel,
          weekNum,
          periodsText: firstSlot.periodsText,
          scheduled: true,
        });
      } else {
        scheduledLessons.push({
          item: lesson,
          lessonIndex: idx + 1,
          durationHours: neededHours,
          durationMinutes: Math.round(neededHours * 50),
          periodCount: Math.max(1, Math.round(neededHours)),
          dateStr: "",
          dayLabel: "",
          weekNum: 0,
          periodsText: "",
          scheduled: false,
        });
      }
    });
  }

  // Build lookup map of scheduled lessons by SyllabusLessonItem id
  const scheduledById = new Map<string, ScheduledLessonResult>();
  scheduledLessons.forEach((sl) => scheduledById.set(sl.item.id, sl));

  // Pre-compute EXACT sum of child lesson hours for every section header (never double-counted!)
  const headerHoursMap = new Map<string, number>();
  let activeHeaderId: string | null = null;
  for (const item of rawItems) {
    if (item.isSectionHeader) {
      activeHeaderId = item.id;
      if (!headerHoursMap.has(item.id)) headerHoursMap.set(item.id, 0);
    } else if (activeHeaderId) {
      const sl = scheduledById.get(item.id);
      if (sl) {
        headerHoursMap.set(
          activeHeaderId,
          (headerHoursMap.get(activeHeaderId) || 0) + sl.durationHours
        );
      }
    }
  }

  const formatHours = (h: number): string =>
    Number.isInteger(h) ? String(h) : h.toFixed(1).replace(/\.0$/, "");

  const rows: ScheduleRow[] = [];
  let lessonOrderDisplay = 0;

  for (const item of rawItems) {
    if (item.isSectionHeader) {
      const sumHours = headerHoursMap.get(item.id) || 0;
      const cells = template.columnRoles.map((role) => {
        switch (role) {
          case "content":
            return item.title;
          case "duration":
          case "periodCount":
            return sumHours > 0 ? formatHours(sumHours) : "";
          default:
            return "";
        }
      });
      rows.push({
        sessionNumber: 0,
        isSectionHeader: true,
        date: "",
        dayLabel: "",
        periods: "",
        periodCount: Math.round(sumHours),
        durationHours: sumHours,
        durationMinutes: 0,
        room: "",
        lecturer: "",
        lessonContent: item.title,
        cells,
      });
      continue;
    }

    const sl = scheduledById.get(item.id);
    if (!sl || !sl.scheduled) continue;
    lessonOrderDisplay++;

    const cells = template.columnRoles.map((role) => {
      switch (role) {
        case "order":
          return String(lessonOrderDisplay);
        case "week":
          return sl.weekNum > 0 ? `Tuần ${sl.weekNum}` : "";
        case "date":
          return sl.dateStr;
        case "day":
          return sl.dayLabel;
        case "periods":
          return sl.periodsText;
        case "periodCount":
          return String(sl.periodCount);
        case "duration":
          return formatHours(sl.durationHours);
        case "room":
          return room.trim();
        case "lecturer":
          return lecturer.trim();
        case "content":
          return item.title; // EXACT verbatim mapping from Tier 2
        case "notes":
          return "";
        default:
          return "";
      }
    });

    rows.push({
      sessionNumber: lessonOrderDisplay,
      isSectionHeader: false,
      date: sl.dateStr,
      dayLabel: sl.dayLabel,
      periods: sl.periodsText,
      periodCount: sl.periodCount,
      durationHours: sl.durationHours,
      sessionSlotLabel: sl.sessionSlotLabel,
      durationMinutes: sl.durationMinutes,
      room: room.trim(),
      lecturer: lecturer.trim(),
      lessonContent: item.title,
      cells,
    });
  }

  const lessonRowsOnly = rows.filter((r) => !r.isSectionHeader);
  const scheduledCount = lessonRowsOnly.length;
  const shortageCount = Math.max(0, totalCourseSessions - scheduledCount);
  const totalPeriodsScheduled = lessonRowsOnly.reduce((sum, r) => sum + r.periodCount, 0);
  // STRICTLY sum individual lesson rows ONLY — never double-count chapter/section header rows!
  const totalHoursScheduled = lessonRowsOnly.reduce(
    (sum, r) => sum + (r.durationHours || 0),
    0
  );

  const excludedHolidays = summarizeRangeHolidays(
    holidayMap,
    matchedClassHolidayDates
  );

  const summaryPeriodsLabel =
    scheduleType === "practice"
      ? orderedSlotKeys.map((s) => PRACTICE_SESSION_PRESETS[s].shortLabel).join(", ") +
        " (4 tiết · 4 giờ/buổi)"
      : periods.trim();

  const missingHours = Math.max(0, totalHoursFromSyllabus - totalHoursScheduled);
  const warningMessage =
    shortageCount > 0
      ? scheduleType === "practice"
        ? `Cảnh báo thiếu bài thực hành: Đề cương có ${totalCourseSessions} bài (${formatHours(totalHoursFromSyllabus)} giờ) nhưng khung [${formatDDMMYYYY(startSimple)} – ${formatDDMMYYYY(endSimple)}] sau khi trừ ngày lễ chỉ xếp được ${scheduledCount} bài / ${formatHours(totalHoursScheduled)} giờ (thiếu ${shortageCount} bài / ${formatHours(missingHours)} giờ). Đề nghị mở rộng ngày kết thúc hoặc bổ sung thêm ca Sáng/Chiều/Tối.`
        : `Cảnh báo thiếu bài lý thuyết: Đề cương có ${totalCourseSessions} bài (${formatHours(totalHoursFromSyllabus)} giờ) nhưng khung [${formatDDMMYYYY(startSimple)} – ${formatDDMMYYYY(endSimple)}] theo các thứ cố định (${normalizedDays.map(getDayLabel).join(", ")}) sau khi trừ ngày lễ chỉ xếp được ${scheduledCount} bài (thiếu ${shortageCount} bài). Đề nghị mở rộng ngày kết thúc (VD: 15 tuần hoặc thêm thứ dạy).`
      : undefined;

  const now = Date.now();
  return {
    scheduleType,
    template,
    startDate: formatDDMMYYYY(startSimple),
    endDate: formatDDMMYYYY(endSimple),
    dayOfWeek: normalizedDays[0] || 2,
    daysOfWeek: normalizedDays,
    practiceSessionSlots: scheduleType === "practice" ? orderedSlotKeys : undefined,
    plannedWeeks: scheduleType === "theory" ? plannedWeeks : undefined,
    periods: summaryPeriodsLabel,
    room: room.trim(),
    lecturer: lecturer.trim(),
    rows,
    totalCourseSessions,
    scheduledCount,
    totalPeriodsScheduled,
    totalHoursScheduled,
    totalHoursFromSyllabus,
    excludedHolidays,
    shortageCount,
    warningMessage,
    createdAt: now,
    updatedAt: now,
  };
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

function safeFileName(course: CourseItem, ext: string): string {
  const base = `Lich-trinh-${course.code}-${course.name}`
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 90);
  return `${base}.${ext}`;
}

function setXmlCellText(
  tc: Element,
  text: string,
  doc: globalThis.Document,
  boldOverride?: boolean
): void {
  const wNs = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const ps = Array.from(tc.getElementsByTagName("w:p"));
  let targetP = ps[0];
  if (!targetP) {
    targetP = doc.createElementNS(wNs, "w:p");
    tc.appendChild(targetP);
  }
  for (let i = 1; i < ps.length; i++) {
    ps[i].parentNode?.removeChild(ps[i]);
  }
  const firstR = targetP.getElementsByTagName("w:r")[0];
  let rPr = firstR?.getElementsByTagName("w:rPr")[0]?.cloneNode(true) as
    | Element
    | undefined;
  Array.from(targetP.childNodes).forEach((child) => {
    if (child.nodeType === 1 && (child as Element).tagName !== "w:pPr") {
      targetP.removeChild(child);
    }
  });
  if (boldOverride !== undefined) {
    if (!rPr) rPr = doc.createElementNS(wNs, "w:rPr");
    const existingB = Array.from(rPr.childNodes).filter(
      (n) => n.nodeType === 1 && (n as Element).tagName === "w:b"
    );
    existingB.forEach((n) => rPr!.removeChild(n));
    if (boldOverride) {
      rPr.appendChild(doc.createElementNS(wNs, "w:b"));
    }
  }
  const newR = doc.createElementNS(wNs, "w:r");
  if (rPr) newR.appendChild(rPr);
  const newT = doc.createElementNS(wNs, "w:t");
  newT.setAttribute("xml:space", "preserve");
  newT.textContent = text;
  newR.appendChild(newT);
  targetP.appendChild(newR);
}

/**
 * Exports the generated schedule keeping 100% of the uploaded template structure & formatting.
 */
export async function exportScheduleToTemplateFile(
  course: CourseItem,
  schedule: CourseSchedule
): Promise<void> {
  const { template } = schedule;
  const rows: ScheduleRow[] = schedule.rows.map((r) => ({
    ...r,
    cells: r.cells.map((val, ci) =>
      template.columnRoles[ci] === "notes" &&
      /^Thực hành\s*\([^)]*giờ\)$/i.test(String(val || "").trim())
        ? ""
        : val
    ),
  }));

  // 1. XLSX / XLS original template preservation
  if (template.fileType === "xlsx" && template.originalFileBase64) {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(base64ToUint8Array(template.originalFileBase64), {
      type: "array",
    });
    const sheetName = template.sheetName || wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    const headerRowIdx = template.headerRowIndex ?? 0;
    const dataStartRow = headerRowIdx + 1;

    // Clear old placeholder data rows below header without touching header or columns
    const ref = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]) : null;
    if (ref) {
      for (let r = dataStartRow; r <= ref.e.r; r++) {
        for (let c = 0; c < template.columns.length; c++) {
          const addr = XLSX.utils.encode_cell({ r, c });
          if (ws[addr]) delete ws[addr];
        }
      }
    }

    const aoa = rows.map((row) => row.cells);
    XLSX.utils.sheet_add_aoa(ws, aoa, { origin: { r: dataStartRow, c: 0 } });

    const outBuf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    triggerDownload(
      new Blob([outBuf], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      safeFileName(course, "xlsx")
    );
    return;
  }

  // 2. DOCX original template preservation (clones exact table XML, styles, borders, column widths, headers/footers)
  if (template.fileType === "docx" && template.originalFileBase64) {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(base64ToUint8Array(template.originalFileBase64));
    const docXmlFile = zip.file("word/document.xml");
    if (docXmlFile) {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(
        await docXmlFile.async("string"),
        "application/xml"
      );
      const body = xmlDoc.getElementsByTagName("w:body")[0];
      const tables = body
        ? (Array.from(body.childNodes).filter(
            (n) => n.nodeType === 1 && (n as Element).tagName === "w:tbl"
          ) as Element[])
        : [];
      const tbl = tables[template.tableIndex ?? 0];
      if (tbl) {
        const headerRowIdx = template.headerRowIndex ?? 0;
        const trs = Array.from(tbl.childNodes).filter(
          (n) => n.nodeType === 1 && (n as Element).tagName === "w:tr"
        ) as Element[];
        const protoRow = (trs[headerRowIdx + 1] || trs[headerRowIdx])?.cloneNode(
          true
        ) as Element | undefined;

        // Remove all existing data rows after header row (keep exact header row untouched)
        for (let i = headerRowIdx + 1; i < trs.length; i++) {
          tbl.removeChild(trs[i]);
        }

        if (protoRow) {
          for (const row of rows) {
            const newTr = protoRow.cloneNode(true) as Element;
            const tcs = Array.from(newTr.childNodes).filter(
              (n) => n.nodeType === 1 && (n as Element).tagName === "w:tc"
            ) as Element[];
            // Ensure cell count matches template.columns if prototype row had fewer cells
            while (tcs.length < row.cells.length && tcs.length > 0) {
              const extraTc = tcs[tcs.length - 1].cloneNode(true) as Element;
              newTr.appendChild(extraTc);
              tcs.push(extraTc);
            }
            row.cells.forEach((val, ci) => {
              if (tcs[ci]) {
                setXmlCellText(
                  tcs[ci],
                  val,
                  xmlDoc,
                  row.isSectionHeader ? true : false
                );
              }
            });
            tbl.appendChild(newTr);
          }
        }

        const serializer = new XMLSerializer();
        zip.file("word/document.xml", serializer.serializeToString(xmlDoc));
        const blob = await zip.generateAsync({ type: "blob" });
        triggerDownload(blob, safeFileName(course, "docx"));
        return;
      }
    }
  }

  // 3. CSV template export (exact column headers & order)
  if (template.fileType === "csv") {
    const esc = (v: string) =>
      /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
    const lines = [
      template.columns.map(esc).join(","),
      ...rows.map((r) => r.cells.map(esc).join(",")),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    triggerDownload(blob, safeFileName(course, "csv"));
    return;
  }

  // 4. Fallback clean DOCX keeping exact column headers & order
  const {
    AlignmentType,
    BorderStyle,
    Document,
    Packer,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import("docx");
  const BORDER_THIN = {
    top: { style: BorderStyle.SINGLE, size: 4, color: "94A3B8" },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: "94A3B8" },
    left: { style: BorderStyle.SINGLE, size: 4, color: "94A3B8" },
    right: { style: BorderStyle.SINGLE, size: 4, color: "94A3B8" },
  };
  const tableRows = [
    new TableRow({
      children: template.columns.map(
        (col) =>
          new TableCell({
            borders: BORDER_THIN,
            shading: { fill: "EFF6FF" },
            margins: { top: 80, bottom: 80, left: 100, right: 100 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: col,
                    bold: true,
                    size: 20,
                    color: "1E3A8A",
                    font: "Times New Roman",
                  }),
                ],
              }),
            ],
          })
      ),
    }),
    ...rows.map(
      (r) =>
        new TableRow({
          children: r.cells.map(
            (cell) =>
              new TableCell({
                borders: BORDER_THIN,
                shading: r.isSectionHeader ? { fill: "F1F5F9" } : undefined,
                margins: { top: 70, bottom: 70, left: 100, right: 100 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: cell,
                        bold: Boolean(r.isSectionHeader),
                        size: 20,
                        color: r.isSectionHeader ? "1E3A8A" : "0F172A",
                        font: "Times New Roman",
                      }),
                    ],
                  }),
                ],
              })
          ),
        })
    ),
  ];

  const doc = new Document({
    sections: [
      {
        children: [
          ...template.preambleLines.map(
            (l) =>
              new Paragraph({
                spacing: { after: 60 },
                children: [
                  new TextRun({
                    text: l,
                    bold: true,
                    size: 22,
                    font: "Times New Roman",
                  }),
                ],
              })
          ),
          new Paragraph({
            spacing: { before: 120, after: 120 },
            children: [
              new TextRun({
                text: `LỊCH TRÌNH GIẢNG DẠY: ${course.code} — ${course.name}`,
                bold: true,
                size: 24,
                color: "1E3A8A",
                font: "Times New Roman",
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: tableRows,
          }),
        ],
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, safeFileName(course, "docx"));
}
