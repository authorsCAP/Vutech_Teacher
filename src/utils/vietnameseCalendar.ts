import type { ExcludedHolidayInfo, ScheduleDayOfWeek } from "../types/vutech";

export interface SimpleDate {
  day: number;
  month: number;
  year: number;
}

export const DAY_OF_WEEK_OPTIONS: Array<{
  value: ScheduleDayOfWeek;
  label: string;
  jsDay: number; // 0 = Sun, 1 = Mon, ... 6 = Sat
}> = [
  { value: 2, label: "Thứ 2", jsDay: 1 },
  { value: 3, label: "Thứ 3", jsDay: 2 },
  { value: 4, label: "Thứ 4", jsDay: 3 },
  { value: 5, label: "Thứ 5", jsDay: 4 },
  { value: 6, label: "Thứ 6", jsDay: 5 },
  { value: 7, label: "Thứ 7", jsDay: 6 },
  { value: 8, label: "Chủ nhật", jsDay: 0 },
];

export function getDayLabel(dayOfWeek: ScheduleDayOfWeek): string {
  return DAY_OF_WEEK_OPTIONS.find((d) => d.value === dayOfWeek)?.label || "Thứ 2";
}

export function getJsDay(dayOfWeek: ScheduleDayOfWeek): number {
  return DAY_OF_WEEK_OPTIONS.find((d) => d.value === dayOfWeek)?.jsDay ?? 1;
}

