import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  FileWarning,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { parseObeDocumentFile } from "../../obe/fileParsers";
import {
  canAccessLearningResource,
  canPerform,
} from "../../obe/permissions";
import {
  addLearningResource,
  softDeleteLearningResource,
} from "../../obe/repository";
import { searchAuthorizedChunks } from "../../obe/search";
import type {
  ObeActor,
  ObeStudioState,
  ResourceKind,
} from "../../obe/types";

interface ObeResourcesTabProps {
  state: ObeStudioState;
  actor: ObeActor;
  selectedCourseVersionId: string;
  onChangeState: (next: ObeStudioState) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const RESOURCE_KIND_LABELS: Record<ResourceKind, string> = {
  primary: "Giáo trình chính",
  reference: "Tài liệu tham khảo",
  supplementary: "Tài liệu bổ sung",
};

export const ObeResourcesTab: React.FC<ObeResourcesTabProps> = ({
  state,
  actor,
  selectedCourseVersionId,
  onChangeState,
  onNotify,
}) => {
  const canEdit = canPerform(actor, "manage_resources");
  const multiFileRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<ResourceKind>("primary");
  const [author, setAuthor] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [edition, setEdition] = useState("Lần xuất bản 1");
  const [licenseNote, setLicenseNote] = useState(
    "Giảng viên xác nhận có quyền sử dụng tài liệu cho mục đích giảng dạy"
  );
  const [manualText, setManualText] = useState("");
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedResourceId, setSelectedResourceId] = useState<string>("");

  const activeCourse =
    state.courseVersions.find((c) => c.id === selectedCourseVersionId) ||
    state.courseVersions[0] ||
    null;

