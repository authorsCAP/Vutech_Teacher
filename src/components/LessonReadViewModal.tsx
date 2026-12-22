import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Film,
  Loader2,
  Lock,
  PencilLine,
  Presentation,
  Volume2,
  X,
} from "lucide-react";
import type {
  ApprovedArtifactItem,
  ArtifactFormatKey,
  DigitalMaterial,
} from "../types/vutech";
import {
  estimateTotalLessonMinutes,
  getFormatDraftStatus,
  getFormatDraftVersion,
  getLessonShortId,
  hydrateMaterialFromApprovedSnapshot,
} from "../utils/lessonVersioning";
import { stripTemplateMarkers } from "../utils/fileReader";

interface LessonReadViewModalProps {
  isOpen: boolean;
  material: DigitalMaterial | null;
  targetFormat: ArtifactFormatKey;
  approvedSnapshot?: ApprovedArtifactItem;
  onClose: () => void;
  onOpenRefine: (material: DigitalMaterial, format: ArtifactFormatKey) => void;
  onDownloadArtifact: (
    material: DigitalMaterial,
    format: ArtifactFormatKey,
    approvedItem?: ApprovedArtifactItem
  ) => Promise<void>;
}

const FORMAT_TITLE: Record<ArtifactFormatKey, { label: string; Icon: React.ComponentType<{ className?: string }> }> = {
  docx: { label: "Tài liệu Word (.docx)", Icon: FileText },
  pptx: { label: "Bộ Slide (.pptx)", Icon: Presentation },
  mp3: { label: "Audio bài giảng (.mp3)", Icon: Volume2 },
  mp4: { label: "Video vi mô 3C (.mp4)", Icon: Film },
};

