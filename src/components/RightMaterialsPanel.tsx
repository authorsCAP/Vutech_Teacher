import React, { useState } from "react";
import {
  BookOpenCheck,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileImage,
  Film,
  FolderArchive,
  Loader2,
  MessageSquare,
  PencilLine,
  Presentation,
  Send,
  Trash2,
  Volume2,
} from "lucide-react";
import type {
  DigitalMaterial,
  MaterialActionMode,
  OutputFormatKey,
  PreviewFormatTab,
} from "../types/vutech";

interface RightMaterialsPanelProps {
  materials: DigitalMaterial[];
  selectedMaterialId: string | null;
  checkedMaterialIds: string[];
  isRunningMaterialAction: boolean;
  isGeneratingSlides: boolean;
  isGeneratingVideo: boolean;
  isGeneratingPdfJpg: boolean;
  isGeneratingAudio: boolean;
  isRenderingMp4: boolean;
  onSelectMaterial: (id: string) => void;
  onToggleCheckedMaterial: (id: string) => void;
  onToggleCheckAll: () => void;
  onRunMaterialAction: (mode: MaterialActionMode, prompt: string) => Promise<void>;
  onDeleteMaterial: (id: string) => void;
  onPreviewFormat: (tab: PreviewFormatTab) => void;
  onDownloadDocx: (
    material: DigitalMaterial,
    audience?: "teacher" | "student"
  ) => Promise<void>;
  onDownloadFullZip?: (material: DigitalMaterial) => Promise<void>;
  onGenerateSlides: () => Promise<void>;
  onDownloadPptx: (material: DigitalMaterial) => Promise<void>;
  onGeneratePdfJpg: () => void;
  onDownloadPdf: (material: DigitalMaterial) => void;
  onGenerateAudio: () => Promise<void>;
  onDownloadAudio: (material: DigitalMaterial) => void;
  onGenerateVideo: () => Promise<void>;
  onRenderMp4: () => Promise<void>;
  onDownloadMp4: (material: DigitalMaterial) => void;
  onDownloadVideoScript: (material: DigitalMaterial) => void;
}

const FORMAT_BADGE: Record<OutputFormatKey, string> = {
  docx: ".docx",
  pptx: ".pptx",
  pdf: ".pdf",
  mp3: ".mp3",
  mp4: ".mp4",
};