  // Chỉ hiển thị học liệu thuộc học phần đang chọn & người dùng có quyền truy cập (M05, TC11)
  const authorizedResources = useMemo(() => {
    if (!activeCourse) return [];
    return state.resources.filter(
      (r) =>
        r.scopeCourseVersionId === activeCourse.id &&
        canAccessLearningResource(actor, r)
    );
  }, [state.resources, activeCourse, actor]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchAuthorizedChunks({
      query: searchQuery,
      allowedResources: authorizedResources,
      allChunks: state.resourceChunks,
      topK: 10,
    });
  }, [searchQuery, authorizedResources, state.resourceChunks]);

  const inspectedChunks = useMemo(() => {
    if (!selectedResourceId) return [];
    return state.resourceChunks.filter((c) => c.resourceId === selectedResourceId);
  }, [state.resourceChunks, selectedResourceId]);

  const handleMultiFileUpload = async (files: FileList) => {
    if (!activeCourse) {
      onNotify("Vui lòng chọn một Học phần (M02) trước khi tải học liệu.", true);
      return;
    }
    let next = state;
    let okCount = 0;
    const total = files.length;

    for (let i = 0; i < total; i++) {
      const f = files[i];
      setUploadProgress(`Đang phân tích (${i + 1}/${total}): ${f.name}...`);
      try {
        const parsed = await parseObeDocumentFile(f);
        const res = addLearningResource(next, actor, {
          scopeCourseVersionId: activeCourse.id,
          title: f.name.replace(/\.[^.]+$/, ""),
          kind,
          author: author || "Chưa rõ tác giả",
          year,
          edition,
          licenseNote,
          fileName: parsed.fileName,
          mimeType: parsed.mimeType,
          fileSize: parsed.fileSize,
          rawText: parsed.rawText,
          parseStatus: "parsed",
        });
        next = res.state;
        okCount += 1;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        // Nếu file không đọc được (VD PDF scan), vẫn lưu bản ghi lỗi để giảng viên thay file hoặc nhập tay
        try {
          const errRes = addLearningResource(next, actor, {
            scopeCourseVersionId: activeCourse.id,
            title: f.name.replace(/\.[^.]+$/, ""),
            kind,
            author: author || "Chưa rõ tác giả",
            year,
            edition,
            licenseNote,
            fileName: f.name,
            mimeType: f.type,
            fileSize: f.size,
            rawText: "",
            parseStatus: "error",
            parseError: errMsg,
          });
          next = errRes.state;
        } catch {
          // Bỏ qua nếu bị chặn bảo mật định dạng macro/size
          onNotify(errMsg, true);
        }
      }
    }

    setUploadProgress(null);
    onChangeState(next);
    if (okCount > 0) {
      onNotify(`Đã nạp và lập chỉ mục tìm kiếm cho ${okCount}/${total} tài liệu.`);
    }
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) {
      onNotify("Cần chọn Học phần trước.", true);
      return;
    }
    try {
      const res = addLearningResource(state, actor, {
        scopeCourseVersionId: activeCourse.id,
        title,
        kind,
        author,
        year,
        edition,
        licenseNote,
        rawText: manualText,
        parseStatus: "manual",
      });
      onChangeState(res.state);
      setTitle("");
      setManualText("");
      onNotify(`Đã lưu tài liệu "${res.resource.title}" (${res.chunkCount} đoạn chỉ mục).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleDeleteResource = (resId: string) => {
    try {
      const referencedCount = state.revisions.filter((rev) =>
        rev.inputSnapshot.resourceVersions.some((rv) => rv.resourceId === resId)
      ).length;
      const next = softDeleteLearningResource(state, actor, resId);
      onChangeState(next);
      if (selectedResourceId === resId) setSelectedResourceId("");
      onNotify(
        referencedCount > 0
          ? `Đã xóa tài liệu khỏi chỉ mục. Lưu ý: có ${referencedCount} phiên bản hồ sơ cũ từng tham chiếu tài liệu này sẽ hiển thị cảnh báo nguồn không còn truy cập được.`
          : "Đã xóa tài liệu khỏi kho học liệu."
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  if (!activeCourse) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        Hãy tạo hoặc chọn Học phần ở M02 để quản lý Kho giáo trình và học liệu.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Upload nhiều file & Nhập tay */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
          <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
            M05 · Nạp Giáo trình & Học liệu ({activeCourse.courseCode})
          </h3>
          <p className="text-[11px] text-slate-500">
            Hỗ trợ PDF, DOCX, PPTX, XLSX, TXT, MD (tối đa 20 MB/file, tự động chặn file chứa macro). Tôn trọng bản quyền — chỉ nạp tài liệu được phép sử dụng.
          </p>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Phân loại</label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as ResourceKind)}
                disabled={!canEdit}
                className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg"
              >
                {Object.entries(RESOURCE_KIND_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Năm xuất bản</label>
              <input
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                disabled={!canEdit}
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Tác giả / Bộ môn"
              disabled={!canEdit}
              className="px-2 py-1.5 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              value={edition}
              onChange={(e) => setEdition(e.target.value)}
              placeholder="Phiên bản / Tái bản"
              disabled={!canEdit}
              className="px-2 py-1.5 border border-slate-300 rounded-lg"
            />
          </div>

          <input
            type="text"
            value={licenseNote}
            onChange={(e) => setLicenseNote(e.target.value)}
            placeholder="Quyền sử dụng / Bản quyền"
            disabled={!canEdit}
            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg"
          />

          <button
            type="button"
            disabled={!canEdit || Boolean(uploadProgress)}
            onClick={() => multiFileRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
          >
            {uploadProgress ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>{uploadProgress || "Tải lên nhiều tệp học liệu"}</span>
          </button>
          <input
            ref={multiFileRef}
            type="file"
            multiple
            accept=".pdf,.docx,.pptx,.xlsx,.txt,.md,.csv"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleMultiFileUpload(e.target.files);
              }
              e.target.value = "";
            }}
          />

          <form onSubmit={handleManualAdd} className="pt-3 border-t border-slate-200 space-y-2">
            <div className="font-semibold text-slate-700">
              Hoặc dán / nhập nội dung tài liệu thủ công:
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tên tài liệu / chương giáo trình..."
              disabled={!canEdit}
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg"
            />
            <textarea
              rows={4}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Dán văn bản (dùng --- Trang 1 --- hoặc Chương 1: để tự động tách mục trích dẫn)..."
              disabled={!canEdit}
              className="w-full p-2 border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              disabled={!canEdit || !title.trim() || !manualText.trim()}
              className="w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-45 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Lưu & Lập chỉ mục đoạn</span>
            </button>
          </form>
        </div>

        {/* Danh sách tài liệu + Tìm kiếm chỉ mục BM25 */}
        <div className="lg:col-span-2 space-y-4">
          {/* Tìm kiếm trên chỉ mục cục bộ */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
                Tìm kiếm theo từ khóa / chương mục (Chỉ mục cục bộ BM25)
              </h3>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {authorizedResources.length} tài liệu được cấp quyền ·{" "}
                {
                  state.resourceChunks.filter((c) =>
                    authorizedResources.some((r) => r.id === c.resourceId)
                  ).length
                }{" "}
                đoạn chỉ mục
              </span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="VD: phân lớp tương đương, giá trị biên, Bug Report..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            {searchQuery.trim() && (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {searchResults.length === 0 ? (
                  <p className="text-xs text-slate-500 p-2">
                    Không tìm thấy đoạn văn bản khớp trong các học liệu được cấp quyền.
                  </p>
                ) : (
                  searchResults.map((hit) => (
                    <div
                      key={hit.chunk.id}
                      className="p-2.5 bg-blue-50/50 border border-blue-200 rounded-lg text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#1E3A8A]">
                          {hit.resource.title} · {hit.chunk.pageOrSection}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          score {hit.score.toFixed(2)}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-slate-700">
                        {hit.chunk.heading}
                      </div>
                      <p className="text-slate-600 line-clamp-3">{hit.chunk.text}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Danh sách học liệu */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-[#1E3A8A]" />
              <span>Danh sách Học liệu của học phần {activeCourse.courseCode}</span>
            </h3>

            {authorizedResources.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Chưa có học liệu nào (hoặc vai trò hiện tại không có quyền xem học liệu nội bộ).
              </p>
            ) : (
              <div className="space-y-2">
                {authorizedResources.map((r) => {
                  const chunkCount = state.resourceChunks.filter(
                    (c) => c.resourceId === r.id
                  ).length;
                  return (
                    <div
                      key={r.id}
                      className={`p-3 rounded-lg border text-xs ${
                        selectedResourceId === r.id
                          ? "bg-blue-50/70 border-[#1E3A8A]"
                          : "bg-white border-slate-200"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedResourceId(selectedResourceId === r.id ? "" : r.id)
                          }
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{r.title}</span>
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-slate-100 text-[#1E3A8A] rounded">
                              {RESOURCE_KIND_LABELS[r.kind]}
                            </span>
                            {r.parseStatus === "error" && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-red-100 text-red-700 rounded">
                                <FileWarning className="w-3 h-3" />
                                Lỗi đọc file
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            {r.author} ({r.year}) · {r.edition} ·{" "}
                            <strong className="tabular-nums">{chunkCount}</strong> đoạn chỉ mục
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            Quyền dùng: {r.licenseNote}
                          </div>
                          {r.parseError && (
                            <div className="mt-1.5 p-2 bg-red-50 border border-red-200 rounded text-[11px] text-red-700 flex items-start gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{r.parseError}</span>
                            </div>
                          )}
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleDeleteResource(r.id)}
                            className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                            title="Gỡ tài liệu"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {inspectedChunks.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="text-xs font-bold text-[#1E3A8A]">
                  Cấu trúc đoạn trích dẫn đã lập chỉ mục ({inspectedChunks.length} đoạn):
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {inspectedChunks.map((ch) => (
                    <div
                      key={ch.id}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs"
                    >
                      <div className="font-semibold text-slate-800">
                        {ch.pageOrSection} — {ch.heading}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 mb-1">
                        Locator: {ch.sourceLocator}
                      </div>
                      <p className="text-slate-600 whitespace-pre-line line-clamp-3">
                        {ch.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
