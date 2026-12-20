import React, { useMemo, useRef, useState } from "react";
import {
  Check,
  Download,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { aiExtractProgramPlos, isAiConfigured } from "../../obe/aiService";
import { downloadBlankTemplateFormDocx } from "../../obe/exporters";
import {
  heuristicExtractPlosFromText,
  parseObeDocumentFile,
} from "../../obe/fileParsers";
import { canPerform } from "../../obe/permissions";
import {
  createProgramWithVersion,
  deleteProgramOutcome,
  upsertProgramOutcome,
} from "../../obe/repository";
import type {
  MappingScale,
  ObeActor,
  ObeStudioState,
  PloCategory,
} from "../../obe/types";

interface ObeProgramsTabProps {
  state: ObeStudioState;
  actor: ObeActor;
  onChangeState: (next: ObeStudioState) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

interface StagedPloDraft {
  code: string;
  description: string;
  category: PloCategory;
  pageOrSection: string;
  origin: "extracted" | "ai_suggested" | "manual";
}

const CATEGORY_LABELS: Record<PloCategory, string> = {
  "": "Chưa phân nhóm",
  knowledge: "Kiến thức",
  skill: "Kỹ năng",
  attitude: "Thái độ",
  autonomy: "Năng lực tự chủ",
};

export const ObeProgramsTab: React.FC<ObeProgramsTabProps> = ({
  state,
  actor,
  onChangeState,
  onNotify,
}) => {
  const canEdit = canPerform(actor, "manage_programs");
  const tplM3 = state.templates.find((t) => t.kind === "program_m3");
  const [selectedPvId, setSelectedPvId] = useState(
    () => state.programVersions[0]?.id || ""
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<PloCategory | "all">("all");

  // Form tạo CTĐT / phiên bản mới
  const [progCode, setProgCode] = useState("");
  const [progName, setProgName] = useState("");
  const [managingUnit, setManagingUnit] = useState(actor.orgUnit);
  const [progVersion, setProgVersion] = useState("v1.0");
  const [effectiveYear, setEffectiveYear] = useState(String(new Date().getFullYear()));
  const [mappingScale, setMappingScale] = useState<MappingScale>("IRM");

  // Upload + Preview song song (Mẫu 3)
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [previewFileName, setPreviewFileName] = useState("");
  const [previewRawText, setPreviewRawText] = useState("");
  const [stagedPlos, setStagedPlos] = useState<StagedPloDraft[]>([]);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [isParsing, setIsParsing] = useState(false);

  // Nhập tay 1 PLO
  const [manualCode, setManualCode] = useState("");
  const [manualDesc, setManualDesc] = useState("");
  const [manualCat, setManualCat] = useState<PloCategory>("");
  const [manualSourcePage, setManualSourcePage] = useState("");

  const activePv =
    state.programVersions.find((v) => v.id === selectedPvId) ||
    state.programVersions[0] ||
    null;

  const activeProgram = activePv
    ? state.programs.find((p) => p.id === activePv.programId) || null
    : null;

  const filteredPlos = useMemo(() => {
    if (!activePv) return [];
    const q = searchQuery.trim().toLowerCase();
    return state.programOutcomes.filter((p) => {
      if (p.programVersionId !== activePv.id) return false;
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (
        q &&
        !p.code.toLowerCase().includes(q) &&
        !p.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.programOutcomes, activePv, searchQuery, categoryFilter]);

  const handleCreateProgram = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = createProgramWithVersion(state, actor, {
        code: progCode,
        name: progName,
        managingUnit,
        version: progVersion,
        effectiveYear,
        mappingScale,
        sourceFileName: previewFileName || undefined,
        sourceRawText: previewRawText || undefined,
      });
      onChangeState(res.state);
      setSelectedPvId(res.programVersion.id);
      setProgCode("");
      setProgName("");
      onNotify(
        `Đã tạo CTĐT ${res.program.code} (${res.programVersion.version}).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleUploadMau3 = async (file: File) => {
    setIsParsing(true);
    setImportWarnings([]);
    try {
      const parsed = await parseObeDocumentFile(file);
      setPreviewFileName(parsed.fileName);
      setPreviewRawText(parsed.rawText);

      // Trích xuất nhanh bằng quy tắc regex trước để xem song song tức thì
      const quickPlos = heuristicExtractPlosFromText(
        parsed.rawText,
        parsed.fileName
      );
      setStagedPlos(
        quickPlos.map((p) => ({
          code: p.code,
          description: p.description,
          category: p.category,
          pageOrSection: p.sourceRef?.pageOrSection || "",
          origin: "extracted",
        }))
      );
      if (quickPlos.length === 0) {
        setImportWarnings([
          "Chưa tự nhận diện được dòng theo mẫu 'PLO1: ...'. Bạn có thể bấm 'Dùng AI trích xuất PLO' hoặc thêm thủ công bên dưới.",
        ]);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsParsing(false);
    }
  };

  const handleAiExtractPlos = async () => {
    if (!previewRawText.trim()) {
      onNotify("Hãy tải tệp Mẫu 3 hoặc dán nội dung CTĐT vào khung bên trái trước.", true);
      return;
    }
    if (!isAiConfigured()) {
      onNotify(
        "Chưa cấu hình Gemini API Key. Hệ thống vẫn cho phép trích xuất theo mẫu/nhập tay hoàn chỉnh mà không cần AI.",
        true
      );
      return;
    }
    setIsParsing(true);
    try {
      const res = await aiExtractProgramPlos(previewRawText, previewFileName);
      setStagedPlos(
        res.plos.map((p) => ({
          code: p.code,
          description: p.description,
          category: p.category,
          pageOrSection: p.pageOrSection,
          origin: "ai_suggested",
        }))
      );
      setImportWarnings(res.warnings);
      onNotify(`AI đã gợi ý trích xuất ${res.plos.length} PLO — vui lòng kiểm tra và bấm Xác nhận lưu.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsParsing(false);
    }
  };

  const handleConfirmStagedPlos = () => {
    if (!activePv) {
      onNotify("Vui lòng tạo hoặc chọn một phiên bản CTĐT trước khi lưu PLO.", true);
      return;
    }
    let next = state;
    let saved = 0;
    const errors: string[] = [];

    for (const item of stagedPlos) {
      if (!item.code.trim() || !item.description.trim()) continue;
      try {
        const res = upsertProgramOutcome(next, actor, {
          programVersionId: activePv.id,
          code: item.code,
          description: item.description,
          category: item.category,
          sourceRef: {
            sourceId: activePv.id,
            fileName: previewFileName || "Nhập Mẫu 3",
            pageOrSection: item.pageOrSection || undefined,
          },
          origin: item.origin,
        });
        next = res.state;
        saved += 1;
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }

    onChangeState(next);
    setStagedPlos([]);
    if (errors.length > 0) {
      onNotify(`Đã lưu ${saved} PLO; bỏ qua ${errors.length} lỗi: ${errors.join(" | ")}`, true);
    } else {
      onNotify(`Đã xác nhận và lưu ${saved} chuẩn đầu ra PLO vào ${activeProgram?.code} (${activePv.version}).`);
    }
  };

  const handleAddManualPlo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePv) {
      onNotify("Cần chọn hoặc tạo phiên bản CTĐT trước.", true);
      return;
    }
    try {
      const res = upsertProgramOutcome(state, actor, {
        programVersionId: activePv.id,
        code: manualCode,
        description: manualDesc,
        category: manualCat,
        sourceRef: manualSourcePage.trim()
          ? {
              sourceId: activePv.id,
              fileName: activePv.sourceFileName || "Nhập thủ công",
              pageOrSection: manualSourcePage.trim(),
            }
          : undefined,
        origin: "manual",
      });
      onChangeState(res.state);
      setManualCode("");
      setManualDesc("");
      setManualSourcePage("");
      onNotify(`Đã lưu ${res.plo.code}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleExportPlosXlsx = async () => {
    if (!activePv) return;
    const XLSX = await import("xlsx");
    const rows = [
      ["Mã PLO", "Mô tả nguyên văn", "Nhóm", "Nguồn", "Nguồn trích xuất"],
      ...filteredPlos.map((p) => [
        p.code,
        p.description,
        CATEGORY_LABELS[p.category],
        p.sourceRef?.pageOrSection || p.sourceRef?.fileName || "",
        p.origin,
      ]),
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "PLO");
    XLSX.writeFile(wb, `${activeProgram?.code || "CTDT"}_PLO_${activePv.version}.xlsx`);
  };

  return (
    <div className="space-y-5">
      {/* Phần 1: Quản lý CTĐT & Phiên bản */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
            M01 · Tạo CTĐT / Phiên bản mới
          </h3>
          <form onSubmit={handleCreateProgram} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mã ngành *</label>
                <input
                  type="text"
                  value={progCode}
                  onChange={(e) => setProgCode(e.target.value)}
                  placeholder="VD: 7480201"
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phiên bản *</label>
                <input
                  type="text"
                  value={progVersion}
                  onChange={(e) => setProgVersion(e.target.value)}
                  placeholder="v2026"
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tên Chương trình đào tạo *</label>
              <input
                type="text"
                value={progName}
                onChange={(e) => setProgName(e.target.value)}
                placeholder="VD: Công nghệ Thông tin"
                disabled={!canEdit}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Đơn vị quản lý</label>
              <input
                type="text"
                value={managingUnit}
                onChange={(e) => setManagingUnit(e.target.value)}
                disabled={!canEdit}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Năm áp dụng</label>
                <input
                  type="text"
                  value={effectiveYear}
                  onChange={(e) => setEffectiveYear(e.target.value)}
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Thang ma trận PLO–CLO</label>
                <select
                  value={mappingScale}
                  onChange={(e) => setMappingScale(e.target.value as MappingScale)}
                  disabled={!canEdit}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                >
                  <option value="IRM">I / R / M</option>
                  <option value="0-3">Mức 0 – 3</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={!canEdit}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Lưu phiên bản CTĐT</span>
            </button>
          </form>
        </div>

        {/* Upload Mẫu 3 & Preview song song */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
                Import Mẫu 3 (CTĐT & PLO) — Xem song song & Xác nhận trước khi lưu
              </h3>
              <p className="text-[11px] text-slate-500">
                Hỗ trợ PDF, DOCX, XLSX, TXT. Dữ liệu trích xuất chỉ được lưu sau khi giảng viên kiểm tra và bấm Xác nhận.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {tplM3 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      void downloadBlankTemplateFormDocx(tplM3).then((f) =>
                        onNotify(`Đã tải form Mẫu 3 chuẩn (.docx): ${f}`)
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tải form Mẫu 3</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => {
                      setPreviewFileName("Mau3_Form_ThamKhao.txt");
                      setPreviewRawText(tplM3.content);
                      onNotify("Đã chèn khung Mẫu 3 chuẩn vào ô nguồn — Thầy/Cô có thể điền trực tiếp theo form.");
                    }}
                    className="px-2.5 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                  >
                    Chèn khung Mẫu 3
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={!canEdit || isParsing}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg"
              >
                {isParsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>Tải file Mẫu 3</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.txt,.md,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadMau3(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                disabled={!canEdit || isParsing || !previewRawText.trim()}
                onClick={() => void handleAiExtractPlos()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Dùng AI trích xuất PLO</span>
              </button>
            </div>
          </div>

          {importWarnings.length > 0 && (
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
              {importWarnings.map((w, idx) => (
                <div key={idx}>• {w}</div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-slate-600">
                Văn bản nguồn Mẫu 3 {previewFileName ? `(${previewFileName})` : ""}
              </div>
              <textarea
                rows={7}
                value={previewRawText}
                onChange={(e) => {
                  setPreviewRawText(e.target.value);
                  if (stagedPlos.length === 0 && e.target.value.includes("PLO")) {
                    const quick = heuristicExtractPlosFromText(e.target.value, previewFileName);
                    if (quick.length > 0) {
                      setStagedPlos(
                        quick.map((p) => ({
                          code: p.code,
                          description: p.description,
                          category: p.category,
                          pageOrSection: p.sourceRef?.pageOrSection || "",
                          origin: "extracted",
                        }))
                      );
                    }
                  }
                }}
                placeholder="Tải tệp Mẫu 3 hoặc dán nội dung CTĐT tại đây (VD: PLO1: Vận dụng kiến thức...)"
                className="w-full p-2.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-600">
                  Bản nháp PLO chờ xác nhận ({stagedPlos.length})
                </span>
                {stagedPlos.length > 0 && (
                  <button
                    type="button"
                    onClick={handleConfirmStagedPlos}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded"
                  >
                    <Check className="w-3 h-3" />
                    <span>Xác nhận & Lưu vào CTĐT</span>
                  </button>
                )}
              </div>
              <div className="border border-slate-200 rounded-lg p-2 max-h-44 overflow-y-auto space-y-2 bg-white">
                {stagedPlos.length === 0 ? (
                  <p className="text-xs text-slate-400 p-3 text-center">
                    Chưa có PLO trích xuất nào. Tải file Mẫu 3 hoặc dán danh sách PLO bên trái.
                  </p>
                ) : (
                  stagedPlos.map((sp, idx) => (
                    <div key={idx} className="p-2 bg-slate-50 border border-slate-200 rounded text-xs space-y-1">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={sp.code}
                          onChange={(e) =>
                            setStagedPlos((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, code: e.target.value } : x))
                            )
                          }
                          className="w-20 px-1.5 py-0.5 border border-slate-300 rounded font-bold text-[#1E3A8A]"
                        />
                        <select
                          value={sp.category}
                          onChange={(e) =>
                            setStagedPlos((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, category: e.target.value as PloCategory } : x
                              )
                            )
                          }
                          className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[11px]"
                        >
                          {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 text-[#1E3A8A] rounded">
                          {sp.origin === "ai_suggested" ? "AI gợi ý" : "Trích xuất"}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={sp.description}
                        onChange={(e) =>
                          setStagedPlos((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, description: e.target.value } : x
                            )
                          )
                        }
                        className="w-full px-1.5 py-1 border border-slate-300 rounded"
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Phần 2: Danh sách PLO theo phiên bản CTĐT */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-bold text-[#1E3A8A]">Phiên bản CTĐT:</label>
            <select
              value={activePv?.id || ""}
              onChange={(e) => setSelectedPvId(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-medium"
            >
              {state.programVersions.length === 0 && <option value="">-- Chưa có CTĐT --</option>}
              {state.programVersions.map((pv) => {
                const prog = state.programs.find((p) => p.id === pv.programId);
                return (
                  <option key={pv.id} value={pv.id}>
                    {prog ? `${prog.code} — ${prog.name}` : pv.id} ({pv.version}, thang {pv.mappingScale})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã hoặc mô tả PLO..."
                className="pl-8 pr-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as PloCategory | "all")}
              className="px-2 py-1.5 bg-white border border-slate-300 rounded-lg"
            >
              <option value="all">Tất cả nhóm</option>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            {activePv && (
              <button
                type="button"
                onClick={() => void handleExportPlosXlsx()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Xuất XLSX</span>
              </button>
            )}
          </div>
        </div>

        {/* Form thêm thủ công 1 PLO */}
        {activePv && canEdit && (
          <form
            onSubmit={handleAddManualPlo}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
          >
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Mã PLO (VD: PLO1)"
              className="sm:col-span-2 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-semibold"
            />
            <input
              type="text"
              value={manualDesc}
              onChange={(e) => setManualDesc(e.target.value)}
              placeholder="Mô tả nguyên văn chuẩn đầu ra PLO..."
              className="sm:col-span-5 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
            />
            <select
              value={manualCat}
              onChange={(e) => setManualCat(e.target.value as PloCategory)}
              className="sm:col-span-2 px-2 py-1.5 bg-white border border-slate-300 rounded-md"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={manualSourcePage}
              onChange={(e) => setManualSourcePage(e.target.value)}
              placeholder="Trang / Mục nguồn"
              className="sm:col-span-2 px-2 py-1.5 bg-white border border-slate-300 rounded-md"
            />
            <button
              type="submit"
              className="sm:col-span-1 px-2.5 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 rounded-md"
            >
              Thêm
            </button>
          </form>
        )}

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="py-2 px-3">Mã PLO</th>
                <th className="py-2 px-3">Mô tả nguyên văn</th>
                <th className="py-2 px-3">Nhóm</th>
                <th className="py-2 px-3">Nguồn & Trạng thái</th>
                <th className="py-2 px-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredPlos.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    Chưa có chuẩn đầu ra PLO nào cho phiên bản CTĐT đang chọn.
                  </td>
                </tr>
              ) : (
                filteredPlos.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold text-[#1E3A8A] whitespace-nowrap">
                      {p.code}
                    </td>
                    <td className="py-2.5 px-3 text-slate-800">{p.description}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                      {CATEGORY_LABELS[p.category]}
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-500">
                      {p.sourceRef?.fileName || "Thủ công"}
                      {p.sourceRef?.pageOrSection ? ` · ${p.sourceRef.pageOrSection}` : ""}
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
                        {p.origin === "ai_suggested"
                          ? "AI gợi ý"
                          : p.origin === "extracted"
                            ? "Trích xuất"
                            : "Thủ công"}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onChangeState(deleteProgramOutcome(state, actor, p.id))}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                          title="Xóa PLO"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