export const RightMaterialsPanel: React.FC<RightMaterialsPanelProps> = ({
  materials,
  selectedMaterialId,
  checkedMaterialIds,
  isRunningMaterialAction,
  isGeneratingSlides,
  isGeneratingVideo,
  isGeneratingPdfJpg,
  isGeneratingAudio,
  isRenderingMp4,
  onSelectMaterial,
  onToggleCheckedMaterial,
  onToggleCheckAll,
  onRunMaterialAction,
  onDeleteMaterial,
  onPreviewFormat,
  onDownloadDocx,
  onDownloadFullZip,
  onGenerateSlides,
  onDownloadPptx,
  onGeneratePdfJpg,
  onDownloadPdf,
  onGenerateAudio,
  onDownloadAudio,
  onGenerateVideo,
  onRenderMp4,
  onDownloadMp4,
  onDownloadVideoScript,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [exportingType, setExportingType] = useState<
    "docx" | "docx_sv" | "pptx" | "zip" | null
  >(null);
  const [actionMode, setActionMode] = useState<MaterialActionMode>("ask");
  const [actionPrompt, setActionPrompt] = useState("");

  const selectedMaterial =
    materials.find((m) => m.id === selectedMaterialId) || null;

  const groupedByCourse = materials.reduce<
    Record<string, { label: string; items: DigitalMaterial[] }>
  >((acc, item) => {
    const key = item.courseId || item.courseCode;
    if (!acc[key]) {
      acc[key] = {
        label: `${item.courseCode} — ${item.courseName}`,
        items: [],
      };
    }
    acc[key].items.push(item);
    return acc;
  }, {});

  const handleDocxExport = async (
    mat: DigitalMaterial,
    audience: "teacher" | "student" = "teacher"
  ) => {
    setExportingType(audience === "student" ? "docx_sv" : "docx");
    try {
      await onDownloadDocx(mat, audience);
    } finally {
      setExportingType(null);
    }
  };

  const handlePptxExport = async (mat: DigitalMaterial) => {
    setExportingType("pptx");
    try {
      await onDownloadPptx(mat);
    } finally {
      setExportingType(null);
    }
  };

  const handleZipExport = async (mat: DigitalMaterial) => {
    if (!onDownloadFullZip) return;
    setExportingType("zip");
    try {
      await onDownloadFullZip(mat);
    } finally {
      setExportingType(null);
    }
  };

  const allChecked =
    materials.length > 0 && checkedMaterialIds.length === materials.length;

  const handleTriggerAction = async (mode: MaterialActionMode) => {
    await onRunMaterialAction(mode, actionPrompt);
    if (mode === "edit") {
      setActionPrompt("");
    }
  };

  return (
    <aside
      aria-label="Danh mục học liệu số và xuất đa định dạng"
      className="w-full lg:w-[360px] xl:w-[390px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col overflow-hidden"
    >
      <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <FolderArchive className="w-4 h-4 text-[#1E3A8A]" />
          <h2 className="font-display text-[15px] font-bold text-slate-900">
            Học liệu số &amp; Xuất bản
          </h2>
        </div>
        <div className="flex items-center gap-2.5">
          {materials.length > 0 && (
            <button
              type="button"
              onClick={onToggleCheckAll}
              className="text-[13px] font-semibold text-[#1E3A8A] hover:underline"
            >
              {allChecked ? "Bỏ chọn" : "Chọn tất cả"}
            </button>
          )}
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {materials.length} bài
          </span>
        </div>
      </div>

      {/* DANH MỤC HỌC LIỆU */}
      <div className="p-4 space-y-4 flex-1 overflow-y-auto">
        {materials.length === 0 ? (
          <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              Chưa có học liệu nào
            </p>
            <p className="text-[13px] text-slate-500 leading-relaxed">
              Sau khi chạy 6 AI Agents, bài giảng sẽ xuất hiện tại đây để Hỏi · Đọc · Kiểm · Sửa và xuất tệp.
            </p>
          </div>
        ) : (
          Object.entries(groupedByCourse).map(([groupKey, group]) => (
            <div key={groupKey} className="space-y-2">
              <div className="px-1 text-xs font-bold text-[#1E3A8A] uppercase tracking-wide truncate">
                {group.label}
              </div>
              <div className="space-y-2">
                {group.items.map((item) => {
                  const active = item.id === selectedMaterialId;
                  const checked = checkedMaterialIds.includes(item.id);
                  const passed = item.rubric.passed;
                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border transition-colors ${
                        active
                          ? "bg-blue-50/70 border-[#1E3A8A]"
                          : checked
                            ? "bg-amber-50/50 border-amber-300"
                            : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleCheckedMaterial(item.id)}
                          aria-label={`Tích chọn ${item.lessonTitle}`}
                          className="mt-1 accent-[#1E3A8A] w-4 h-4 shrink-0 cursor-pointer"
                        />

                        <button
                          type="button"
                          onClick={() => onSelectMaterial(item.id)}
                          className="text-left min-w-0 flex-1"
                        >
                          <div className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                            {item.lessonTitle}
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                            <span
                              className={`px-2 py-0.5 rounded-md font-semibold tabular-nums ${
                                passed
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-900"
                              }`}
                            >
                              {item.rubric.totalScore}/{item.rubric.maxScore}
                            </span>
                            <span className="text-slate-500 font-mono tabular-nums">
                              v{item.version}
                            </span>
                            {(item.generatedFormats || ["docx"]).map((fmt) => (
                              <span
                                key={fmt}
                                className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-xs font-mono text-slate-700"
                              >
                                {FORMAT_BADGE[fmt]}
                              </span>
                            ))}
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
                              className="h-8 px-2.5 text-xs font-semibold text-white bg-red-600 rounded-lg"
                            >
                              Xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-8 px-2 text-xs text-slate-600"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            title="Xóa học liệu"
                            className="w-8 h-8 inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-white rounded-lg shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* TÁC VỤ AI: HỎI · ĐỌC · KIỂM · SỬA */}
      {materials.length > 0 && (
        <div className="p-4 border-t border-slate-200 bg-blue-50/50 space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-[#1E3A8A]">
              Tác vụ AI trên bài đã tích chọn
            </span>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              {checkedMaterialIds.length} đã chọn
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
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
                  disabled={isRunningMaterialAction || checkedMaterialIds.length === 0}
                  onClick={() => {
                    setActionMode(key);
                    if (key === "read" || key === "check") {
                      void handleTriggerAction(key);
                    }
                  }}
                  className={`h-9 inline-flex items-center justify-center gap-1 px-2 rounded-lg text-[13px] font-semibold border transition-colors disabled:opacity-45 ${
                    isSelectedMode
                      ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {(actionMode === "ask" || actionMode === "edit") && (
            <div className="flex gap-2">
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
                disabled={isRunningMaterialAction || checkedMaterialIds.length === 0}
                placeholder={
                  actionMode === "ask"
                    ? "Nhập câu hỏi về bài đã tích..."
                    : "Nhập yêu cầu sửa nội dung..."
                }
                className="flex-1 min-w-0 h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-blue-500/20"
              />
              <button
                type="button"
                disabled={
                  isRunningMaterialAction ||
                  checkedMaterialIds.length === 0 ||
                  !actionPrompt.trim()
                }
                onClick={() => void handleTriggerAction(actionMode)}
                className="h-10 inline-flex items-center gap-1.5 px-3.5 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-45 rounded-lg shrink-0"
              >
                {isRunningMaterialAction ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Gửi</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* XUẤT BẢN ĐA ĐỊNH DẠNG */}
      {selectedMaterial && (
        <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-2.5 shrink-0 max-h-[44vh] overflow-y-auto">
          <div className="text-[13px] font-bold text-[#1E3A8A]">
            Xuất bản ({selectedMaterial.courseCode} · v{selectedMaterial.version})
          </div>

          {/* 1. Word */}
          <div className="p-2.5 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>1. Word (.docx)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onPreviewFormat("docx")}
                title="Xem trước"
                className="w-8 h-8 inline-flex items-center justify-center text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <Eye className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void handleDocxExport(selectedMaterial, "teacher")}
                disabled={exportingType === "docx"}
                className="h-8 px-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg disabled:opacity-50"
              >
                {exportingType === "docx" ? "..." : "Bản GV"}
              </button>
              <button
                type="button"
                onClick={() => void handleDocxExport(selectedMaterial, "student")}
                disabled={exportingType === "docx_sv"}
                title="Bản Sinh viên (ẩn đáp án)"
                className="h-8 px-2.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg disabled:opacity-50"
              >
                {exportingType === "docx_sv" ? "..." : "Bản SV"}
              </button>
            </div>
          </div>

          {/* 2. Slide */}
          <div className="p-2.5 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
              <Presentation className="w-4 h-4 text-[#1E3A8A] shrink-0" />
              <span>
                2. Slide (.pptx)
                {selectedMaterial.slides?.length
                  ? ` (${selectedMaterial.slides.length})`
                  : ""}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onPreviewFormat("slides");
                  if (!selectedMaterial.slides?.length) {
                    void onGenerateSlides();
                  }
                }}
                disabled={isGeneratingSlides}
                className="h-8 px-2.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg disabled:opacity-50"
              >
                {isGeneratingSlides ? "..." : selectedMaterial.slides?.length ? "Xem" : "Tạo"}
              </button>
              <button
                type="button"
                onClick={() => void handlePptxExport(selectedMaterial)}
                disabled={exportingType === "pptx" || !selectedMaterial.slides?.length}
                className="h-8 px-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg disabled:opacity-45"
              >
                Tải .pptx
              </button>
            </div>
          </div>

          {/* 3. PDF */}
          <div className="p-2.5 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
              <FileImage className="w-4 h-4 text-[#1E3A8A] shrink-0" />
              <span>3. PDF ảnh JPG</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onPreviewFormat("pdf");
                  if (!selectedMaterial.pdfJpgPages?.length) {
                    onGeneratePdfJpg();
                  }
                }}
                disabled={isGeneratingPdfJpg}
                className="h-8 px-2.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg disabled:opacity-50"
              >
                {isGeneratingPdfJpg ? "..." : selectedMaterial.pdfJpgPages?.length ? "Xem" : "Tạo"}
              </button>
              <button
                type="button"
                onClick={() => onDownloadPdf(selectedMaterial)}
                className="h-8 px-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
              >
                Tải .pdf
              </button>
            </div>
          </div>

          {/* 4. Audio */}
          <div className="p-2.5 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
              <Volume2 className="w-4 h-4 text-[#1E3A8A] shrink-0" />
              <span>4. Audio (.mp3)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onPreviewFormat("audio");
                  if (!selectedMaterial.audioDataUrl) {
                    void onGenerateAudio();
                  }
                }}
                disabled={isGeneratingAudio}
                className="h-8 px-2.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg disabled:opacity-50"
              >
                {isGeneratingAudio ? "..." : selectedMaterial.audioDataUrl ? "Nghe" : "Tạo"}
              </button>
              <button
                type="button"
                onClick={() => onDownloadAudio(selectedMaterial)}
                disabled={!selectedMaterial.audioDataUrl}
                className="h-8 px-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg disabled:opacity-45"
              >
                Tải Audio
              </button>
            </div>
          </div>

          {/* 5. Video 3C */}
          <div className="p-2.5 bg-white border border-slate-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
                <Film className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                <span>5. Video 3C (.mp4)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onPreviewFormat("video");
                    if (!selectedMaterial.videoScenes?.length) {
                      void onGenerateVideo();
                    }
                  }}
                  disabled={isGeneratingVideo}
                  className="h-8 px-2.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg disabled:opacity-50"
                >
                  {isGeneratingVideo ? "..." : "Kịch bản"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPreviewFormat("video");
                    void onRenderMp4();
                  }}
                  disabled={isRenderingMp4}
                  className="h-8 px-2.5 text-xs font-semibold text-slate-900 bg-amber-100 border border-amber-300 hover:bg-amber-200 rounded-lg disabled:opacity-50"
                >
                  {isRenderingMp4 ? "..." : "Dựng .mp4"}
                </button>
              </div>
            </div>
            {(selectedMaterial.videoDataUrl || selectedMaterial.videoScenes?.length) && (
              <div className="flex items-center justify-end gap-1.5">
                {selectedMaterial.videoScenes?.length ? (
                  <button
                    type="button"
                    onClick={() => onDownloadVideoScript(selectedMaterial)}
                    className="h-8 inline-flex items-center gap-1 px-2.5 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Kịch bản .txt</span>
                  </button>
                ) : null}
                {selectedMaterial.videoDataUrl ? (
                  <button
                    type="button"
                    onClick={() => onDownloadMp4(selectedMaterial)}
                    className="h-8 inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tải Video</span>
                  </button>
                ) : null}
              </div>
            )}
          </div>

          {onDownloadFullZip && (
            <button
              type="button"
              disabled={exportingType === "zip"}
              onClick={() => void handleZipExport(selectedMaterial)}
              className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-xl"
            >
              <FolderArchive className="w-4 h-4" />
              <span>
                {exportingType === "zip" ? "Đang nén..." : "Tải trọn bộ hồ sơ (.zip)"}
              </span>
            </button>
          )}
        </div>
      )}
    </aside>
  );
};
