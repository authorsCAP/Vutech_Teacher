import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  RotateCcw,
  Sparkles,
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
  { kind: "lesson_plan", shortLabel: "Mẫu Bài giảng / Giáo án" },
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
    const def = defaults.find((d) => d.kind === selectedKind) || defaults[0];
    const custom = templateData?.customTemplates?.[selectedKind];
    if (custom) {
      setAiInstructions(custom.aiInstructions);
      setContent(custom.content);
      return;
    }
    if (selectedKind === "lesson_plan" && templateData) {
      setAiInstructions(templateData.aiInstructions ?? def.aiInstructions);
      setContent(templateData.content || def.content);
      return;
    }
    setAiInstructions(def.aiInstructions);
    setContent(def.content);
  }, [isOpen, selectedKind, defaults, templateData]);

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
          ? content.trim()
          : templateData?.content || defLp.content,
      source: templateData?.source || "upload",
      fileName: templateData?.fileName,
      aiInstructions:
        selectedKind === "lesson_plan"
          ? aiInstructions.trim()
          : templateData?.aiInstructions || defLp.aiInstructions,
      sectionRules:
        selectedKind === "lesson_plan"
          ? activeDefault.sectionRules
          : templateData?.sectionRules || defLp.sectionRules,
      customTemplates: nextCustoms,
      updatedAt: now,
    };

    onSaveTemplateData(next);
    onNotify(`Đã lưu mô tả AI cho "${activeMeta.shortLabel}".`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Biểu mẫu chuẩn và mô tả cho AI"
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl shadow-xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#1E3A8A] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <h2 className="font-display text-sm sm:text-base font-bold truncate">
              Biểu mẫu chuẩn & Mô tả cho AI
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1 text-blue-200 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
          {/* Chọn mẫu gọn */}
          <div className="flex flex-wrap gap-1.5">
            {COMPACT_FORMS.map((f) => {
              const active = f.kind === selectedKind;
              return (
                <button
                  key={f.kind}
                  type="button"
                  onClick={() => setSelectedKind(f.kind)}
                  className={`px-2.5 py-1.5 rounded-lg border font-semibold transition-colors ${
                    active
                      ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50"
                  }`}
                >
                  {f.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Tải file mẫu trắng */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="font-bold text-slate-900">{activeMeta.shortLabel}</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void downloadBlankTemplateFormDocx({
                    ...activeDefault,
                    content,
                    aiInstructions,
                  }).then((f) => onNotify(`Đã tải mẫu: ${f}`))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-[#1E3A8A] bg-white hover:bg-blue-50 border border-blue-200 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Tải .xlsx</span>
                </button>
              )}
            </div>
          </div>

          {/* 1 ô Mô tả chi tiết cho AI — sạch sẽ, trọng tâm */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ai-template-instructions"
                className="font-bold text-[#1E3A8A]"
              >
                Lời mô tả / Quy tắc cho AI bám theo mẫu này
              </label>
              <button
                type="button"
                onClick={() => {
                  setAiInstructions(activeDefault.aiInstructions);
                  setContent(activeDefault.content);
                }}
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Mặc định</span>
              </button>
            </div>
            <textarea
              id="ai-template-instructions"
              rows={5}
              value={aiInstructions}
              onChange={(e) => setAiInstructions(e.target.value)}
              placeholder="Mô tả ngắn gọn bố cục, văn phong, cách gắn CLO/PLO hoặc yêu cầu bắt buộc để AI chạy ổn định theo đúng form..."
              className="w-full p-3 bg-white border border-slate-300 rounded-xl text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
            />
          </div>

          {/* Xem / sửa khung form (thu gọn mặc định cho đỡ rối) */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setShowRawTemplate(!showRawTemplate)}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 hover:text-[#1E3A8A]"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>
                {showRawTemplate ? "Ẩn khung văn bản mẫu" : "Xem / sửa khung văn bản mẫu"}
              </span>
            </button>
            {showRawTemplate && (
              <textarea
                rows={7}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full p-2.5 font-mono text-[11px] bg-slate-50 border border-slate-300 rounded-xl text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-lg"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Lưu mô tả cho AI</span>
          </button>
        </div>
      </div>
    </div>
  );
};
