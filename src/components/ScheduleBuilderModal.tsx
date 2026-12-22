import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import type {
  CourseItem,
  CourseSchedule,
  CourseScheduleType,
  PracticeSessionSlot,
  ScheduleDayOfWeek,
  ScheduleTemplateData,
  ScheduleTemplateFieldRole,
} from "../types/vutech";
import {
  PRACTICE_SESSION_PRESETS,
  ROLE_LABELS,
  computeEndDateAfterWeeks,
  exportScheduleToTemplateFile,
  generateCourseSchedule,
  parseScheduleTemplateFile,
  validateScheduleInput,
} from "../utils/scheduleEngine";
import {
  DAY_OF_WEEK_OPTIONS,
  countPeriodsFromString,
} from "../utils/vietnameseCalendar";

interface ScheduleBuilderModalProps {
  isOpen: boolean;
  course: CourseItem | null;
  defaultLecturerName?: string;
  onClose: () => void;
  onReanalyzeSyllabus?: (course: CourseItem) => Promise<void>;
  onSaveSchedule: (courseId: string, schedule: CourseSchedule) => void;
  onProceedToStep3: (courseId: string, schedule: CourseSchedule) => void;
}

const ROLE_OPTIONS: ScheduleTemplateFieldRole[] = [
  "order",
  "week",
  "date",
  "day",
  "periods",
  "periodCount",
  "duration",
  "room",
  "lecturer",
  "content",
  "notes",
  "none",
];

const ALL_WEEKDAYS_MON_FRI: ScheduleDayOfWeek[] = [2, 3, 4, 5, 6];
const ALL_WEEKDAYS_MON_SAT: ScheduleDayOfWeek[] = [2, 3, 4, 5, 6, 7];
const ALL_WEEKDAYS_FULL: ScheduleDayOfWeek[] = [2, 3, 4, 5, 6, 7, 8];

