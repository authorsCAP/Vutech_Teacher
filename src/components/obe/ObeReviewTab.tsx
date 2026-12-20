import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { aiSuggestBloomImprovements, isAiConfigured } from "../../obe/aiService";
import { canPerform } from "../../obe/permissions";
import { reviewRevisionWorkflow } from "../../obe/repository";
import type { ObeActor, ObeStudioState } from "../../obe/types";
import {
  computeCloCoverage,
  validateArtifactRevision,
} from "../../obe/validation";

interface ObeReviewTabProps {
  state: ObeStudioState;
  actor: ObeActor;
  selectedCourseVersionId: string;
  onChangeState: (next: ObeStudioState) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const ObeReviewTab: React.FC<ObeReviewTabProps> = ({
  state,
  actor,
  selectedCourseVersionId,
  onChangeState,
  onNotify,
}) => {
  const canSubmit = canPerform(actor, "submit_review");
  const canApprove = canPerform(actor, "approve_review");

  const activeCourse =
    state.courseVersions.find((c) => c.id === selectedCourseVersionId) ||
    state.courseVersions[0] ||
    null;

  const courseClos = useMemo(
    () =>
      activeCourse
        ? state.courseOutcomes.filter((c) => c.courseVersionId === activeCourse.id)
        : [],
    [state.courseOutcomes, activeCourse]
  );

  const courseArtifacts = useMemo(
    () =>
      activeCourse
        ? state.artifacts.filter((a) => a.courseVersionId === activeCourse.id)
        : [],
    [state.artifacts, activeCourse]
  );

  const [selectedArtifactId, setSelectedArtifactId] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [bloomSuggestions, setBloomSuggestions] = useState<
    Array<{ location: string; suggestion: string }>
  >([]);
  const [serverSyncStatus, setServerSyncStatus] = useState<string | null>(null);
  const [isAiChecking, setIsAiChecking] = useState(false);

  const activeArtifact =
    courseArtifacts.find((a) => a.id === selectedArtifactId) ||
    courseArtifacts[0] ||
    null;

  const currentRev = activeArtifact
    ? state.revisions.find((r) => r.id === activeArtifact.currentRevisionId) || null
    : null;

  const session = activeArtifact?.sessionId
    ? state.teachingSessions.find((s) => s.id === activeArtifact.sessionId)
    : undefined;
  const template = activeArtifact?.templateId
    ? state.templates.find((t) => t.id === activeArtifact.templateId)
    : undefined;

  const issues = useMemo(() => {
    if (!currentRev || !activeCourse) return [];
    return validateArtifactRevision({
      revision: currentRev,
      courseVersion: activeCourse,
      clos: courseClos,
      session,
      resources: state.resources,
      template,
    });
  }, [currentRev, activeCourse, courseClos, session, state.resources, template]);

  const activePlan = activeCourse
    ? state.teachingPlans.find((p) => p.courseVersionId === activeCourse.id) || null
    : null;
  const sessions = activePlan
    ? state.teachingSessions.filter((s) => s.planId === activePlan.id)
    : [];

  const coverage = useMemo(() => {
    if (!activeCourse) return null;
    return computeCloCoverage({
      courseVersionId: activeCourse.id,
      clos: courseClos,
      mappings: state.outcomeMappings,
      sessions,
      artifacts: courseArtifacts,
      revisions: state.revisions,
      assessmentBank: state.assessmentBank,
    });
  }, [
    activeCourse,
    courseClos,
    state.outcomeMappings,
    sessions,
    courseArtifacts,
    state.revisions,
    state.assessmentBank,
  ]);

  const blockingCount = issues.filter((i) => i.blockingApproval).length;

  const handleServerValidate = async () => {
    if (!currentRev || !activeCourse) return;
    setServerSyncStatus("Đang kiểm định qua API /api/obe/validate...");
    try {
      const res = await fetch("/api/obe/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "validate_revision",
          actor,
          courseVersion: activeCourse,
          clos: courseClos,
          revision: currentRev,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        blockingCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setServerSyncStatus(`Server từ chối: ${data.error || res.status}`);
      } else {
        setServerSyncStatus(
          data.ok
            ? "✓ Kiểm định Server (/api/obe/validate) đạt chuẩn (0 lỗi chặn duyệt)."
            : `⚠ Server phát hiện ${data.blockingCount} lỗi chặn duyệt.`
        );
      }
    } catch {
      setServerSyncStatus(
        "Đã chạy kiểm định cục bộ đầy đủ (endpoint server hiện không phản hồi ở chế độ offline)."
      );
    }
  };

  const handleAiBloomCheck = async () => {
    if (!currentRev) return;
    if (!isAiConfigured()) {
      onNotify(
        "Chưa cấu hình Gemini API Key. Các kiểm tra quy tắc chuẩn OBE vẫn đã chạy đầy đủ bằng code phía trên.",
        true
      );
      return;
    }
    setIsAiChecking(true);
    try {
      const suggestions = await aiSuggestBloomImprovements({
        content: currentRev.structuredContent,
        clos: courseClos,
      });
      setBloomSuggestions(suggestions);
      onNotify(`AI đã đưa ra ${suggestions.length} gợi ý tương thích mức Bloom (giảng viên toàn quyền quyết định).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsAiChecking(false);
    }
  };

  const handleReviewAction = (action: "submit_review" | "approve" | "request_changes") => {
    if (!currentRev) return;
    try {
      const res = reviewRevisionWorkflow(state, actor, {
        revisionId: currentRev.id,
        action,
        comment:
          reviewComment.trim() ||
          (action === "approve"
            ? "Đạt yêu cầu chuẩn đầu ra OBE."
            : action === "submit_review"
              ? "Đề nghị phê duyệt hồ sơ."
              : "Cần chỉnh sửa bổ sung theo báo cáo kiểm tra."),
      });
      onChangeState(res.state);
      setReviewComment("");
      onNotify(
        action === "approve"
          ? `Đã phê duyệt phiên bản v${currentRev.version}. Mọi chỉnh sửa sau này sẽ tự tạo bản nháp v${currentRev.version + 1}.`
          : "Đã cập nhật trạng thái phê duyệt hồ sơ."
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleTogglePublishStudent = () => {
    if (!activeArtifact || !currentRev) return;
    if (currentRev.status !== "approved") {
      onNotify("Chỉ được phát hành cho Sinh viên đối với hồ sơ đã được phê duyệt.", true);
      return;
    }
    onChangeState({
      ...state,
      artifacts: state.artifacts.map((a) =>
        a.id === activeArtifact.id
          ? { ...a, publishedToStudents: !a.publishedToStudents, updatedAt: Date.now() }
          : a
      ),
    });
  };

  if (!activeCourse) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        Hãy chọn Học phần (M02) có hồ sơ để thực hiện Kiểm tra chất lượng & Phê duyệt.
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      {/* Tóm tắt bao phủ CLO & Chọn hồ sơ kiểm tra */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-[#1E3A8A] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>M08 · Kiểm tra Chất lượng & Phê duyệt ({activeCourse.courseCode})</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Chạy kiểm định xác định bằng code trước (chặn lỗi nghiêm trọng), gợi ý Bloom bằng AI sau. Không tự động phê duyệt kết quả AI.
            </p>
          </div>
          {coverage && (
            <div className="flex flex-wrap items-center gap-2 tabular-nums">
              <span className="px-2.5 py-1 bg-blue-50 border border-blue-200 rounded-lg font-semibold text-[#1E3A8A]">
                Bao phủ dạy học:{" "}
                {coverage.teachingCoveragePct === null ? "N/A" : `${coverage.teachingCoveragePct}%`}
              </span>
              <span className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 rounded-lg font-semibold text-emerald-800">
                Bao phủ đánh giá:{" "}
                {coverage.assessmentCoveragePct === null
                  ? "N/A"
                  : `${coverage.assessmentCoveragePct}%`}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">Chọn hồ sơ kiểm định:</span>
            <select
              value={activeArtifact?.id || ""}
              onChange={(e) => {
                setSelectedArtifactId(e.target.value);
                setBloomSuggestions([]);
                setServerSyncStatus(null);
              }}
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-medium"
            >
              {courseArtifacts.length === 0 && <option value="">-- Chưa có hồ sơ --</option>}
              {courseArtifacts.map((a) => {
                const rev = state.revisions.find((r) => r.id === a.currentRevisionId);
                return (
                  <option key={a.id} value={a.id}>
                    {a.title} (v{rev?.version || 1} · {rev?.status || "draft"})
                  </option>
                );
              })}
            </select>
          </div>

          {currentRev && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleServerValidate()}
                className="px-2.5 py-1.5 font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg"
              >
                Kiểm định qua Server API
              </button>
              <button
                type="button"
                disabled={isAiChecking}
                onClick={() => void handleAiBloomCheck()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
              >
                {isAiChecking ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                )}
                <span>AI gợi ý tương thích Bloom</span>
              </button>
            </div>
          )}
        </div>

        {serverSyncStatus && (
          <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700">
            {serverSyncStatus}
          </div>
        )}
      </div>

      {activeArtifact && currentRev && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Báo cáo kiểm tra xác định */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-900">
                Báo cáo Kiểm tra Quy tắc OBE ({issues.length} mục · {blockingCount} lỗi chặn duyệt)
              </h4>
              <span
                className={`px-2 py-0.5 rounded font-semibold ${
                  blockingCount === 0
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-red-100 text-red-700"
                }`}
              >
                {blockingCount === 0 ? "Đủ điều kiện phê duyệt" : "Đang bị chặn phê duyệt"}
              </span>
            </div>

            {issues.length === 0 ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Không phát hiện lỗi hay cảnh báo quy tắc nào cho phiên bản v{currentRev.version}.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {issues.map((iss) => (
                  <div
                    key={iss.id}
                    className={`p-3 rounded-lg border space-y-1 ${
                      iss.severity === "error"
                        ? "bg-red-50 border-red-200 text-red-900"
                        : iss.severity === "warning"
                          ? "bg-amber-50 border-amber-200 text-amber-950"
                          : "bg-blue-50 border-blue-200 text-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>
                        [{iss.rule}] · {iss.location}
                      </span>
                      {iss.blockingApproval && (
                        <span className="px-1.5 py-0.5 text-[10px] bg-red-600 text-white rounded">
                          Chặn phê duyệt
                        </span>
                      )}
                    </div>
                    <p>{iss.message}</p>
                    <p className="text-[11px] opacity-85">Hướng xử lý: {iss.suggestion}</p>
                  </div>
                ))}
              </div>
            )}