export function parseDDMMYYYY(input: string): SimpleDate | null {
  const match = input.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(year, month - 1, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return { day, month, year };
}

export function formatDDMMYYYY(date: Date | SimpleDate): string {
  if (date instanceof Date) {
    const dd = String(date.getDate()).padStart(2, "0");
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const yyyy = date.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  const dd = String(date.day).padStart(2, "0");
  const mm = String(date.month).padStart(2, "0");
  return `${dd}/${mm}/${date.year}`;
}

export function toDateObj(d: SimpleDate): Date {
  return new Date(d.year, d.month - 1, d.day, 12, 0, 0, 0);
}

function dateKey(d: Date): string {
  return formatDDMMYYYY(d);
}

function addDays(d: Date, delta: number): Date {
  const next = new Date(d.getTime());
  next.setDate(next.getDate() + delta);
  return next;
}

/**
 * Vietnamese Lunar Calendar conversion (GMT+7) based on Ho Ngoc Duc's astronomical algorithm.
 */
const PI = Math.PI;
const VN_TZ = 7;

function INT(d: number): number {
  return Math.floor(d);
}

function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = INT((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    INT((153 * m + 2) / 5) +
    365 * y +
    INT(y / 4) -
    INT(y / 100) +
    INT(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
  }
  return jd;
}

function jdToDate(jd: number): SimpleDate {
  let a: number;
  let b: number;
  let c: number;
  if (jd > 2299160) {
    a = jd + 32044;
    b = INT((4 * a + 3) / 146097);
    c = a - INT((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = INT((4 * c + 3) / 1461);
  const e = c - INT((1461 * d) / 4);
  const m = INT((5 * e + 2) / 153);
  const day = e - INT((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * INT(m / 10);
  const year = b * 100 + d - 4800 + INT(m / 10);
  return { day, month, year };
}

function getNewMoonDay(k: number, timeZone: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 -= 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 -= 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 += 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 -= 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 -= 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 += 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const deltat =
    T < -11
      ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2;
  const JdNew = Jd1 + C1 - deltat;
  return INT(JdNew + 0.5 + timeZone / 24);
}

function getSunLongitude(jdn: number, timeZone: number): number {
  const T = (jdn - 2451545.5 - timeZone / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L -= PI * 2 * INT(L / (PI * 2));
  return INT((L / PI) * 6);
}

function getLunarMonth11(yy: number, timeZone: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = INT(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone: number): number {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i++;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

export function solarToLunar(dd: number, mm: number, yy: number): {
  day: number;
  month: number;
  year: number;
  leap: number;
} {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = INT((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, VN_TZ);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, VN_TZ);
  }
  let a11 = getLunarMonth11(yy, VN_TZ);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, VN_TZ);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, VN_TZ);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = INT((monthStart - a11) / 29);
  let lunarLeap = 0;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, VN_TZ);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        lunarLeap = 1;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth -= 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }
  return { day: lunarDay, month: lunarMonth, year: lunarYear, leap: lunarLeap };
}

export function lunarToSolar(
  lunarDay: number,
  lunarMonth: number,
  lunarYear: number,
  lunarLeap = 0
): SimpleDate {
  let a11: number;
  let b11: number;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, VN_TZ);
    b11 = getLunarMonth11(lunarYear, VN_TZ);
  } else {
    a11 = getLunarMonth11(lunarYear, VN_TZ);
    b11 = getLunarMonth11(lunarYear + 1, VN_TZ);
  }
  const k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  let off = lunarMonth - 11;
  if (off < 0) off += 12;
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, VN_TZ);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) leapMonth += 12;
    if (lunarLeap !== 0 && lunarMonth !== leapMonth) {
      return { day: 1, month: 1, year: lunarYear };
    }
    if (lunarLeap !== 0 || off >= leapOff) {
      off += 1;
    }
  }
  const monthStart = getNewMoonDay(k + off, VN_TZ);
  return jdToDate(monthStart + lunarDay - 1);
}

export function formatLunarShort(d: Date): string {
  const l = solarToLunar(d.getDate(), d.getMonth() + 1, d.getFullYear());
  const dd = String(l.day).padStart(2, "0");
  const mm = String(l.month).padStart(2, "0");
  return `${dd}/${mm}${l.leap ? "N" : ""} ÂL`;
}

export interface HolidayRuleDate {
  key: string; // DD/MM/YYYY
  date: Date;
  name: string;
  lunarDate: string;
}

/**
 * Build the complete set of VUTECH Vietnamese holiday exclusions across all years in [start, end].
 * Rules:
 * - Tết Dương lịch (01/01)
 * - Tết Âm lịch (03 tuần = 21 ngày liên tiếp: từ Mùng 1 Tết - 7 ngày đến Mùng 1 Tết + 13 ngày)
 * - Giỗ Tổ Hùng Vương (10/03 ÂL)
 * - Giải phóng miền Nam & Quốc tế Lao động (30/04, 01/05)
 * - Quốc khánh (02/09)
 * - Ngày Nhà giáo Việt Nam (20/11)
 * - Ngày Văn hóa Việt Nam (24/11)
 */
export function buildHolidayMapForRange(
  start: Date,
  end: Date
): Map<string, HolidayRuleDate> {
  const map = new Map<string, HolidayRuleDate>();
  const startYear = start.getFullYear() - 1;
  const endYear = end.getFullYear() + 1;

  const addHoliday = (d: Date, name: string, explicitLunar?: string) => {
    const k = dateKey(d);
    if (d.getTime() < start.getTime() || d.getTime() > end.getTime()) return;
    if (!map.has(k)) {
      map.set(k, {
        key: k,
        date: d,
        name,
        lunarDate: explicitLunar || formatLunarShort(d),
      });
    }
  };

  for (let yr = startYear; yr <= endYear; yr++) {
    // 1. Tết Dương lịch
    addHoliday(new Date(yr, 0, 1, 12, 0, 0), "Tết Dương lịch (01/01)");

    // 2. Tết Âm lịch (nghỉ 03 tuần = 21 ngày quanh Mùng 1 Tết)
    const tetDay1Solar = lunarToSolar(1, 1, yr, 0);
    const tetDay1Date = toDateObj(tetDay1Solar);
    const tetStart = addDays(tetDay1Date, -7);
    const tetEnd = addDays(tetDay1Date, 13);
    const tetRangeLabel = `${formatDDMMYYYY(tetStart)} – ${formatDDMMYYYY(tetEnd)}`;
    for (let offset = -7; offset <= 13; offset++) {
      const d = addDays(tetDay1Date, offset);
      addHoliday(
        d,
        `Nghỉ Tết Âm lịch (03 tuần: ${tetRangeLabel})`,
        formatLunarShort(d)
      );
    }

    // 3. Giỗ Tổ Hùng Vương (10/03 ÂL)
    const hungKingsSolar = lunarToSolar(10, 3, yr, 0);
    addHoliday(
      toDateObj(hungKingsSolar),
      "Giỗ Tổ Hùng Vương (10/03 ÂL)",
      "10/03 ÂL"
    );

    // 4. Giải phóng miền Nam & Quốc tế Lao động
    addHoliday(
      new Date(yr, 3, 30, 12, 0, 0),
      "Ngày Giải phóng miền Nam (30/04)"
    );
    addHoliday(new Date(yr, 4, 1, 12, 0, 0), "Ngày Quốc tế Lao động (01/05)");

    // 5. Quốc khánh
    addHoliday(new Date(yr, 8, 2, 12, 0, 0), "Ngày Quốc khánh (02/09)");

    // 6. Ngày Nhà giáo Việt Nam
    addHoliday(
      new Date(yr, 10, 20, 12, 0, 0),
      "Ngày Nhà giáo Việt Nam (20/11)"
    );

    // 7. Ngày Văn hóa Việt Nam
    addHoliday(
      new Date(yr, 10, 24, 12, 0, 0),
      "Ngày Văn hóa Việt Nam (24/11)"
    );
  }

  return map;
}

export function countPeriodsFromString(periods: string): number {
  const matches = periods.match(/\d+/g);
  if (!matches || matches.length === 0) return 3;
  // Support ranges like "1-3" or "Tiết 1, 2, 3"
  const rangeMatch = periods.match(/(\d+)\s*[-–]\s*(\d+)/);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (b >= a && b - a < 15) return b - a + 1;
  }
  return Math.min(12, Math.max(1, matches.length));
}

export function summarizeRangeHolidays(
  holidayMap: Map<string, HolidayRuleDate>,
  matchedClassHolidayDates: Map<string, string | undefined>
): ExcludedHolidayInfo[] {
  const items: ExcludedHolidayInfo[] = [];
  const tetSeen = new Set<string>();

  const sorted = Array.from(holidayMap.values()).sort(
    (a, b) => a.date.getTime() - b.date.getTime()
  );

  for (const h of sorted) {
    const matched = matchedClassHolidayDates.has(h.key);
    const isTet = h.name.startsWith("Nghỉ Tết Âm lịch");
    if (isTet && !matched) {
      if (tetSeen.has(h.name)) continue;
      tetSeen.add(h.name);
      items.push({
        solarDate: h.name.match(/(\d{2}\/\d{2}\/\d{4}\s*–\s*\d{2}\/\d{2}\/\d{4})/)?.[1] || h.key,
        lunarDate: "03 tuần Tết ÂL",
        name: "Nghỉ Tết Âm lịch (03 tuần)",
        matchedClassDay: false,
      });
      continue;
    }

    items.push({
      solarDate: h.key,
      lunarDate: h.lunarDate,
      name: h.name,
      matchedClassDay: matched,
      pushedToDate: matched ? matchedClassHolidayDates.get(h.key) : undefined,
    });
  }

  return items;
}
