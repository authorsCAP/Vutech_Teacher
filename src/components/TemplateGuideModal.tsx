import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import {
  downloadBlankTemplateFormDocx,
  downloadBlankTemplateFormXlsx,
} from "../obe/exporters";
import { createDefaultReferenceTemplates } from "../obe/storage";
import type { TemplateKind } from "../obe/types";
import type { VutechTemplateData } from "../types/vutech";

interface TemplateGuideModalProps {
  isOpen: boolean;
  initialKind?: TemplateKind;
  templateData: VutechTemplateData | null;
  onClose: () => void;
  onSaveTemplateData: (next: VutechTemplateData) => void;
  onNotify: (msg: string) => void;
}

const COMPACT_FORMS: Array<{
  kind: TemplateKind;
  shortLabel: string;
  xlsxKind?: "plo_clo_matrix" | "schedule" | "question_bank" | "rubric";
}> = [
  { kind: "program_m3", shortLabel: "Mẫu 3 · CTĐT (PLO)" },
  { kind: "syllabus_m4", shortLabel: "Mẫu 4 · Đề cương (CLO)" },
  {
    kind: "plo_clo_matrix",
    shortLabel: "Ma trận PLO–CLO",
    xlsxKind: "plo_clo_matrix",
  },
  { kind: "lesson_plan", shortLabel: "Mẫu Giáo án" },
  { kind: "slide", shortLabel: "Mẫu Slide" },
  { kind: "schedule", shortLabel: "Lịch giảng dạy", xlsxKind: "schedule" },
  { kind: "lab", shortLabel: "Bài tập thực hành" },
  {
    kind: "question_bank",
    shortLabel: "Ngân hàng câu hỏi",
    xlsxKind: "question_bank",
  },
  { kind: "rubric", shortLabel: "Ma trận đánh giá", xlsxKind: "rubric" },
];

