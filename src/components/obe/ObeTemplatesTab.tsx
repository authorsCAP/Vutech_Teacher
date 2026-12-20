import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Download,
  Eye,
  FileCode2,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import {
  downloadBlankTemplateFormDocx,
  downloadBlankTemplateFormXlsx,
} from "../../obe/exporters";
import { parseObeDocumentFile } from "../../obe/fileParsers";
import { canPerform } from "../../obe/permissions";
import { saveTeachingTemplate } from "../../obe/repository";
import type {
  ObeActor,
  ObeStudioState,
  TemplateKind,
  TemplateSectionRule,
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
  program_m3: "Mẫu 3 · CTĐT & PLO",
  syllabus_m4: "Mẫu 4 · Đề cương & CLO",
  plo_clo_matrix: "Ma trận liên kết PLO–CLO",
  schedule: "Lịch trình giảng dạy",
  lesson_plan: "Giáo án từng buổi",
  lecture: "Bài giảng lý thuyết",
  slide: "Slide bài giảng (PPTX)",
  lab: "Bài tập thực hành / Lab",
  question_bank: "Ngân hàng câu hỏi",
  rubric: "Ma trận đánh giá & Rubric",
  exam: "Đề kiểm tra / Đề thi",
  answer_key: "Đáp án & Hướng dẫn chấm",
};

const EXCEL_SUPPORTED_KINDS = new Set<TemplateKind>([
  "plo_clo_matrix",
  "schedule",
  "question_bank",
  "rubric",
]);