export const LessonReadViewModal: React.FC<LessonReadViewModalProps> = ({
  isOpen,
  material,
  targetFormat,
  approvedSnapshot,
  onClose,
  onOpenRefine,
  onDownloadArtifact,
}) => {
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isDownloading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isDownloading, onClose]);

  if (!isOpen || !material) return null;

  const displayMat = approvedSnapshot
    ? hydrateMaterialFromApprovedSnapshot(material, approvedSnapshot)
    : material;
  const isApprovedImmutable = Boolean(approvedSnapshot);
  const formatMeta = FORMAT_TITLE[targetFormat];
  const FormatIcon = formatMeta.Icon;

  const shortId = getLessonShortId(material);
  const versionText = approvedSnapshot
    ? `V.${approvedSnapshot.versionNumber}`
    : `V.${getFormatDraftVersion(material, targetFormat)}`;
  const statusText = approvedSnapshot
    ? "Đã kiểm duyệt (Bất biến)"
    : getFormatDraftStatus(material, targetFormat);
  const totalMinutes = estimateTotalLessonMinutes(displayMat);

  const primaryDocs = displayMat.usedPrimaryDocs?.length
    ? displayMat.usedPrimaryDocs.join(", ")
    : displayMat.sourceFileName || "Đề cương Tầng 2";
  const refDocs = displayMat.usedReferenceDocs?.length
    ? displayMat.usedReferenceDocs.join(", ")
    : "Không đính kèm";

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await onDownloadArtifact(material, targetFormat, approvedSnapshot);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Xem học liệu (Read-only)"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDownloading) onClose();
      }}
    >
      <div className="bg-white border border-slate-300 rounded-2xl shadow-2xl w-full max-w-[1080px] h-[94vh] sm:h-[90vh] flex flex-col overflow-hidden animate-slide-up">
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-start justify-between gap-3 shrink-0 ${
            isApprovedImmutable
              ? "bg-emerald-50 border-emerald-200"
              : "bg-[#EDF2FA] border-blue-200/80"
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold bg-blue-50 text-[#1E3A8A] border border-blue-200 px-2 py-0.5 rounded-md">
                <FormatIcon className="w-3.5 h-3.5" />
                <span>.{targetFormat}</span>
              </span>
              <span className="font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-md">
                {shortId}
              </span>
              <span className="font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-md">
                {versionText}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold border ${
                  isApprovedImmutable
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                {isApprovedImmutable ? (
                  <Lock className="w-3 h-3" />
                ) : (
                  <CheckCircle2 className="w-3 h-3 text-slate-500" />
                )}
                <span>{statusText}</span>
              </span>
              {targetFormat === "docx" && (
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Clock className="w-3.5 h-3.5" />
                  {totalMinutes > 0 ? `${totalMinutes} phút` : "Chưa ghi phút"}
                  {displayMat.expectedDurationMinutes
                    ? ` / ${displayMat.expectedDurationMinutes}' lịch`
                    : ""}
                </span>
              )}
            </div>
            <h2 className="mt-2 font-display text-lg font-bold text-slate-900 leading-snug break-words">
              {approvedSnapshot
                ? approvedSnapshot.fileName
                : stripTemplateMarkers(displayMat.lessonTitle)}
            </h2>
            <div className="text-xs text-slate-500 mt-0.5">
              {formatMeta.label} · {displayMat.courseCode} — {displayMat.courseName}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ xem học liệu"
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Metadata bar */}
        <div className="px-4 sm:px-5 py-2.5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-2 text-xs shrink-0">
          <div className="min-w-0 truncate">
            <span className="text-slate-500 font-medium">Tài liệu chính: </span>
            <strong className="text-slate-900">{primaryDocs}</strong>
          </div>
          <div className="min-w-0 truncate">
            <span className="text-slate-500 font-medium">Tham khảo: </span>
            <strong className="text-slate-900">{refDocs}</strong>
          </div>
          <div className="min-w-0 truncate">
            <span className="text-slate-500 font-medium">Lịch dạy: </span>
            <strong className="text-slate-900">
              {displayMat.scheduleDate
                ? `Buổi ${displayMat.sessionNumber || ""} (${displayMat.scheduleDate})`
                : "Chưa gắn lịch"}
            </strong>
          </div>
        </div>

        {/* Body (format-aware read-only viewer) */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5 bg-white text-slate-900 text-sm leading-relaxed">
          {/* DOCX VIEWER */}
          {targetFormat === "docx" && (
            <>
              <section className="space-y-2">
                <h3 className="text-base font-bold text-[#1E3A8A] border-b border-slate-200 pb-1">
                  I. Mục tiêu bài học (CLO / Bloom)
                </h3>
                <ol className="list-decimal pl-6 space-y-1">
                  {(displayMat.lessonObjectives || []).map((obj, idx) => (
                    <li key={idx}>{stripTemplateMarkers(obj)}</li>
                  ))}
                </ol>
              </section>

              {displayMat.mappings?.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-base font-bold text-[#1E3A8A] border-b border-slate-200 pb-1">
                    II. Bảng ánh xạ CLO – PLO
                  </h3>
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead className="bg-blue-50 text-[#1E3A8A]">
                        <tr>
                          <th className="py-2 px-3 border-b border-slate-200">CLO</th>
                          <th className="py-2 px-3 border-b border-slate-200">Mô tả</th>
                          <th className="py-2 px-3 border-b border-slate-200">PLO</th>
                          <th className="py-2 px-3 border-b border-slate-200">Bloom</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {displayMat.mappings.map((m, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-bold whitespace-nowrap">
                              {m.cloCode}
                            </td>
                            <td className="py-2 px-3">{m.cloDescription}</td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {m.ploCodes}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {m.bloomLevel}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              <section className="space-y-4">
                <h3 className="text-base font-bold text-[#1E3A8A] border-b border-slate-200 pb-1">
                  III. Nội dung chi tiết bài giảng
                </h3>
                {(displayMat.lessonSections || []).map((sec, idx) => (
                  <article
                    key={idx}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-bold text-[#1E3A8A]">
                        {idx + 1}. {stripTemplateMarkers(sec.heading)}
                      </h4>
                      {sec.durationMinutes && (
                        <span className="px-2 py-0.5 text-sm font-semibold bg-white border border-slate-300 rounded tabular-nums">
                          {sec.durationMinutes}
                        </span>
                      )}
                    </div>
                    <div className="whitespace-pre-line">
                      {stripTemplateMarkers(sec.content)}
                    </div>
                    {sec.examples?.trim() && (
                      <div className="p-3 bg-white border border-slate-200 rounded-md whitespace-pre-line">
                        <strong className="text-[#1E3A8A]">Ví dụ minh họa: </strong>
                        {stripTemplateMarkers(sec.examples)}
                      </div>
                    )}
                    {sec.keyTakeaways && sec.keyTakeaways.length > 0 && (
                      <div>
                        <div className="font-semibold text-slate-800">
                          Kiến thức – Kỹ năng – Thái độ cần đạt (CLO):
                        </div>
                        <ul className="list-disc pl-6 space-y-0.5 mt-1">
                          {sec.keyTakeaways.map((tk, ti) => (
                            <li key={ti}>{stripTemplateMarkers(tk)}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {sec.speakerNotes?.trim() && (
                      <div className="p-3 bg-amber-50 border border-amber-200 rounded-md whitespace-pre-line">
                        <strong className="text-amber-900">Speaker Notes: </strong>
                        {stripTemplateMarkers(sec.speakerNotes)}
                      </div>
                    )}
                  </article>
                ))}
              </section>

              {displayMat.references?.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-base font-bold text-[#1E3A8A] border-b border-slate-200 pb-1">
                    IV. Tài liệu tham khảo
                  </h3>
                  <ol className="list-decimal pl-6 space-y-1">
                    {displayMat.references.map((r, i) => (
                      <li key={i}>{stripTemplateMarkers(r)}</li>
                    ))}
                  </ol>
                </section>
              )}
            </>
          )}

          {/* PPTX VIEWER */}
          {targetFormat === "pptx" && (
            <div className="space-y-3.5">
              {(displayMat.slides || []).length === 0 ? (
                <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-lg text-slate-600">
                  Chưa có nội dung Slide (.pptx) cho phiên bản này.
                </div>
              ) : (
                (displayMat.slides || []).map((slide, idx) => (
                  <article
                    key={idx}
                    className="p-4 rounded-xl border border-slate-300 bg-slate-50 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                      <h4 className="font-bold text-[#1E3A8A]">
                        Slide {slide.slideNumber || idx + 1}: {slide.title}
                      </h4>
                    </div>
                    <ul className="list-disc pl-6 space-y-1 text-slate-800">
                      {(slide.bullets || []).map((b, bi) => (
                        <li key={bi}>{b}</li>
                      ))}
                    </ul>
                    {slide.visualSuggestion?.trim() && (
                      <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-md text-sm text-blue-950">
                        <strong>Gợi ý hình ảnh / sơ đồ: </strong>
                        {slide.visualSuggestion}
                      </div>
                    )}
                    {slide.speakerNotes?.trim() && (
                      <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-md text-sm text-amber-950 whitespace-pre-line">
                        <strong>Speaker Notes: </strong>
                        {slide.speakerNotes}
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>
          )}

          {/* MP3 VIEWER */}
          {targetFormat === "mp3" && (
            <div className="space-y-4">
              {displayMat.audioDataUrl ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="font-bold text-slate-900">
                    Nghe thử Audio bài giảng
                  </div>
                  <audio
                    controls
                    src={displayMat.audioDataUrl}
                    className="w-full"
                  />
                </div>
              ) : (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                  Bản này chỉ lưu kịch bản lời thoại (.txt), chưa có tệp âm thanh đính kèm.
                </div>
              )}

              <section className="space-y-2">
                <h3 className="font-bold text-[#1E3A8A] border-b border-slate-200 pb-1">
                  Kịch bản lời giảng (Transcript)
                </h3>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg whitespace-pre-line leading-relaxed">
                  {displayMat.audioScript?.trim() || "(Chưa có kịch bản lời thoại)"}
                </div>
              </section>
            </div>
          )}

          {/* MP4 VIEWER */}
          {targetFormat === "mp4" && (
            <div className="space-y-4">
              {displayMat.videoDataUrl ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="font-bold text-[#1E3A8A]">
                    Xem trước Video vi mô 3C
                  </div>
                  <video
                    controls
                    src={displayMat.videoDataUrl}
                    className="w-full max-h-[420px] rounded-lg bg-slate-900"
                  />
                </div>
              ) : (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                  Bản này hiện có kịch bản phân cảnh Video 3C (chưa dựng tệp video).
                </div>
              )}

              <section className="space-y-3">
                <h3 className="font-bold text-[#1E3A8A] border-b border-slate-200 pb-1">
                  Timeline phân cảnh Video 3C ({displayMat.videoScenes?.length || 0} cảnh)
                </h3>
                {(displayMat.videoScenes || []).length === 0 ? (
                  <div className="p-6 text-center bg-slate-50 border border-slate-200 rounded-lg text-slate-500">
                    Chưa có phân cảnh video.
                  </div>
                ) : (
                  (displayMat.videoScenes || []).map((sc, idx) => (
                    <article
                      key={idx}
                      className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-[#1E3A8A]">
                          Cảnh {sc.sceneNumber || idx + 1}: {sc.videoModuleTitle}
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1E3A8A] font-semibold">
                            {sc.stage3C}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-300 font-mono">
                            {sc.duration}
                          </span>
                        </div>
                      </div>
                      <div>
                        <strong className="text-slate-700">Chữ trên màn hình: </strong>
                        {sc.onScreenText}
                      </div>
                      <div className="whitespace-pre-line">
                        <strong className="text-slate-700">Lời thuyết minh: </strong>
                        {sc.voiceover}
                      </div>
                      {sc.imagePrompt && (
                        <div className="text-sm text-slate-600 italic">
                          Gợi ý hình ảnh: {sc.imagePrompt}
                        </div>
                      )}
                    </article>
                  ))
                )}
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-slate-100 border-t border-slate-300 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isDownloading}
            onClick={() => void handleDownload()}
            className={`h-9 inline-flex items-center gap-2 px-4 font-semibold text-white rounded-lg text-sm disabled:opacity-50 transition-colors ${
              isApprovedImmutable
                ? "bg-emerald-700 hover:bg-emerald-800"
                : "bg-[#1E3A8A] hover:bg-[#1E40AF]"
            }`}
          >
            {isDownloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span className="truncate max-w-[260px] sm:max-w-none">
              {isDownloading
                ? "Đang tải..."
                : approvedSnapshot
                  ? `Tải xuống (${approvedSnapshot.fileName})`
                  : `Tải về (.${targetFormat})`}
            </span>
          </button>

          <div className="flex items-center gap-2">
            {!isApprovedImmutable && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRefine(material, targetFormat);
                }}
                className="h-9 inline-flex items-center gap-1.5 px-3.5 font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg text-sm transition-colors"
              >
                <PencilLine className="w-4 h-4" />
                <span>Sửa / Hiệu đính</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg text-sm transition-colors"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
