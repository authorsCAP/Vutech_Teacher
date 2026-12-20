import React, { useMemo, useRef, useState } from "react";
import { AlertTriangle, Eye, FileCode2, Loader2, Plus, Upload } from "lucide-react";
import { parseObeDocumentFile } from "../../obe/fileParsers";
import { canPerform } from "../../obe/permissions";
import { saveTeachingTemplate } from "../../obe/repository";
import type {
  ObeActor,
  ObeStudioState,
  TemplateKind,
} from "../../obe/types";
import {
  extractTemplatePlaceholders,
  previewTemplateWithSample,
} from "../../obe/validation";

interface ObeTemplatesTabProps {
  state: ObeStudioState;
  actor: ObeActor;
  onChangeState: (next: ObeStudioState) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const TEMPLATE_KIND_LABELS: Record<TemplateKind, string> = {
  schedule: "Lịch trình giảng dạy",
  lesson_plan: "Giáo án theo buổi",
  lecture: "Bài giảng lý thuyết",
  slide: "Slide thuyết trình",
  rubric: "Rubric đánh giá",
  exam: "Đề kiểm tra / Đề thi",
  answer_key: "Đáp án & Hướng dẫn chấm",
};

const SAMPLE_PREVIEW_VALUES: Record<string, string> = {
  COURSE_CODE: "KTPM101",
  COURSE_NAME: "Kiểm thử phần mềm (Minh họa)",
  CREDITS: "3",
  WEEK: "2",
  SESSION_ORDER: "2",
  DURATION_MINUTES: "150",
  LESSON_TITLE: "Thiết kế ca kiểm thử bằng phân lớp tương đương",
  CLO_LIST: "CLO2: Thiết kế test case theo kỹ thuật kiểm thử",
  OBJECTIVES: "Thiết kế được bộ test case theo EP và BVA",
  ACTIVITIES: "1. Ôn tập (15p) | 2. Lý thuyết (55p) | 3. Thực hành (60p) | 4. Tổng kết (20p)",
  ASSESSMENTS: "Bài thực hành lập bảng test case (CLO2)",
  SOURCES: "GiaoTrinh_KiemThuPhanMem_MinhHoa.txt (Trang 12)",
  TERM: "HK1 2026-2027",
  TOTAL_WEEKS: "15",
  SESSIONS_TABLE: "[Bảng 3 buổi giảng minh họa]",
};

export const ObeTemplatesTab: React.FC<ObeTemplatesTabProps> = ({
  state,
  actor,
  onChangeState,
  onNotify,
}) => {
  const canEdit = canPerform(actor, "manage_templates");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<TemplateKind>("lesson_plan");
  const [content, setContent] = useState(
    "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH (VUTECH)\nHọc phần: {{COURSE_CODE}} — {{COURSE_NAME}}\nTuần {{WEEK}} · Buổi {{SESSION_ORDER}} · {{DURATION_MINUTES}} phút\nMục tiêu & CLO: {{CLO_LIST}}\nTiến trình hoạt động:\n{{ACTIVITIES}}\nĐánh giá:\n{{ASSESSMENTS}}\nNguồn trích dẫn:\n{{SOURCES}}"
  );
  const [fontFamily, setFontFamily] = useState("Times New Roman");
  const [fontSizePt, setFontSizePt] = useState(13);
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [isOfficial, setIsOfficial] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [showPreview, setShowPreview] = useState(true);

  const detectedPlaceholders = useMemo(
    () => extractTemplatePlaceholders(content),
    [content]
  );

  const previewResult = useMemo(
    () => previewTemplateWithSample(content, SAMPLE_PREVIEW_VALUES),
    [content]
  );

  const handleUploadTemplateFile = async (file: File) => {
    setIsParsing(true);
    try {
      const parsed = await parseObeDocumentFile(file);
      setFileName(parsed.fileName);
      if (!name.trim()) setName(parsed.fileName.replace(/\.[^.]+$/, ""));
      setContent(parsed.rawText);
      onNotify(
        `Đã đọc nội dung biểu mẫu "${parsed.fileName}". Lưu ý: với mẫu DOCX/PPTX bố cục đồ họa phức tạp, hệ thống ưu tiên giữ cấu trúc sạch có thể chỉnh sửa và cảnh báo nếu có khác biệt nhỏ.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsParsing(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = saveTeachingTemplate(state, actor, {
        id: editingId,
        name,
        kind,
        content,
        fileName,
        isReferenceDefault: !isOfficial,
        noticeLabel: isOfficial
          ? "Biểu mẫu chính thức của đơn vị"
          : "Mẫu tham khảo – cần đơn vị xác nhận",
        fontFamily,
        fontSizePt,
      });
      onChangeState(res.state);
      setEditingId(res.template.id);
      onNotify(
        `Đã lưu biểu mẫu "${res.template.name}" v${res.template.version} (không tự thay đổi các hồ sơ đã duyệt trước đó).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleSelectTemplate = (tplId: string) => {
    const tpl = state.templates.find((t) => t.id === tplId);
    if (!tpl) return;
    setEditingId(tpl.id);
    setName(tpl.name);
    setKind(tpl.kind);
    setContent(tpl.content);
    setFontFamily(tpl.fontFamily);
    setFontSizePt(tpl.fontSizePt);
    setFileName(tpl.fileName);
    setIsOfficial(!tpl.isReferenceDefault);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Danh sách biểu mẫu */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
              M04 · Kho Biểu mẫu ({state.templates.length})
            </h3>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(undefined);
                  setName("");
                  setFileName(undefined);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#1E3A8A] rounded-md"
              >
                <Plus className="w-3 h-3" />
                <span>Mẫu mới</span>
              </button>
            )}
          </div>

          <div className="space-y-2 max-h-[480px] overflow-y-auto">
            {state.templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleSelectTemplate(tpl.id)}
                className={`w-full text-left p-3 rounded-lg border text-xs transition-colors ${
                  editingId === tpl.id
                    ? "bg-blue-50 border-[#1E3A8A]"
                    : "bg-white border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 truncate">{tpl.name}</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 bg-slate-100 rounded">
                    v{tpl.version}
                  </span>
                </div>
                <div className="text-[11px] text-[#1E3A8A] mt-0.5">
                  {TEMPLATE_KIND_LABELS[tpl.kind]} · {tpl.fontFamily} {tpl.fontSizePt}pt
                </div>
                <div
                  className={`text-[10px] mt-1 inline-block px-1.5 py-0.5 rounded font-medium ${
                    tpl.isReferenceDefault
                      ? "bg-amber-100 text-amber-900"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {tpl.noticeLabel}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Trình biên tập biểu mẫu + Placeholder + Preview */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#1E3A8A] flex items-center gap-1.5">
              <FileCode2 className="w-4 h-4" />
              <span>{editingId ? "Chỉnh sửa (tạo phiên bản mới)" : "Tạo Biểu mẫu mới"}</span>
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canEdit || isParsing}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg"
              >
                {isParsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>Tải mẫu (.docx/.pptx/.txt)</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".docx,.pptx,.txt,.md"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadTemplateFile(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => setShowPreview(!showPreview)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 rounded-lg"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{showPreview ? "Ẩn xem thử" : "Xem thử dữ liệu mẫu"}</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Tên biểu mẫu *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Giáo án chuẩn VUTECH 2026"
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phân loại</label>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as TemplateKind)}
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                >
                  {Object.entries(TEMPLATE_KIND_LABELS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Font chữ xuất file</label>
                <input
                  type="text"
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value)}
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Cỡ chữ (pt)</label>
                <input
                  type="number"
                  min={10}
                  max={24}
                  value={fontSizePt}
                  onChange={(e) => setFontSizePt(Number(e.target.value))}
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div className="flex items-end pb-1.5">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isOfficial}
                    onChange={(e) => setIsOfficial(e.target.checked)}
                    disabled={!canEdit}
                    className="accent-[#1E3A8A]"
                  />
                  <span className="font-semibold text-slate-700">
                    Đánh dấu là mẫu chính thức của đơn vị
                  </span>
                </label>
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="font-semibold text-slate-700">
                  Nội dung cấu trúc & Placeholder (nhấp thẻ để chèn)
                </label>
                <span className="text-[11px] text-slate-500">
                  Phát hiện {detectedPlaceholders.length} placeholder
                </span>
              </div>
              <div className="flex flex-wrap gap-1 mb-2">
                {Object.keys(SAMPLE_PREVIEW_VALUES).map((key) => (
                  <button
                    key={key}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setContent((prev) => `${prev} {{${key}}}`)}
                    className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 hover:bg-blue-100 text-[#1E3A8A] border border-slate-200 rounded"
                  >
                    {`{{${key}}}`}
                  </button>
                ))}
              </div>
              <textarea
                rows={7}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                disabled={!canEdit}
                className="w-full p-2.5 font-mono bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!canEdit}
                className="px-4 py-2 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
              >
                Lưu biểu mẫu (tăng phiên bản an toàn)
              </button>
            </div>
          </form>

          {showPreview && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#1E3A8A]">
                  Xem trước với dữ liệu thử (Mẫu Kiểm thử phần mềm)
                </span>
                {previewResult.unfilled.length > 0 ? (
                  <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>
                      Placeholder chưa được điền: {previewResult.unfilled.join(", ")}
                    </span>
                  </span>
                ) : (
                  <span className="text-emerald-700 font-semibold">
                    ✓ Tất cả placeholder đã được điền hợp lệ
                  </span>
                )}
              </div>
              <pre className="whitespace-pre-wrap font-sans text-slate-800 bg-white p-3 border border-slate-200 rounded leading-relaxed">
                {previewResult.rendered}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