const SAMPLE_PREVIEW_VALUES: Record<string, string> = {
  PROGRAM_CODE: "7480201",
  PROGRAM_NAME: "Công nghệ Thông tin",
  PROGRAM_VERSION: "v2026",
  FACULTY: "Khoa Công nghệ Thông tin",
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
  const initialTpl = state.templates[0];

  const [editingId, setEditingId] = useState<string | undefined>(initialTpl?.id);
  const [name, setName] = useState(initialTpl?.name || "");
  const [kind, setKind] = useState<TemplateKind>(initialTpl?.kind || "lesson_plan");
  const [description, setDescription] = useState(initialTpl?.description || "");
  const [aiInstructions, setAiInstructions] = useState(
    initialTpl?.aiInstructions || ""
  );
  const [sectionRules, setSectionRules] = useState<TemplateSectionRule[]>(
    initialTpl?.sectionRules || []
  );
  const [content, setContent] = useState(
    initialTpl?.content ||
      "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH (VUTECH)\nHọc phần: {{COURSE_CODE}} — {{COURSE_NAME}}\nTuần {{WEEK}} · Buổi {{SESSION_ORDER}} · {{DURATION_MINUTES}} phút\nMục tiêu & CLO: {{CLO_LIST}}\nTiến trình hoạt động:\n{{ACTIVITIES}}\nĐánh giá:\n{{ASSESSMENTS}}\nNguồn trích dẫn:\n{{SOURCES}}"
  );
  const [fontFamily, setFontFamily] = useState(
    initialTpl?.fontFamily || "Times New Roman"
  );
  const [fontSizePt, setFontSizePt] = useState(initialTpl?.fontSizePt || 13);
  const [fileName, setFileName] = useState<string | undefined>(initialTpl?.fileName);
  const [isOfficial, setIsOfficial] = useState(
    initialTpl ? !initialTpl.isReferenceDefault : false
  );
  const [isParsing, setIsParsing] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const [newRuleTitle, setNewRuleTitle] = useState("");
  const [newRuleReq, setNewRuleReq] = useState("");
  const [newRuleExample, setNewRuleExample] = useState("");

  const detectedPlaceholders = useMemo(
    () => extractTemplatePlaceholders(content),
    [content]
  );

  const previewResult = useMemo(
    () => previewTemplateWithSample(content, SAMPLE_PREVIEW_VALUES),
    [content]
  );

  const selectedTemplateObj = editingId
    ? state.templates.find((t) => t.id === editingId)
    : undefined;

  const handleUploadTemplateFile = async (file: File) => {
    setIsParsing(true);
    try {
      const parsed = await parseObeDocumentFile(file);
      setFileName(parsed.fileName);
      if (!name.trim()) setName(parsed.fileName.replace(/\.[^.]+$/, ""));
      setContent(parsed.rawText);
      onNotify(
        `Đã đọc nội dung biểu mẫu "${parsed.fileName}". Hãy bổ sung phần "Mô tả chi tiết để AI hiểu và làm theo" bên dưới để AI sinh đúng chuẩn mẫu này.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsParsing(false);
    }
  };

  const handleAddSectionRule = () => {
    if (!newRuleTitle.trim() || !newRuleReq.trim()) return;
    setSectionRules((prev) => [
      ...prev,
      {
        id: `sr_${Date.now().toString(36)}`,
        title: newRuleTitle.trim(),
        requirement: newRuleReq.trim(),
        example: newRuleExample.trim() || undefined,
      },
    ]);
    setNewRuleTitle("");
    setNewRuleReq("");
    setNewRuleExample("");
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = saveTeachingTemplate(state, actor, {
        id: editingId,
        name,
        kind,
        description,
        aiInstructions,
        sectionRules,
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
        `Đã lưu biểu mẫu "${res.template.name}" v${res.template.version} kèm mô tả chi tiết cho AI (không làm đổi hồ sơ đã duyệt trước đó).`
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
    setDescription(tpl.description || "");
    setAiInstructions(tpl.aiInstructions || "");
    setSectionRules(tpl.sectionRules || []);
    setContent(tpl.content);
    setFontFamily(tpl.fontFamily);
    setFontSizePt(tpl.fontSizePt);
    setFileName(tpl.fileName);
    setIsOfficial(!tpl.isReferenceDefault);
  };

  const handleDownloadFormDocx = async () => {
    const target = selectedTemplateObj || {
      id: "draft_tpl",
      name: name || "Bieu_Mau_OBE",
      kind,
      version: 1,
      status: "draft" as const,
      isReferenceDefault: !isOfficial,
      noticeLabel: isOfficial
        ? "Biểu mẫu chính thức của đơn vị"
        : "Mẫu tham khảo – cần đơn vị xác nhận",
      description,
      aiInstructions,
      sectionRules,
      content,
      placeholders: detectedPlaceholders,
      fontFamily,
      fontSizePt,
      ownerId: actor.uid,
      updatedAt: Date.now(),
    };
    const file = await downloadBlankTemplateFormDocx(target);
    onNotify(`Đã tải form mẫu Word (.docx) kèm bảng đặc tả AI: ${file}`);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Danh sách bộ 9+ biểu mẫu chuẩn */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
              M04 · Kho Biểu mẫu ({state.templates.length})
            </h3>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(undefined);
                  setName("");
                  setDescription("");
                  setAiInstructions("");
                  setSectionRules([]);
                  setFileName(undefined);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#1E3A8A] rounded-md"
              >
                <Plus className="w-3 h-3" />
                <span>Mẫu mới</span>
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Chọn từng biểu mẫu bên dưới để tải file form trắng (.docx/.xlsx) hoặc chỉnh sửa <strong>Mô tả chi tiết để AI hiểu và làm theo</strong>.
          </p>

          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-0.5">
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
                  <span className="font-mono text-[10px] px-1.5 py-0.5 bg-slate-100 rounded shrink-0">
                    v{tpl.version}
                  </span>
                </div>
                <div className="text-[11px] text-[#1E3A8A] mt-0.5">
                  {TEMPLATE_KIND_LABELS[tpl.kind] || tpl.kind} · {tpl.fontFamily} {tpl.fontSizePt}pt
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                      tpl.isReferenceDefault
                        ? "bg-amber-100 text-amber-900"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {tpl.isReferenceDefault ? "Mẫu tham khảo" : "Chính thức"}
                  </span>
                  {(tpl.aiInstructions || tpl.sectionRules.length > 0) && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 font-semibold">
                      <Bot className="w-2.5 h-2.5" />
                      <span>Có mô tả AI ({tpl.sectionRules.length} mục)</span>
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Trình biên tập Biểu mẫu + Mô tả chi tiết cho AI + Đặc tả từng mục */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#1E3A8A] flex items-center gap-1.5">
              <FileCode2 className="w-4 h-4" />
              <span>{editingId ? "Chi tiết Biểu mẫu & Quy tắc cho AI" : "Tạo Biểu mẫu mới"}</span>
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleDownloadFormDocx()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải form .docx</span>
              </button>
              {EXCEL_SUPPORTED_KINDS.has(kind) && (
                <button
                  type="button"
                  onClick={() =>
                    void downloadBlankTemplateFormXlsx(
                      kind as "plo_clo_matrix" | "schedule" | "question_bank" | "rubric"
                    ).then((f) => onNotify(`Đã tải form mẫu Excel: ${f}`))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Tải form .xlsx</span>
                </button>
              )}
              <button
                type="button"
                disabled={!canEdit || isParsing}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg"
              >
                {isParsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>Tải mẫu lên</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".docx,.pptx,.xlsx,.txt,.md"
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
                <span>{showPreview ? "Ẩn xem thử" : "Xem thử"}</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4 text-xs">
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
                <label className="block font-semibold text-slate-700 mb-1">Loại biểu mẫu</label>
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

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Mô tả ngắn mục đích của biểu mẫu
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="VD: Dùng cho giảng viên soạn giáo án từng buổi theo chuẩn đầu ra CLO..."
                disabled={!canEdit}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>

            {/* KHU VỰC MÔ TẢ CHI TIẾT CHO AI HIỂU VÀ LÀM THEO */}
            <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xl space-y-3">
              <div className="flex items-center gap-1.5 font-bold text-purple-950">
                <Bot className="w-4 h-4 text-purple-700 shrink-0" />
                <span>Mô tả chi tiết &amp; Quy tắc bắt buộc để AI hiểu và làm theo</span>
              </div>

              <textarea
                rows={3}
                value={aiInstructions}
                onChange={(e) => setAiInstructions(e.target.value)}
                disabled={!canEdit}
                placeholder="Nhập hướng dẫn chi tiết cho AI: văn phong, quy tắc chia thời lượng, cách trích dẫn nguồn, yêu cầu bắt buộc và điều không được làm khi sinh theo biểu mẫu này..."
                className="w-full p-2.5 bg-white border border-purple-200 rounded-lg text-slate-800 leading-relaxed"
              />

              {/* Đặc tả từng mục trong Form */}
              <div className="space-y-2">
                <div className="font-semibold text-purple-950">
                  Đặc tả chi tiết từng phần trong Form ({sectionRules.length} mục — AI sẽ viết bám sát từng dòng):
                </div>

                {sectionRules.length > 0 && (
                  <div className="space-y-1.5">
                    {sectionRules.map((rule, idx) => (
                      <div
                        key={rule.id}
                        className="p-2.5 bg-white border border-purple-200/80 rounded-lg flex items-start justify-between gap-2"
                      >
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="font-bold text-[#1E3A8A]">
                            {idx + 1}. {rule.title}
                          </div>
                          <div className="text-slate-700">{rule.requirement}</div>
                          {rule.example && (
                            <div className="text-[11px] text-slate-500 italic">
                              Ví dụ: {rule.example}
                            </div>
                          )}
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              setSectionRules((prev) =>
                                prev.filter((r) => r.id !== rule.id)
                              )
                            }
                            className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                            title="Xóa quy tắc mục này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {canEdit && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 pt-1">
                    <input
                      type="text"
                      value={newRuleTitle}
                      onChange={(e) => setNewRuleTitle(e.target.value)}
                      placeholder="Tên mục (VD: 1. Mục tiêu)"
                      className="sm:col-span-3 px-2 py-1.5 bg-white border border-purple-200 rounded-md"
                    />
                    <input
                      type="text"
                      value={newRuleReq}
                      onChange={(e) => setNewRuleReq(e.target.value)}
                      placeholder="Yêu cầu AI viết gì trong mục này..."
                      className="sm:col-span-5 px-2 py-1.5 bg-white border border-purple-200 rounded-md"
                    />
                    <input
                      type="text"
                      value={newRuleExample}
                      onChange={(e) => setNewRuleExample(e.target.value)}
                      placeholder="Ví dụ minh họa (tùy chọn)"
                      className="sm:col-span-3 px-2 py-1.5 bg-white border border-purple-200 rounded-md"
                    />
                    <button
                      type="button"
                      onClick={handleAddSectionRule}
                      className="sm:col-span-1 px-2 py-1.5 font-semibold text-white bg-purple-700 hover:bg-purple-800 rounded-md"
                    >
                      +
                    </button>
                  </div>
                )}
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
                    Mẫu chính thức của đơn vị
                  </span>
                </label>
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="font-semibold text-slate-700">
                  Khung cấu trúc &amp; Placeholder (nhấp thẻ để chèn)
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
                Lưu biểu mẫu &amp; Quy tắc AI (tăng phiên bản an toàn)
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