            {bloomSuggestions.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="font-bold text-[#1E3A8A]">
                  Gợi ý ngữ nghĩa Bloom từ AI (Giảng viên quyết định):
                </div>
                {bloomSuggestions.map((b, i) => (
                  <div key={i} className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg">
                    <strong>{b.location}:</strong> {b.suggestion}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cổng Phê duyệt & Lịch sử Review */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="font-bold text-[#1E3A8A]">
              Quy trình Phê duyệt (draft → in_review → approved)
            </div>
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <div>
                Trạng thái hiện tại:{" "}
                <strong className="uppercase text-[#1E3A8A]">{currentRev.status}</strong>
              </div>
              <div>Phiên bản: v{currentRev.version}</div>
              <div>
                Phát hành Sinh viên:{" "}
                <strong>{activeArtifact.publishedToStudents ? "Đã phát hành (ẩn đáp án)" : "Nội bộ GV"}</strong>
              </div>
            </div>

            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Nhập nhận xét thẩm định / lý do yêu cầu chỉnh sửa..."
              className="w-full p-2 border border-slate-300 rounded-lg"
            />

            <div className="flex flex-col gap-2">
              {canSubmit && currentRev.status === "draft" && (
                <button
                  type="button"
                  onClick={() => handleReviewAction("submit_review")}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Gửi chờ phê duyệt (in_review)</span>
                </button>
              )}

              {canApprove && currentRev.status !== "approved" && (
                <button
                  type="button"
                  disabled={blockingCount > 0}
                  onClick={() => handleReviewAction("approve")}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 rounded-lg"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Phê duyệt chính thức (approved)</span>
                </button>
              )}

              {canApprove && currentRev.status !== "draft" && (
                <button
                  type="button"
                  onClick={() => handleReviewAction("request_changes")}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Trả về nháp để chỉnh sửa</span>
                </button>
              )}

              {canApprove && currentRev.status === "approved" && (
                <button
                  type="button"
                  onClick={handleTogglePublishStudent}
                  className="px-3 py-2 font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                >
                  {activeArtifact.publishedToStudents
                    ? "Thu hồi phát hành Sinh viên"
                    : "Phát hành bản Sinh viên (tự ẩn đáp án)"}
                </button>
              )}
            </div>

            {!canApprove && (
              <div className="p-2 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>Vai trò hiện tại không có quyền phê duyệt hồ sơ.</span>
              </div>
            )}

            {/* Lịch sử review của revision này */}
            <div className="pt-2 border-t border-slate-200 space-y-1.5">
              <div className="font-semibold text-slate-700">Nhật ký Phê duyệt:</div>
              {state.reviewRecords.filter((r) => r.targetId === currentRev.id).length === 0 ? (
                <p className="text-[11px] text-slate-400">Chưa có bản ghi phê duyệt.</p>
              ) : (
                state.reviewRecords
                  .filter((r) => r.targetId === currentRev.id)
                  .map((rec) => (
                    <div
                      key={rec.id}
                      className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px]"
                    >
                      <div className="font-semibold">
                        {rec.action} · {rec.reviewerName}
                      </div>
                      <div className="text-slate-600">{rec.comment}</div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(rec.createdAt).toLocaleString("vi-VN")}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