export const ScheduleBuilderModal: React.FC<ScheduleBuilderModalProps> = ({
  isOpen,
  course,
  defaultLecturerName = "",
  onClose,
  onReanalyzeSyllabus,
  onSaveSchedule,
  onProceedToStep3,
}) => {
  const [scheduleType, setScheduleType] = useState<CourseScheduleType>("theory");
  const [template, setTemplate] = useState<ScheduleTemplateData | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [plannedWeeks, setPlannedWeeks] = useState<number>(15);
  const [theoryDaysOfWeek, setTheoryDaysOfWeek] = useState<ScheduleDayOfWeek[]>([2]);
  const [practiceDaysOfWeek, setPracticeDaysOfWeek] =
    useState<ScheduleDayOfWeek[]>(ALL_WEEKDAYS_MON_FRI);
  const [practiceSlots, setPracticeSlots] = useState<PracticeSessionSlot[]>([
    "morning",
  ]);
  const [periods, setPeriods] = useState("Tiết 1, 2, 3");
  const [room, setRoom] = useState("");
  const [lecturer, setLecturer] = useState("");
  const [generated, setGenerated] = useState<CourseSchedule | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [isReanalyzing, setIsReanalyzing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [showRoleMapping, setShowRoleMapping] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen || !course) return;
    if (course.schedule) {
      const sType: CourseScheduleType = course.schedule.scheduleType || "theory";
      setScheduleType(sType);
      setTemplate(course.schedule.template);
      setStartDate(course.schedule.startDate);
      setEndDate(course.schedule.endDate);
      setPlannedWeeks(course.schedule.plannedWeeks || 15);
      const savedDays =
        course.schedule.daysOfWeek && course.schedule.daysOfWeek.length > 0
          ? course.schedule.daysOfWeek
          : [course.schedule.dayOfWeek];
      if (sType === "practice") {
        setPracticeDaysOfWeek(savedDays);
        setPracticeSlots(
          course.schedule.practiceSessionSlots &&
            course.schedule.practiceSessionSlots.length > 0
            ? course.schedule.practiceSessionSlots
            : ["morning"]
        );
      } else {
        setTheoryDaysOfWeek(savedDays);
        setPeriods(course.schedule.periods || "Tiết 1, 2, 3");
      }
      setRoom(course.schedule.room);
      setLecturer(course.schedule.lecturer);
      setGenerated(course.schedule);
    } else {
      setScheduleType("theory");
      setTemplate(null);
      setStartDate("");
      setEndDate("");
      setPlannedWeeks(15);
      setTheoryDaysOfWeek([2]);
      setPracticeDaysOfWeek(ALL_WEEKDAYS_MON_FRI);
      setPracticeSlots(["morning"]);
      setPeriods("Tiết 1, 2, 3");
      setRoom("");
      setLecturer(defaultLecturerName);
      setGenerated(null);
    }
    setValidationErrors([]);
    setShowRoleMapping(false);
  }, [isOpen, course, defaultLecturerName]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isReanalyzing && !isExporting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isReanalyzing, isExporting, onClose]);

  if (!isOpen || !course) return null;

  const activeDaysOfWeek =
    scheduleType === "practice" ? practiceDaysOfWeek : theoryDaysOfWeek;

  const toggleDayOfWeek = (day: ScheduleDayOfWeek) => {
    if (scheduleType === "practice") {
      setPracticeDaysOfWeek((prev) =>
        prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
      );
    } else {
      setTheoryDaysOfWeek((prev) =>
        prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
      );
    }
    setGenerated(null);
  };

  const togglePracticeSlot = (slot: PracticeSessionSlot) => {
    setPracticeSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
    setGenerated(null);
  };

  const handleApplyWeeks = (weeksValue: number) => {
    setPlannedWeeks(weeksValue);
    const computed = computeEndDateAfterWeeks(startDate, weeksValue);
    if (computed) {
      setEndDate(computed);
      setValidationErrors([]);
    } else {
      setValidationErrors([
        "Vui lòng nhập Ngày bắt đầu đúng định dạng DD/MM/YYYY trước khi tự tính ngày kết thúc theo số tuần.",
      ]);
    }
  };

  const handleTemplateUpload = async (file: File) => {
    setValidationErrors([]);
    setIsParsingFile(true);
    try {
      const parsed = await parseScheduleTemplateFile(file);
      setTemplate(parsed);
      setGenerated(null);
      if (!parsed.columnRoles.includes("content")) {
        setShowRoleMapping(true);
      }
    } catch (err) {
      setValidationErrors([err instanceof Error ? err.message : String(err)]);
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleRoleChange = (colIdx: number, nextRole: ScheduleTemplateFieldRole) => {
    if (!template) return;
    const nextRoles = template.columnRoles.map((r, i) => (i === colIdx ? nextRole : r));
    setTemplate({ ...template, columnRoles: nextRoles });
    setGenerated(null);
  };

  const handleGenerate = () => {
    const errors = validateScheduleInput({
      scheduleType,
      template,
      startDate,
      endDate,
      daysOfWeek: activeDaysOfWeek,
      practiceSessionSlots: practiceSlots,
      periods,
      room,
      lecturer,
    });
    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }
    if (!template) return;

    if (course.chapters.length === 0) {
      setValidationErrors([
        "Học phần ở Tầng 2 chưa có danh sách bài/chương để ánh xạ vào cột Nội dung giảng dạy.",
      ]);
      return;
    }

    setValidationErrors([]);
    try {
      const result = generateCourseSchedule({
        course,
        scheduleType,
        template,
        startDate,
        endDate,
        daysOfWeek: activeDaysOfWeek,
        practiceSessionSlots: practiceSlots,
        plannedWeeks: scheduleType === "theory" ? plannedWeeks : undefined,
        periods,
        room,
        lecturer,
      });
      setGenerated(result);
    } catch (err) {
      setValidationErrors([err instanceof Error ? err.message : String(err)]);
    }
  };

  const handleExport = async () => {
    if (!generated) return;
    setIsExporting(true);
    try {
      await exportScheduleToTemplateFile(course, generated);
    } catch (err) {
      setValidationErrors([err instanceof Error ? err.message : String(err)]);
    } finally {
      setIsExporting(false);
    }
  };

  const matchedHolidays =
    generated?.excludedHolidays.filter((h) => h.matchedClassDay) || [];
  const otherHolidays =
    generated?.excludedHolidays.filter((h) => !h.matchedClassDay) || [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tầng 3 - Bước 2: Tạo Lịch trình giảng dạy"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isReanalyzing && !isExporting) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5 animate-fade-in"
    >
      <div className="w-full max-w-6xl max-h-[94vh] sm:max-h-[92vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="px-5 py-4 bg-[#EDF2FA] border-b border-blue-200/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <span className="w-9 h-9 rounded-lg bg-white border border-blue-200/80 text-[#1E3A8A] inline-flex items-center justify-center shrink-0 shadow-2xs">
              <CalendarDays className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-slate-900 truncate">
                Lịch trình giảng dạy — {course.code} · {course.name}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums line-clamp-2 sm:line-clamp-1">
                {(() => {
                  const lessons =
                    course.syllabusLessons?.filter((x) => !x.isSectionHeader) || [];
                  const headersCount =
                    course.syllabusLessons?.filter((x) => x.isSectionHeader).length || 0;
                  const totalHrs = lessons.reduce((s, x) => s + (x.totalHours || 0), 0);
                  if (lessons.length > 0) {
                    return `Đề cương đã tách ${lessons.length} bài${headersCount > 0 ? ` (${headersCount} mục lớn/chương không cộng trùng giờ)` : ""}${totalHrs > 0 ? ` · Tổng cột "Tổng số": ${totalHrs} giờ` : ""}`;
                  }
                  return `Đề cương có ${course.chapters.length} mục (khuyên bấm "Phân tích lại đề cương" để tách chính xác Chương / Bài & cột Tổng số giờ)`;
                })()}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onReanalyzeSyllabus && (
              <button
                type="button"
                disabled={isReanalyzing}
                onClick={async () => {
                  setIsReanalyzing(true);
                  setValidationErrors([]);
                  try {
                    await onReanalyzeSyllabus(course);
                    setGenerated(null);
                  } catch (err) {
                    setValidationErrors([
                      err instanceof Error ? err.message : String(err),
                    ]);
                  } finally {
                    setIsReanalyzing(false);
                  }
                }}
                className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-semibold bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg transition-colors disabled:opacity-50"
              >
                {isReanalyzing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {isReanalyzing
                    ? "Đang phân tích..."
                    : "Phân tích lại đề cương"}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ lịch trình giảng dạy"
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4 sm:space-y-5">
          {/* Sub 1: Chọn loại lịch trình & Thu thập đầu vào */}
          <section className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide">
                Sub 1 · Loại lịch trình &amp; Đầu vào
              </h3>
              <span className="text-[11px] text-slate-500">
                Định dạng ngày: <strong className="text-slate-700">DD/MM/YYYY</strong>
              </span>
            </div>

            {/* 2 loại lịch trình: Lý thuyết vs Thực hành */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setScheduleType("theory");
                  setGenerated(null);
                  setValidationErrors([]);
                }}
                className={`p-3 rounded-xl border text-left transition-all ${
                  scheduleType === "theory"
                    ? "bg-blue-50 border-[#1E3A8A] ring-2 ring-[#1E3A8A]/20"
                    : "bg-white border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#1E3A8A]" />
                    <span className="text-xs font-bold text-[#1E3A8A]">
                      Lịch trình môn học Lý thuyết
                    </span>
                  </div>
                  {scheduleType === "theory" && (
                    <CheckCircle2 className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  Cố định theo <strong>thứ lên lớp</strong> trong tuần và phủ nhiều tuần học (mặc định gợi ý <strong>15 tuần</strong>).
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setScheduleType("practice");
                  setGenerated(null);
                  setValidationErrors([]);
                }}
                className={`p-3 rounded-xl border text-left transition-all ${
                  scheduleType === "practice"
                    ? "bg-amber-50 border-amber-600 ring-2 ring-amber-500/20"
                    : "bg-white border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-amber-700" />
                    <span className="text-xs font-bold text-amber-900">
                      Lịch trình môn học Thực hành
                    </span>
                  </div>
                  {scheduleType === "practice" && (
                    <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  Dạy trọn buổi: <strong>Sáng, Chiều hoặc Tối</strong>. Mỗi buổi <strong>4 tiết (4 giờ)</strong>, phủ đủ số buổi/tiết đề cương trong khoảng ngày học.
                </p>
              </button>
            </div>

            {/* Template Upload */}
            <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                  <span className="text-xs font-semibold text-slate-800">
                    Mẫu lịch trình gốc (<span className="font-mono text-[11px]">template_file</span>) *
                  </span>
                  {template && (
                    <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 rounded">
                      {template.columns.length} cột · .{template.fileType}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={isParsingFile}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md transition-colors"
                >
                  {isParsingFile ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {template ? `Đổi mẫu (${template.fileName})` : "Tải mẫu (.docx, .xlsx, .csv, .txt)"}
                  </span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".docx,.xlsx,.xls,.csv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleTemplateUpload(f);
                    e.target.value = "";
                  }}
                />
              </div>

              {template && (
                <div className="space-y-2 pt-1 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-600">
                      Cấu trúc cột gốc (giữ nguyên 100% thứ tự &amp; tên cột):{" "}
                      <strong className="text-slate-900">
                        {template.columns.join(" | ")}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRoleMapping(!showRoleMapping)}
                      className="text-[#1E3A8A] font-semibold hover:underline shrink-0"
                    >
                      {showRoleMapping ? "Ẩn ánh xạ cột" : "Kiểm tra / Chỉnh ánh xạ cột"}
                    </button>
                  </div>

                  {showRoleMapping && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                      {template.columns.map((col, idx) => (
                        <div
                          key={idx}
                          className="p-2 bg-slate-50 border border-slate-200 rounded-md space-y-1"
                        >
                          <div className="text-[11px] font-semibold text-slate-800 truncate" title={col}>
                            Cột {idx + 1}: {col}
                          </div>
                          <select
                            value={template.columnRoles[idx] || "none"}
                            onChange={(e) =>
                              handleRoleChange(
                                idx,
                                e.target.value as ScheduleTemplateFieldRole
                              )
                            }
                            className="w-full px-2 py-1 text-[11px] bg-white border border-slate-300 rounded text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                          >
                            {ROLE_OPTIONS.map((roleKey) => (
                              <option key={roleKey} value={roleKey}>
                                {ROLE_LABELS[roleKey]}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Common Date Range + Room + Lecturer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ngày bắt đầu (DD/MM/YYYY) *
                </label>
                <input
                  type="text"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  placeholder="VD: 12/01/2026"
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ngày kết thúc (DD/MM/YYYY) *
                </label>
                <input
                  type="text"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  placeholder="VD: 30/05/2026"
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {scheduleType === "practice" ? "Xưởng / Phòng thực hành *" : "Phòng học *"}
                </label>
                <input
                  type="text"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder={scheduleType === "practice" ? "VD: Phòng PM1.202" : "VD: Phòng A2.101"}
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Giảng viên phụ trách *
                </label>
                <input
                  type="text"
                  value={lecturer}
                  onChange={(e) => setLecturer(e.target.value)}
                  placeholder="VD: Nguyễn Văn A"
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                />
              </div>
            </div>

            {/* Mode-specific configuration */}
            {scheduleType === "theory" ? (
              <div className="p-3.5 bg-white border border-blue-200 rounded-lg space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1E3A8A]">
                    Cấu hình Lý thuyết: Thứ cố định &amp; Số tuần học
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="text-slate-600">Phủ nhanh:</span>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={plannedWeeks}
                      onChange={(e) =>
                        setPlannedWeeks(Math.max(1, Number(e.target.value) || 15))
                      }
                      aria-label="Số tuần học"
                      className="w-14 px-2 py-1 text-xs border border-slate-300 rounded text-center tabular-nums"
                    />
                    <span className="text-slate-600">tuần</span>
                    <button
                      type="button"
                      onClick={() => handleApplyWeeks(plannedWeeks)}
                      className="px-2.5 py-1 font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded transition-colors"
                    >
                      Tính ngày kết thúc
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  <div className="lg:col-span-2 space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-700">
                      Chọn thứ lên lớp cố định (có thể chọn 1 hoặc nhiều thứ) *
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {DAY_OF_WEEK_OPTIONS.map((opt) => {
                        const checked = theoryDaysOfWeek.includes(opt.value);
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => toggleDayOfWeek(opt.value)}
                            className={`px-3 py-1.5 text-xs rounded-md border font-medium transition-colors ${
                              checked
                                ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                                : "bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Tiết dạy *{" "}
                      <span className="font-normal text-slate-500">
                        ({countPeriodsFromString(periods)} tiết/buổi)
                      </span>
                    </label>
                    <input
                      type="text"
                      value={periods}
                      onChange={(e) => setPeriods(e.target.value)}
                      placeholder="VD: Tiết 1, 2, 3"
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-3.5 bg-white border border-amber-200 rounded-lg space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-900">
                    Cấu hình Thực hành: Chọn buổi học (4 tiết · 4 giờ/buổi)
                  </span>
                  <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded tabular-nums">
                    Đang chọn: {practiceSlots.length} buổi/ngày ({practiceSlots.length * 4} tiết · {practiceSlots.length * 4} giờ/ngày)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(["morning", "afternoon", "evening"] as PracticeSessionSlot[]).map(
                    (slotKey) => {
                      const preset = PRACTICE_SESSION_PRESETS[slotKey];
                      const active = practiceSlots.includes(slotKey);
                      return (
                        <button
                          key={slotKey}
                          type="button"
                          onClick={() => togglePracticeSlot(slotKey)}
                          className={`p-2.5 rounded-lg border text-left transition-colors ${
                            active
                              ? "bg-amber-100/80 border-amber-600 text-amber-950"
                              : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold">{preset.shortLabel}</span>
                            {active && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] opacity-85 mt-0.5 tabular-nums">
                            {preset.defaultPeriodsText}
                          </div>
                        </button>
                      );
                    }
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Các ngày học thực hành trong tuần *
                    </span>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          setPracticeDaysOfWeek(ALL_WEEKDAYS_MON_FRI);
                          setGenerated(null);
                        }}
                        className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 rounded text-slate-700"
                      >
                        T2–T6
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPracticeDaysOfWeek(ALL_WEEKDAYS_MON_SAT);
                          setGenerated(null);
                        }}
                        className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 rounded text-slate-700"
                      >
                        T2–T7
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPracticeDaysOfWeek(ALL_WEEKDAYS_FULL);
                          setGenerated(null);
                        }}
                        className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 rounded text-slate-700"
                      >
                        Cả tuần
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DAY_OF_WEEK_OPTIONS.map((opt) => {
                      const checked = practiceDaysOfWeek.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => toggleDayOfWeek(opt.value)}
                          className={`px-3 py-1.5 text-xs rounded-md border font-medium transition-colors ${
                            checked
                              ? "bg-amber-700 text-white border-amber-700"
                              : "bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {validationErrors.length > 0 && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 rounded-lg space-y-1 text-xs text-red-800"
              >
                <div className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>Thiếu hoặc sai dữ liệu đầu vào:</span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {validationErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="text-[11px] text-slate-500">
                Loại trừ tự động: Tết Dương lịch (01/01), Tết Âm lịch (03 tuần), Giỗ Tổ Hùng Vương (10/03 ÂL), 30/04, 01/05, Quốc khánh (02/09), 20/11, 24/11.
              </div>
              <button
                type="button"
                onClick={handleGenerate}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors"
              >
                <CalendarDays className="w-3.5 h-3.5 text-blue-200" />
                <span>
                  {generated ? "Tính toán lại lịch trình" : "Sinh lịch trình giảng dạy"}
                </span>
              </button>
            </div>
          </section>

          {/* Sub 2: Kết quả & Metadata đối soát */}
          {generated && (
            <section className="space-y-4">
              {/* Metadata đối soát */}
              <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide">
                      Metadata đối soát
                    </h3>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold rounded border ${
                        generated.scheduleType === "practice"
                          ? "bg-amber-50 text-amber-900 border-amber-300"
                          : "bg-blue-50 text-[#1E3A8A] border-blue-200"
                      }`}
                    >
                      {generated.scheduleType === "practice"
                        ? "Thực hành · 4 tiết (4 giờ)/buổi"
                        : "Lý thuyết · Cố định thứ"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Đã xếp: {generated.scheduledCount} / {generated.totalCourseSessions} bài
                      {generated.totalHoursScheduled !== undefined
                        ? ` · ${generated.totalHoursScheduled}${generated.totalHoursFromSyllabus ? `/${generated.totalHoursFromSyllabus}` : ""} giờ (không cộng trùng mục lớn)`
                        : ""}
                    </span>
                    <span className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-medium">
                      Trùng lễ đã đẩy lùi: {matchedHolidays.length} ngày
                    </span>
                  </div>
                </div>

                {generated.warningMessage && (
                  <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-2 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{generated.warningMessage}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-lg space-y-1.5">
                    <div className="font-bold text-amber-900">
                      Ngày lễ trùng lịch học (đã tự động đẩy sang ngày hợp lệ kế tiếp)
                    </div>
                    {matchedHolidays.length === 0 ? (
                      <div className="text-slate-600 text-[11px]">
                        Không có ngày học nào trùng ngày nghỉ lễ.
                      </div>
                    ) : (
                      <ul className="space-y-1 text-[11px] text-amber-950">
                        {matchedHolidays.map((h, i) => (
                          <li key={i} className="flex flex-wrap items-center gap-1">
                            <span className="font-semibold tabular-nums">{h.solarDate}</span>
                            <span className="text-slate-600">({h.lunarDate})</span>
                            <span>— {h.name}</span>
                            {h.pushedToDate ? (
                              <span className="font-semibold text-[#1E3A8A]">
                                → đẩy sang {h.pushedToDate}
                              </span>
                            ) : (
                              <span className="text-red-700">(vượt ngày kết thúc)</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                    <div className="font-bold text-slate-800">
                      Các kỳ nghỉ lễ khác trong khung thời gian [{generated.startDate} – {generated.endDate}]
                    </div>
                    {otherHolidays.length === 0 ? (
                      <div className="text-slate-600 text-[11px]">
                        Không phát sinh kỳ nghỉ lễ khác.
                      </div>
                    ) : (
                      <ul className="space-y-1 text-[11px] text-slate-700">
                        {otherHolidays.map((h, i) => (
                          <li key={i}>
                            <strong className="tabular-nums">{h.solarDate}</strong> ({h.lunarDate}) — {h.name}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>

              {/* 1. Bảng Lịch trình giảng dạy (đúng 100% cấu trúc template_file) */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1E3A8A]">
                    Bảng Lịch trình giảng dạy (Giữ nguyên 100% {generated.template.columns.length} cột mẫu "{generated.template.fileName}")
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleExport()}
                    disabled={isExporting}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors"
                  >
                    {isExporting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>
                      Tải lịch trình theo mẫu gốc (
                      {generated.template.fileType === "xlsx"
                        ? ".xlsx"
                        : generated.template.fileType === "csv"
                          ? ".csv"
                          : ".docx"}
                      )
                    </span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-blue-50 text-[#1E3A8A]">
                      <tr>
                        {generated.template.columns.map((col, ci) => (
                          <th
                            key={ci}
                            className="py-2.5 px-3 border-b border-r last:border-r-0 border-slate-200 font-bold whitespace-nowrap"
                          >
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {generated.rows.map((row, ri) => (
                        <tr
                          key={ri}
                          className={
                            row.isSectionHeader
                              ? "bg-slate-100 font-bold text-[#1E3A8A]"
                              : "hover:bg-slate-50/80 text-slate-800"
                          }
                        >
                          {row.cells.map((cell, ci) => (
                            <td
                              key={ci}
                              className="py-2 px-3 border-r last:border-r-0 border-slate-100 align-top"
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                      {generated.rows.length === 0 && (
                        <tr>
                          <td
                            colSpan={generated.template.columns.length}
                            className="py-6 text-center text-slate-500"
                          >
                            Không có ngày học hợp lệ trong khoảng thời gian đã chọn.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors"
          >
            Đóng
          </button>
          {generated && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onSaveSchedule(course.id, generated);
                  onClose();
                }}
                className="h-9 px-4 text-sm font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors"
              >
                Lưu lịch trình
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveSchedule(course.id, generated);
                  onProceedToStep3(course.id, generated);
                }}
                className="h-9 inline-flex items-center gap-1.5 px-4 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors"
              >
                <span>Lưu &amp; Sang Bước 3</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