export const TemplateGuideModal: React.FC<TemplateGuideModalProps> = ({
  isOpen,
  initialKind = "lesson_plan",
  templateData,
  onClose,
  onSaveTemplateData,
  onNotify,
}) => {
  const defaults = useMemo(() => createDefaultReferenceTemplates("vutech"), []);
  const [selectedKind, setSelectedKind] = useState<TemplateKind>(initialKind);
  const [aiInstructions, setAiInstructions] = useState("");
  const [content, setContent] = useState("");
  const [showRawTemplate, setShowRawTemplate] = useState(false);

  const activeDefault =
    defaults.find((d) => d.kind === selectedKind) || defaults[0];
  const activeMeta =
    COMPACT_FORMS.find((f) => f.kind === selectedKind) || COMPACT_FORMS[3];

  useEffect(() => {
    if (isOpen) {
      setSelectedKind(initialKind);
    }
  }, [isOpen, initialKind]);

  useEffect(() => {
    if (!isOpen) return;
    const custom = templateData?.customTemplates?.[selectedKind];
    if (custom) {
      setAiInstructions(custom.aiInstructions);
      setContent(custom.content);
      return;
    }
    if (selectedKind === "lesson_plan" && templateData) {
      setAiInstructions(templateData.aiInstructions || "");
      setContent(templateData.content || "");
      return;
    }
    // Giữ ô trống sạch để giảng viên đặt chuột vào là gõ ngay (hệ thống tự dùng quy tắc chuẩn nếu bỏ trống)
    setAiInstructions("");
    setContent("");
  }, [isOpen, selectedKind, templateData]);

  if (!isOpen) return null;

  const handleSave = () => {
    const now = Date.now();
    const defLp = defaults.find((d) => d.kind === "lesson_plan") || defaults[0];
    const nextCustoms = {
      ...(templateData?.customTemplates || {}),
      [selectedKind]: {
        content: content.trim(),
        aiInstructions: aiInstructions.trim(),
        sectionRules: activeDefault.sectionRules,
        updatedAt: now,
      },
    };

    const next: VutechTemplateData = {
      content:
        selectedKind === "lesson_plan"
          ? content.trim() || templateData?.content || defLp.content
          : templateData?.content || defLp.content,
      source: templateData?.source || "upload",
      fileName: templateData?.fileName,
      aiInstructions:
        selectedKind === "lesson_plan"
          ? aiInstructions.trim()
          : templateData?.aiInstructions || "",
      sectionRules:
        selectedKind === "lesson_plan"
          ? activeDefault.sectionRules
          : templateData?.sectionRules || defLp.sectionRules,
      customTemplates: nextCustoms,
      updatedAt: now,
    };

    onSaveTemplateData(next);
    onNotify(`Đã lưu cấu hình cho "${activeMeta.shortLabel}".`);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Biểu mẫu chuẩn và mô tả cho AI"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl shadow-xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#1E3A8A] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-5 h-5 text-amber-300 shrink-0" />
            <h2 className="font-display text-base font-bold truncate">
              Biểu mẫu chuẩn &amp; Mô tả cho AI
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 inline-flex items-center justify-center text-blue-100 hover:text-white hover:bg-blue-800 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Chọn biểu mẫu */}
          <div className="flex flex-wrap gap-2">
            {COMPACT_FORMS.map((f) => {
              const active = f.kind === selectedKind;
              return (
                <button
                  key={f.kind}
                  type="button"
                  onClick={() => setSelectedKind(f.kind)}
                  className={`h-9 px-3.5 rounded-lg border text-[13px] font-semibold transition-colors ${
                    active
                      ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-[#1E3A8A]"
                  }`}
                >
                  {f.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Tải biểu mẫu */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="text-sm font-bold text-slate-900">
              {activeMeta.shortLabel}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void downloadBlankTemplateFormDocx({
                    ...activeDefault,
                    content: content.trim() || activeDefault.content,
                    aiInstructions:
                      aiInstructions.trim() || activeDefault.aiInstructions,
                  }).then((f) => onNotify(`Đã tải mẫu: ${f}`))
                }
                className="h-9 inline-flex items-center gap-1.5 px-3.5 text-[13px] font-semibold text-[#1E3A8A] bg-white hover:bg-blue-50 border border-blue-200 rounded-lg"
              >
                <Download className="w-4 h-4" />
                <span>Tải .docx</span>
              </button>
              {activeMeta.xlsxKind && (
                <button
                  type="button"
                  onClick={() =>
                    void downloadBlankTemplateFormXlsx(activeMeta.xlsxKind!).then(
                      (f) => onNotify(`Đã tải mẫu: ${f}`)
                    )
                  }
                  className="h-9 inline-flex items-center gap-1.5 px-3.5 text-[13px] font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Tải .xlsx</span>
                </button>
              )}
            </div>
          </div>

          {/* Ô Mô tả cho AI — trống mặc định, đặt chuột vào là placeholder tự ẩn */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="ai-template-instructions"
                className="text-sm font-bold text-[#1E3A8A]"
              >
                Lời mô tả / Quy tắc cho AI bám theo mẫu này
              </label>
              <button
                type="button"
                onClick={() => setAiInstructions(activeDefault.aiInstructions)}
                className="inline-flex items-center gap-1 text-[13px] font-medium text-[#1E3A8A] hover:underline"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Chèn gợi ý chuẩn</span>
              </button>
            </div>
            <textarea
              id="ai-template-instructions"
              rows={5}
              value={aiInstructions}
              onChange={(e) => setAiInstructions(e.target.value)}
              placeholder="Nhập mô tả chi tiết cho AI (bố cục bắt buộc, văn phong, cách gắn CLO/PLO...). Nếu để trống, AI sẽ tự chạy theo quy tắc chuẩn mặc định."
              className="w-full p-3.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 leading-relaxed focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          {/* Xem / chỉnh khung mẫu (tùy chọn) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowRawTemplate(!showRawTemplate)}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-600 hover:text-[#1E3A8A]"
              >
                <FileText className="w-4 h-4" />
                <span>
                  {showRawTemplate ? "Ẩn khung mẫu" : "Xem / sửa khung văn bản mẫu"}
                </span>
              </button>
              {showRawTemplate && !content && (
                <button
                  type="button"
                  onClick={() => setContent(activeDefault.content)}
                  className="text-[13px] font-medium text-[#1E3A8A] hover:underline"
                >
                  Chèn khung mẫu gốc
                </button>
              )}
            </div>
            {showRawTemplate && (
              <textarea
                rows={7}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Dán khung văn bản mẫu riêng của Khoa/Trường tại đây (để trống nếu dùng mẫu chuẩn sẵn có)..."
                className="w-full p-3.5 font-mono text-[13px] bg-slate-50 border border-slate-300 rounded-xl text-slate-800 leading-relaxed focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-blue-500/20"
              />
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="h-10 inline-flex items-center gap-2 px-5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
          >
            <Check className="w-4 h-4" />
            <span>Lưu cấu hình</span>
          </button>
        </div>
      </div>
    </div>
  );
};
