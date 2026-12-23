import React, { useEffect, useRef, useState } from "react";
import {
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Film,
  FolderArchive,
  GripHorizontal,
  Loader2,
  MessageSquare,
  PencilLine,
  Plus,
  Presentation,
  Search,
  Send,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import type {
  ApprovedArtifactItem,
  ArtifactFormatKey,
  CourseItem,
  DigitalMaterial,
  MaterialActionMode,
} from "../types/vutech";
import {
  getAvailableArtifactFormats,
  getFormatDraftStatus,
  getFormatDraftVersion,
  getLessonShortId,
} from "../utils/lessonVersioning";

interface RightMaterialsPanelProps {
  materials: DigitalMaterial[];
  courses: CourseItem[];
  selectedMaterialId: string | null;
  checkedMaterialIds: string[];
  isRunningMaterialAction: boolean;
  isGeneratingSlides: boolean;
  isGeneratingVideo: boolean;
  isGeneratingAudio: boolean;
  isRenderingMp4: boolean;
  desktopWidthPx?: number;
  onSelectMaterial: (id: string) => void;
  onToggleCheckedMaterial: (id: string) => void;
  onToggleCheckAll: () => void;
  onRunMaterialAction: (mode: MaterialActionMode, prompt: string) => Promise<void>;
  onDeleteMaterial: (id: string) => void;
  onOpenReadView: (
    material: DigitalMaterial,
    format: ArtifactFormatKey,
    approvedItem?: ApprovedArtifactItem
  ) => void;
  onOpenRefineModal: (material: DigitalMaterial, format: ArtifactFormatKey) => void;
  onDownloadArtifact: (
    material: DigitalMaterial,
    format: ArtifactFormatKey,
    approvedItem?: ApprovedArtifactItem
  ) => Promise<void>;
  onGenerateSlidesFor: (material: DigitalMaterial) => Promise<void>;
  onGenerateAudioFor: (material: DigitalMaterial) => Promise<void>;
  onGenerateVideoFor: (material: DigitalMaterial) => Promise<void>;
}

const SPLIT_STORAGE_KEY = "vutech_panel3_split_ratio";

const FORMAT_META: Record<
  ArtifactFormatKey,
  {
    label: string;
    extLabel: string;
    badgeClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  docx: {
    label: "Word",
    extLabel: ".docx",
    badgeClass: "bg-blue-50 text-[#1E3A8A] border-blue-200",
    Icon: FileText,
  },
  pptx: {
    label: "Slide",
    extLabel: ".pptx",
    badgeClass: "bg-slate-100 text-slate-800 border-slate-200",
    Icon: Presentation,
  },
  mp3: {
    label: "Audio",
    extLabel: ".mp3",
    badgeClass: "bg-slate-100 text-slate-800 border-slate-200",
    Icon: Volume2,
  },
  mp4: {
    label: "Video 3C",
    extLabel: ".mp4",
    badgeClass: "bg-slate-100 text-slate-800 border-slate-200",
    Icon: Film,
  },
};

export const RightMaterialsPanel: React.FC<RightMaterialsPanelProps> = ({
  materials,
  courses,
  selectedMaterialId,
  checkedMaterialIds,
  isRunningMaterialAction,
  isGeneratingSlides,
  isGeneratingVideo,
  isGeneratingAudio,
  isRenderingMp4,
  desktopWidthPx,
  onSelectMaterial,
  onToggleCheckedMaterial,
  onToggleCheckAll,
  onRunMaterialAction,
  onDeleteMaterial,
  onOpenReadView,
  onOpenRefineModal,
  onDownloadArtifact,
  onGenerateSlidesFor,
  onGenerateAudioFor,
  onGenerateVideoFor,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [courseFilterId, setCourseFilterId] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "approved" | "passed">("all");
  const [showBatchActions, setShowBatchActions] = useState(false);
  const [actionMode, setActionMode] = useState<MaterialActionMode>("ask");
  const [actionPrompt, setActionPrompt] = useState("");
  const [expandedApprovedIds, setExpandedApprovedIds] = useState<Record<string, boolean>>({});
  const [areaARatio, setAreaARatio] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(SPLIT_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 0.22 && saved <= 0.78) {
        return saved;
      }
    } catch {
      // Ignore storage failures
    }
    return 0.54;
  });

  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingSplitRef = useRef(false);

  // Auto-expand any lesson that has newly added approved artifacts
  useEffect(() => {
    setExpandedApprovedIds((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const m of materials) {
        if ((m.approvedArtifacts?.length || 0) > 0 && next[m.id] === undefined) {
          next[m.id] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [materials]);

  useEffect(() => {
    const handleMouseMove = (ev: MouseEvent) => {
      if (!isDraggingSplitRef.current || !splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      if (rect.height < 120) return;
      const raw = (ev.clientY - rect.top) / rect.height;
      const clamped = Math.max(0.22, Math.min(0.78, raw));
      setAreaARatio(clamped);
    };

    const handleMouseUp = () => {
      if (!isDraggingSplitRef.current) return;
      isDraggingSplitRef.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      try {
        localStorage.setItem(SPLIT_STORAGE_KEY, String(areaARatio));
      } catch {
        // Ignore storage failures
      }
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [areaARatio]);

  const startVerticalDrag = (ev: React.MouseEvent) => {
    ev.preventDefault();
    isDraggingSplitRef.current = true;
    document.body.style.cursor = "row-resize";
    document.body.style.userSelect = "none";
  };

  const handleDownloadClick = async (
    key: string,
    mat: DigitalMaterial,
    format: ArtifactFormatKey,
    approvedItem?: ApprovedArtifactItem
  ) => {
    setDownloadingKey(key);
    try {
      await onDownloadArtifact(mat, format, approvedItem);
    } finally {
      setDownloadingKey((curr) => (curr === key ? null : curr));
    }
  };

  const handleTriggerAction = async (mode: MaterialActionMode) => {
    await onRunMaterialAction(mode, actionPrompt);
    if (mode === "edit") {
      setActionPrompt("");
    }
  };

  const allChecked =
    materials.length > 0 && checkedMaterialIds.length === materials.length;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredMaterials = materials.filter((m) => {
    if (courseFilterId !== "all" && m.courseId !== courseFilterId) {
      return false;
    }
    if (statusFilter === "approved" && (m.approvedArtifacts?.length || 0) === 0) {
      return false;
    }
    if (statusFilter === "passed" && !m.rubric?.passed) {
      return false;
    }
    if (normalizedQuery) {
      return (
        m.lessonTitle.toLowerCase().includes(normalizedQuery) ||
        m.courseCode.toLowerCase().includes(normalizedQuery) ||
        m.courseName.toLowerCase().includes(normalizedQuery)
      );
    }
    return true;
  });

  const filterCourseOptions = (() => {
    const map = new Map<string, string>();
    courses.forEach((c) => map.set(c.id, `${c.code} — ${c.name}`));
    materials.forEach((m) => {
      if (!map.has(m.courseId)) {
        map.set(m.courseId, `${m.courseCode} — ${m.courseName}`);
      }
    });
    return Array.from(map.entries());
  })();

  // Approved snapshots grouped by lesson (newest approved item on top)
  const approvedGroups = filteredMaterials
    .map((mat) => {
      const items = [...(mat.approvedArtifacts || [])].sort(
        (a, b) => b.approvedAt - a.approvedAt || b.versionNumber - a.versionNumber
      );
      return { mat, items };
    })
    .filter((g) => g.items.length > 0);

  const totalApprovedCount = approvedGroups.reduce(
    (sum, g) => sum + g.items.length,
    0
  );

  const totalActiveCards = materials.reduce(
    (sum, m) => sum + getAvailableArtifactFormats(m).length,
    0
  );

  return (
    <aside
      aria-label="Học liệu số và Xuất bản VUTECH"
      style={
        desktopWidthPx
          ? ({ "--right-panel-w": `${desktopWidthPx}px` } as React.CSSProperties)
          : undefined
      }
      className="w-full lg:w-[305px] xl:w-[var(--right-panel-w,355px)] lg:h-full shrink-0 bg-[#F4F7F6] border-t lg:border-t-0 lg:border-l border-emerald-200/70 flex flex-col lg:overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-emerald-200/70 bg-[#E8F1EE] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <FolderArchive className="w-4 h-4 text-emerald-800 shrink-0" />
            <h2 className="font-display text-base leading-tight font-semibold text-slate-900 truncate">
              Học liệu &amp; Xuất bản
            </h2>
          </div>
          {materials.length > 0 && (
            <button
              type="button"
              onClick={onToggleCheckAll}
              className="text-xs font-semibold text-[#1E3A8A] hover:underline shrink-0 whitespace-nowrap"
            >
              {allChecked ? "Bỏ chọn" : "Chọn tất cả"}
            </button>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 tabular-nums">
          <span>{materials.length} bài giảng</span>
          <span>·</span>
          <span>{totalActiveCards} học liệu</span>
          <span>·</span>
          <span className="text-emerald-700 font-semibold">
            {totalApprovedCount} đã duyệt
          </span>
        </div>
        {materials.length > 0 && (
          <div className="mt-2 space-y-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nhanh theo tên bài hoặc mã môn..."
                aria-label="Tìm kiếm học liệu"
                className="w-full h-8 pl-8 pr-7 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-blue-500/15 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {filterCourseOptions.length > 1 && (
              <select
                value={courseFilterId}
                onChange={(e) => setCourseFilterId(e.target.value)}
                aria-label="Lọc học liệu theo học phần"
                className="w-full h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
              >
                <option value="all">Tất cả học phần ({materials.length} bài)</option>
                {filterCourseOptions.map(([cId, label]) => (
                  <option key={cId} value={cId}>
                    {label}
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center gap-1">
              {(
                [
                  { key: "all" as const, label: "Tất cả" },
                  { key: "passed" as const, label: "Đạt ≥21đ" },
                  { key: "approved" as const, label: "Đã duyệt" },
                ]
              ).map((chip) => {
                const active = statusFilter === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setStatusFilter(chip.key)}
                    className={`flex-1 h-7 px-2 text-[11px] font-semibold rounded-md border transition-colors ${
                      active
                        ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Resizable vertical split container for Area A & Area B */}
      <div
        ref={splitContainerRef}
        className="flex-1 min-h-0 flex flex-col lg:overflow-hidden"
      >
        {/* KHU VỰC A: DANH SÁCH HỌC LIỆU ĐANG XỬ LÝ (ACTIVE WORKSPACE) */}
        <section
          aria-label="Khu vực A: Danh sách Học liệu đang xử lý"
          style={
            {
              "--area-a-basis": `${Math.round(areaARatio * 100)}%`,
            } as React.CSSProperties
          }
          className="lg:basis-[var(--area-a-basis,54%)] lg:shrink-0 lg:min-h-[150px] flex flex-col lg:overflow-hidden bg-[#F5F8F7]"
        >
          <div className="px-3.5 py-2 bg-[#EEF3F7] border-b border-slate-200/90 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-[#1E3A8A] shrink-0" />
              <span className="truncate">Đang xử lý (Bản nháp)</span>
            </span>
            <span className="px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 tabular-nums shrink-0">
              {totalActiveCards}
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5">
            {materials.length === 0 ? (
              <div className="p-5 bg-white border border-dashed border-slate-300 rounded-xl text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-700">
                  Chưa có học liệu nào được tạo
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Chạy 6 AI Agents ở cột trái để sinh bản nháp (.docx mặc định) và tạo thêm .pptx, .mp3, .mp4 khi cần.
                </p>
              </div>
            ) : filteredMaterials.length === 0 ? (
              <div className="p-4 bg-white border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                Không tìm thấy học liệu khớp từ khóa "{searchQuery}".
              </div>
            ) : (
              filteredMaterials.map((item) => {
                const isLessonSelected = item.id === selectedMaterialId;
                const isLessonChecked = checkedMaterialIds.includes(item.id);
                const formats = getAvailableArtifactFormats(item);
                const missingFormats = (
                  ["pptx", "mp3", "mp4"] as ArtifactFormatKey[]
                ).filter((f) => !formats.includes(f));
                const shortId = getLessonShortId(item);

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-2.5 space-y-2 transition-all ${
                      isLessonSelected
                        ? "bg-white border-[#1E3A8A] ring-2 ring-[#1E3A8A]/12 shadow-sm"
                        : "bg-white border-slate-200/90 hover:border-slate-300 shadow-2xs"
                    }`}
                  >
                    {/* Lesson group header */}
                    <div className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={isLessonChecked}
                        onChange={() => onToggleCheckedMaterial(item.id)}
                        aria-label={`Tích chọn bài giảng ${item.lessonTitle}`}
                        className="mt-0.5 accent-[#1E3A8A] w-3.5 h-3.5 shrink-0 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => onSelectMaterial(item.id)}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-mono">
                          <span className="font-bold text-[#1E3A8A]">
                            {item.courseCode}
                          </span>
                          <span>·</span>
                          <span>{shortId}</span>
                          <span className="ml-auto font-sans font-semibold tabular-nums text-emerald-800">
                            {item.rubric.totalScore}/{item.rubric.maxScore}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                          {item.lessonTitle}
                        </div>
                      </button>

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteMaterial(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-0.5 text-[11px] font-semibold text-white bg-red-600 rounded"
                          >
                            Xóa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-1.5 py-0.5 text-[11px] text-slate-600"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          title="Xóa bài giảng"
                          className="p-1 text-slate-400 hover:text-red-600 rounded shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Uniform card per available format (.docx, .pptx, .mp3, .mp4) */}
                    <div className="space-y-1.5">
                      {formats.map((fmt) => {
                        const meta = FORMAT_META[fmt];
                        const FormatIcon = meta.Icon;
                        const draftV = getFormatDraftVersion(item, fmt);
                        const draftStatus = getFormatDraftStatus(item, fmt);
                        const dlKey = `draft_${item.id}_${fmt}`;
                        const isDownloading = downloadingKey === dlKey;

                        return (
                          <div
                            key={fmt}
                            className="p-2 bg-white border border-slate-200 rounded-md shadow-xs space-y-1.5"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-bold rounded border shrink-0 ${meta.badgeClass}`}
                              >
                                <FormatIcon className="w-3 h-3" />
                                <span>{meta.extLabel}</span>
                              </span>
                              <span className="text-xs font-semibold text-slate-800 truncate flex-1">
                                {item.lessonTitle}
                              </span>
                              <span className="font-mono text-[11px] font-bold text-[#1E3A8A] shrink-0">
                                V.{draftV}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 text-[11px] font-semibold rounded shrink-0 ${
                                  draftStatus === "Đang sửa"
                                    ? "bg-amber-100 text-amber-900"
                                    : "bg-slate-200 text-slate-700"
                                }`}
                              >
                                {draftStatus}
                              </span>
                            </div>

                            {/* 03 identical buttons: Xem | Sửa | Tải về */}
                            <div className="grid grid-cols-3 gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectMaterial(item.id);
                                  onOpenReadView(item, fmt);
                                }}
                                className="h-8 inline-flex items-center justify-center gap-1 px-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                <span>Xem</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectMaterial(item.id);
                                  onOpenRefineModal(item, fmt);
                                }}
                                className="h-8 inline-flex items-center justify-center gap-1 px-2 rounded-lg text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors"
                              >
                                <PencilLine className="w-3.5 h-3.5 shrink-0" />
                                <span>Sửa AI</span>
                              </button>
                              <button
                                type="button"
                                disabled={isDownloading}
                                onClick={() =>
                                  void handleDownloadClick(dlKey, item, fmt)
                                }
                                className="h-8 inline-flex items-center justify-center gap-1 px-2 rounded-lg text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 transition-colors"
                              >
                                {isDownloading ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                ) : (
                                  <Download className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>Tải về</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Optional on-demand generators for unchecked formats */}
                    {missingFormats.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <span className="text-[11px] text-slate-500 mr-0.5">
                          Tạo thêm:
                        </span>
                        {missingFormats.map((mf) => {
                          const busy =
                            (mf === "pptx" && isGeneratingSlides) ||
                            (mf === "mp3" && isGeneratingAudio) ||
                            (mf === "mp4" && (isGeneratingVideo || isRenderingMp4));
                          return (
                            <button
                              key={mf}
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                onSelectMaterial(item.id);
                                if (mf === "pptx") void onGenerateSlidesFor(item);
                                else if (mf === "mp3") void onGenerateAudioFor(item);
                                else void onGenerateVideoFor(item);
                              }}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-semibold text-[#1E3A8A] bg-white border border-blue-200 hover:bg-blue-50 rounded disabled:opacity-50"
                            >
                              {busy ? (
                                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                              ) : (
                                <Plus className="w-2.5 h-2.5" />
                              )}
                              <span>.{mf}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Collapsible batch AI actions */}
          {materials.length > 0 && (
            <div className="border-t border-slate-200 bg-blue-50/60 shrink-0">
              <button
                type="button"
                onClick={() => setShowBatchActions((v) => !v)}
                className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-bold text-[#1E3A8A] hover:bg-blue-100/60"
              >
                <span>
                  Tác vụ AI hàng loạt ({checkedMaterialIds.length} đã tích)
                </span>
                <span>{showBatchActions ? "Thu gọn" : "Mở rộng"}</span>
              </button>
              {showBatchActions && (
                <div className="px-3 pb-2 space-y-1.5">
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { key: "ask", label: "Hỏi", Icon: MessageSquare },
                        { key: "read", label: "Đọc", Icon: BookOpenCheck },
                        { key: "check", label: "Kiểm", Icon: FileCheck2 },
                        { key: "edit", label: "Sửa", Icon: PencilLine },
                      ] as const
                    ).map(({ key, label, Icon }) => {
                      const isSelectedMode = actionMode === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={
                            isRunningMaterialAction ||
                            checkedMaterialIds.length === 0
                          }
                          onClick={() => {
                            setActionMode(key);
                            if (key === "read" || key === "check") {
                              void handleTriggerAction(key);
                            }
                          }}
                          className={`inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded text-xs font-semibold border transition-colors disabled:opacity-45 ${
                            isSelectedMode
                              ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                              : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                  {(actionMode === "ask" || actionMode === "edit") && (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={actionPrompt}
                        onChange={(e) => setActionPrompt(e.target.value)}
                        onKeyDown={(e) => {
                          if (
                            e.key === "Enter" &&
                            actionPrompt.trim() &&
                            checkedMaterialIds.length > 0
                          ) {
                            void handleTriggerAction(actionMode);
                          }
                        }}
                        disabled={
                          isRunningMaterialAction ||
                          checkedMaterialIds.length === 0
                        }
                        placeholder={
                          actionMode === "ask"
                            ? "Nhập câu hỏi cho các bài đã tích..."
                            : "Nhập yêu cầu sửa hàng loạt..."
                        }
                        className="flex-1 min-w-0 px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                      />
                      <button
                        type="button"
                        disabled={
                          isRunningMaterialAction ||
                          checkedMaterialIds.length === 0 ||
                          !actionPrompt.trim()
                        }
                        onClick={() => void handleTriggerAction(actionMode)}
                        className="h-8 inline-flex items-center gap-1 px-3 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-45 rounded-lg shrink-0 transition-colors"
                      >
                        {isRunningMaterialAction ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Send className="w-3 h-3" />
                        )}
                        <span>Gửi</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* DRAGGABLE HORIZONTAL SPLITTER BETWEEN AREA A & AREA B */}
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Kéo thả điều chỉnh chiều cao Khu vực A và Khu vực B"
          onMouseDown={startVerticalDrag}
          className="hidden lg:flex h-2 shrink-0 bg-slate-200/80 hover:bg-[#1E3A8A]/25 border-y border-slate-200 items-center justify-center cursor-row-resize transition-colors select-none group"
        >
          <GripHorizontal className="w-4 h-3 text-slate-400 group-hover:text-[#1E3A8A]" />
        </div>

        {/* KHU VỰC B: KẾT QUẢ BÀI GIẢNG (ĐƯỢC KIỂM DUYỆT) */}
        <section
          aria-label="Khu vực B: Kết quả bài giảng được kiểm duyệt"
          className="lg:flex-1 lg:min-h-[140px] flex flex-col bg-emerald-50/55 border-t lg:border-t-0 border-emerald-200/80 lg:overflow-hidden"
        >
          <div className="px-3.5 py-2 bg-emerald-100/80 border-b border-emerald-200/90 text-emerald-950 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-semibold flex items-center gap-1.5 truncate">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="truncate">
                Đã kiểm duyệt (Xuất bản)
              </span>
            </span>
            <span className="px-1.5 py-0.5 rounded-md bg-white/90 border border-emerald-200 text-[11px] font-semibold text-emerald-800 tabular-nums shrink-0">
              {totalApprovedCount}
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
            {approvedGroups.length === 0 ? (
              <div className="p-4 bg-white border border-emerald-200 rounded-lg text-center space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">
                  Chưa có phiên bản nào được kiểm duyệt
                </p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Bấm <strong>[Sửa]</strong> ở Khu vực A → kiểm tra &amp; hiệu đính → bấm{" "}
                  <strong>[Duyệt &amp; Đóng]</strong> để lưu bản bất biến (TenBaiGiang_V.x.ext) tại đây.
                </p>
              </div>
            ) : (
              approvedGroups.map(({ mat, items }) => {
                const isOpen = expandedApprovedIds[mat.id] ?? true;
                return (
                  <div
                    key={mat.id}
                    className="bg-white border border-emerald-200 rounded-lg overflow-hidden shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedApprovedIds((prev) => ({
                          ...prev,
                          [mat.id]: !isOpen,
                        }))
                      }
                      className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left bg-emerald-50/70 hover:bg-emerald-100/60 transition-colors"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-emerald-800 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-emerald-800 shrink-0" />
                        )}
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {mat.lessonTitle}
                        </span>
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-200/80 text-emerald-950 text-[11px] font-bold tabular-nums shrink-0">
                        {items.length} bản
                      </span>
                    </button>

                    {isOpen && (
                      <div className="divide-y divide-slate-100">
                        {items.map((apr) => {
                          const meta = FORMAT_META[apr.format];
                          const FormatIcon = meta.Icon;
                          const dlKey = `apr_${apr.id}`;
                          const isDownloading = downloadingKey === dlKey;

                          return (
                            <div
                              key={apr.id}
                              className="px-2.5 py-2 space-y-1.5 bg-white hover:bg-slate-50/80"
                            >
                              <div className="flex items-start gap-2 min-w-0">
                                <span
                                  className={`mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-bold rounded border shrink-0 ${meta.badgeClass}`}
                                >
                                  <FormatIcon className="w-3 h-3" />
                                  <span>V.{apr.versionNumber}</span>
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div
                                    className="font-mono text-[11px] font-semibold text-slate-900 break-all leading-snug"
                                    title={apr.fileName}
                                  >
                                    {apr.fileName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 tabular-nums mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                    <span>
                                      Duyệt:{" "}
                                      {new Date(apr.approvedAt).toLocaleString("vi-VN", {
                                        day: "2-digit",
                                        month: "2-digit",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}
                                    </span>
                                    {apr.appliedTemplateName && (
                                      <span className="text-emerald-800 font-medium break-all">
                                        · Mẫu: {apr.appliedTemplateName}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* 02 mandatory buttons: Xem & Tải xuống */}
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenReadView(mat, apr.format, apr)
                                  }
                                  className="h-8 inline-flex items-center justify-center gap-1 px-2 rounded-md text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5 shrink-0" />
                                  <span>Xem</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isDownloading}
                                  onClick={() =>
                                    void handleDownloadClick(
                                      dlKey,
                                      mat,
                                      apr.format,
                                      apr
                                    )
                                  }
                                  className="h-8 inline-flex items-center justify-center gap-1 px-2 rounded-md text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 transition-colors"
                                >
                                  {isDownloading ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                  ) : (
                                    <Download className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  <span>Tải xuống</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </aside>
  );
};
