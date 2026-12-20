import React, { useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Eye,
  GitCompare,
  Loader2,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  StopCircle,
  Unlock,
} from "lucide-react";
import {
  aiGenerateStructuredArtifact,
  aiGenerateStudioOutline,
  aiRegenerateSingleSection,
  buildManualDraftArtifactContent,
  isAiConfigured,
  OBE_PROMPT_VERSION,
  type OutlineProposal,
} from "../../obe/aiService";
import {
  canAccessLearningResource,
  canPerform,
  filterRevisionForAudience,
} from "../../obe/permissions";
import {
  createArtifactWithInitialRevision,
  enqueueGenerationJob,
  replaceSingleSectionSafely,
  saveArtifactEdit,
  updateGenerationJob,
  upsertAssessmentBankItem,
} from "../../obe/repository";
import type {
  ArtifactKind,
  ArtifactSection,
  ObeActor,
  ObeStudioState,
} from "../../obe/types";
import { getStoredActiveModel } from "../../services/geminiService";

interface ObeStudioTabProps {
  state: ObeStudioState;
  actor: ObeActor;
  selectedCourseVersionId: string;
  onChangeState: (next: ObeStudioState) => void;
  onNotify: (msg: string, isError?: boolean) => void;
  onOpenApiKeyModal: () => void;
}

const ARTIFACT_KIND_LABELS: Record<ArtifactKind, string> = {
  lesson_plan: "Giáo án chi tiết theo buổi",
  lecture: "Bài giảng lý thuyết",
  slide: "Slide thuyết trình (PPTX)",
  script: "Kịch bản giảng trực tiếp",
  lab: "Bài thực hành / Lab",
  question_bank: "Ngân hàng câu hỏi",
  exam_matrix: "Đề kiểm tra & Ma trận đề",
  self_study: "Tài liệu tự học & Phiếu giao việc",
};

export const ObeStudioTab: React.FC<ObeStudioTabProps> = ({
  state,
  actor,
  selectedCourseVersionId,
  onChangeState,
  onNotify,
  onOpenApiKeyModal,
}) => {
  const canGenerate = canPerform(actor, "generate_artifacts");
  const canEdit = canPerform(actor, "edit_artifacts");

  const activeCourse =
    state.courseVersions.find((c) => c.id === selectedCourseVersionId) ||
    state.courseVersions[0] ||
    null;

  const activePlan = activeCourse
    ? state.teachingPlans.find((p) => p.courseVersionId === activeCourse.id) || null
    : null;

  const courseClos = useMemo(
    () =>
      activeCourse
        ? state.courseOutcomes.filter((c) => c.courseVersionId === activeCourse.id)
        : [],
    [state.courseOutcomes, activeCourse]
  );

  const sessions = useMemo(
    () =>
      activePlan
        ? state.teachingSessions
            .filter((s) => s.planId === activePlan.id)
            .sort((a, b) => a.week - b.week || a.order - b.order)
        : [],
    [state.teachingSessions, activePlan]
  );

  const allowedCourseResources = useMemo(
    () =>
      activeCourse
        ? state.resources.filter(
            (r) =>
              r.scopeCourseVersionId === activeCourse.id &&
              canAccessLearningResource(actor, r)
          )
        : [],
    [state.resources, activeCourse, actor]
  );

  const courseArtifacts = useMemo(
    () =>
      activeCourse
        ? state.artifacts.filter((a) => a.courseVersionId === activeCourse.id)
        : [],
    [state.artifacts, activeCourse]
  );

  // Wizard state
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);
  const [selectedKinds, setSelectedKinds] = useState<ArtifactKind[]>(["lesson_plan"]);
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    () =>
      state.templates.find((t) => t.kind === "lesson_plan")?.id ||
      state.templates[0]?.id ||
      ""
  );
  const selectedTemplateObj = state.templates.find(
    (t) => t.id === selectedTemplateId
  );
  const [selectedResourceIds, setSelectedResourceIds] = useState<string[]>([]);
  const [targetAudience, setTargetAudience] = useState("Sinh viên đại học chính quy");
  const [style, setStyle] = useState("Chuẩn mực học thuật, trực quan, giàu ví dụ kỹ thuật");
  const [teachingMethod, setTeachingMethod] = useState("Học tập chủ động & Thực hành theo tình huống");
  const [slideCount, setSlideCount] = useState(8);
  const [depth, setDepth] = useState("Chuyên sâu thực hành");
  const [examplesHint, setExamplesHint] = useState("");
  const [customNotes, setCustomNotes] = useState("");

  // Outline & Job queue
  const [outline, setOutline] = useState<OutlineProposal | null>(null);
  const [isPlanningOutline, setIsPlanningOutline] = useState(false);
  const [isJobRunning, setIsJobRunning] = useState(false);
  const cancelJobRef = useRef(false);

  // Revision Editor state
  const [activeArtifactId, setActiveArtifactId] = useState(
    () => courseArtifacts[0]?.id || ""
  );
  const [previewAudience, setPreviewAudience] = useState<"teacher" | "student">(
    actor.role === "student" ? "student" : "teacher"
  );
  const [compareRevisionId, setCompareRevisionId] = useState("");
  const [regenSectionId, setRegenSectionId] = useState<string | null>(null);
  const [regenInstruction, setRegenInstruction] = useState("");

  // Thêm câu hỏi ngân hàng nhanh
  const [newQPrompt, setNewQPrompt] = useState("");
  const [newQAnswer, setNewQAnswer] = useState("");
  const [newQCloId, setNewQCloId] = useState("");
  const [newQPoints, setNewQPoints] = useState(2);

  const effectiveSessionIds =
    selectedSessionIds.length > 0
      ? selectedSessionIds
      : sessions[0]
        ? [sessions[0].id]
        : [];

  const effectiveResources =
    selectedResourceIds.length > 0
      ? allowedCourseResources.filter((r) => selectedResourceIds.includes(r.id))
      : allowedCourseResources;

  const activeArtifact =
    courseArtifacts.find((a) => a.id === activeArtifactId) ||
    courseArtifacts[0] ||
    null;

  const artifactRevisions = useMemo(
    () =>
      activeArtifact
        ? state.revisions
            .filter((r) => r.artifactId === activeArtifact.id)
            .sort((a, b) => b.version - a.version)
        : [],
    [state.revisions, activeArtifact]
  );

  const currentRevision = activeArtifact
    ? state.revisions.find((r) => r.id === activeArtifact.currentRevisionId) ||
      artifactRevisions[0] ||
      null
    : null;

  const displayRevision = useMemo(() => {
    if (!currentRevision) return null;
    const effectiveAudience =
      actor.role === "student" ? "student" : previewAudience;
    return filterRevisionForAudience(currentRevision, effectiveAudience);
  }, [currentRevision, actor.role, previewAudience]);

  const compareRevision = artifactRevisions.find((r) => r.id === compareRevisionId) || null;

  const handlePlanOutline = async () => {
    if (!activeCourse || !activePlan) {
      onNotify("Cần có Học phần (M02) và Lịch trình giảng dạy (M06) trước.", true);
      return;
    }
    const primarySession = sessions.find((s) => s.id === effectiveSessionIds[0]);
    if (!primarySession) {
      onNotify("Hãy chọn ít nhất 1 buổi học trong lịch trình.", true);
      return;
    }
    if (!isAiConfigured()) {
      onNotify(
        "Chưa kết nối Gemini API Key. Bạn có thể bấm 'Khởi tạo bản nháp thủ công' hoặc mở cấu hình API Key.",
        true
      );
      return;
    }

    setIsPlanningOutline(true);
    try {
      const tpl = state.templates.find((t) => t.id === selectedTemplateId);
      const proposed = await aiGenerateStudioOutline({
        courseVersion: activeCourse,
        clos: courseClos,
        plan: activePlan,
        session: primarySession,
        kind: selectedKinds[0] || "lesson_plan",
        template: tpl,
        allowedResources: effectiveResources,
        allChunks: state.resourceChunks,
        lecturerRequest: {
          targetAudience,
          style,
          teachingMethod,
          slideCount,
          depth,
          examplesHint,
          language: "Tiếng Việt",
          customNotes,
        },
      });
      setOutline(proposed);
      onNotify("AI đã lập dàn ý sơ bộ. Thầy/Cô có thể kiểm tra và bấm 'Chạy Job sinh hồ sơ'.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setIsPlanningOutline(false);
    }
  };

  const handleRunGenerationJob = async (mode: "ai" | "manual") => {
    if (!activeCourse || !activePlan || isJobRunning) return;
    if (effectiveSessionIds.length === 0 || selectedKinds.length === 0) {
      onNotify("Hãy chọn ít nhất 1 buổi học và 1 loại hồ sơ đầu ra.", true);
      return;
    }
    if (mode === "ai" && !isAiConfigured()) {
      onOpenApiKeyModal();
      return;
    }

    const idempotencyKey = `${activeCourse.id}:${activePlan.id}:${effectiveSessionIds.join(",")}:${selectedKinds.join(",")}:${mode}`;
    const tpl = state.templates.find((t) => t.id === selectedTemplateId);

    const enqueued = enqueueGenerationJob(state, actor, {
      idempotencyKey,
      courseVersionId: activeCourse.id,
      planId: activePlan.id,
      sessionIds: effectiveSessionIds,
      artifactKinds: selectedKinds,
      mode,
      model: mode === "ai" ? getStoredActiveModel() : undefined,
      inputSnapshot: {
        programVersionId: activeCourse.programVersionId,
        courseVersionId: activeCourse.id,
        planId: activePlan.id,
        templateId: tpl?.id || null,
        templateVersion: tpl?.version || null,
        promptVersion: OBE_PROMPT_VERSION,
        lecturerRequest: customNotes,
      },
    });

    if (enqueued.deduplicated) {
      onNotify("Tác vụ sinh hồ sơ này đang chạy trong hàng đợi — hệ thống không tạo trùng.");
      return;
    }

    let workingState = updateGenerationJob(enqueued.state, enqueued.job.id, {
      status: "running",
      progress: 5,
    });
    onChangeState(workingState);
    setIsJobRunning(true);
    cancelJobRef.current = false;

    const totalSteps = effectiveSessionIds.length * selectedKinds.length;
    let completed = 0;
    let lastCreatedArtifactId = "";

    try {
      for (const sId of effectiveSessionIds) {
        const sess = sessions.find((s) => s.id === sId);
        if (!sess) continue;

        for (const kind of selectedKinds) {
          if (cancelJobRef.current) {
            workingState = updateGenerationJob(workingState, enqueued.job.id, {
              status: "cancelled",
              error: "Người dùng đã hủy tác vụ.",
            });
            onChangeState(workingState);
            onNotify("Đã hủy tác vụ sinh hồ sơ.");
            return;
          }

          const content =
            mode === "ai"
              ? await aiGenerateStructuredArtifact(
                  {
                    courseVersion: activeCourse,
                    clos: courseClos,
                    plan: activePlan,
                    session: sess,
                    kind,
                    template: tpl,
                    allowedResources: effectiveResources,
                    allChunks: workingState.resourceChunks,
                    lecturerRequest: {
                      targetAudience,
                      style,
                      teachingMethod,
                      slideCount,
                      depth,
                      examplesHint,
                      language: "Tiếng Việt",
                      customNotes,
                    },
                  },
                  outline || undefined
                )
              : buildManualDraftArtifactContent({
                  courseVersion: activeCourse,
                  clos: courseClos,
                  session: sess,
                  kind,
                  allowedResources: effectiveResources,
                });

          const created = createArtifactWithInitialRevision(workingState, actor, {
            courseVersionId: activeCourse.id,
            planId: activePlan.id,
            sessionId: sess.id,
            kind,
            title: content.title,
            templateId: tpl?.id || null,
            structuredContent: content,
            inputSnapshot: {
              programVersionId: activeCourse.programVersionId,
              courseVersionId: activeCourse.id,
              planId: activePlan.id,
              sessionId: sess.id,
              templateId: tpl?.id || null,
              templateVersion: tpl?.version || null,
              resourceVersions: effectiveResources.map((r) => ({
                resourceId: r.id,
                version: r.version,
                title: r.title,
              })),
              cloVersions: courseClos
                .filter((c) => content.cloIds.includes(c.id))
                .map((c) => ({ cloId: c.id, version: c.version, code: c.code })),
              providerModel: mode === "ai" ? getStoredActiveModel() : "manual",
              promptVersion: OBE_PROMPT_VERSION,
              lecturerRequest: customNotes,
              capturedAt: Date.now(),
            },
            changeSummary:
              mode === "ai"
                ? `AI sinh ${ARTIFACT_KIND_LABELS[kind]} cho Buổi ${sess.order}`
                : `Khởi tạo thủ công ${ARTIFACT_KIND_LABELS[kind]} cho Buổi ${sess.order}`,
          });

          workingState = created.state;
          lastCreatedArtifactId = created.artifact.id;
          completed += 1;
          workingState = updateGenerationJob(workingState, enqueued.job.id, {
            completedSteps: completed,
            progress: Math.round((completed / totalSteps) * 100),
          });
          onChangeState(workingState);
        }
      }

      workingState = updateGenerationJob(workingState, enqueued.job.id, {
        status: "completed",
        progress: 100,
      });
      onChangeState(workingState);
      if (lastCreatedArtifactId) setActiveArtifactId(lastCreatedArtifactId);
      onNotify(
        `Hoàn tất sinh ${completed} hồ sơ ở trạng thái Nháp (chưa tự động phê duyệt).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      workingState = updateGenerationJob(workingState, enqueued.job.id, {
        status: "failed",
        error: msg,
      });
      onChangeState(workingState);
      onNotify(`Job thất bại: ${msg}`, true);
    } finally {
      setIsJobRunning(false);
    }
  };

  const handleUpdateSectionField = (
    sectionId: string,
    patch: Partial<ArtifactSection>
  ) => {
    if (!activeArtifact || !currentRevision) return;
    const nextSections = currentRevision.structuredContent.sections.map((s) =>
      s.id === sectionId ? { ...s, ...patch } : s
    );
    try {
      const res = saveArtifactEdit(state, actor, {
        artifactId: activeArtifact.id,
        structuredContent: {
          ...currentRevision.structuredContent,
          sections: nextSections,
        },
        changeSummary: `Cập nhật mục trong ${activeArtifact.title}`,
      });
      onChangeState(res.state);
      if (res.forkedNewVersion) {
        onNotify(
          `Bản cũ đã duyệt được giữ nguyên — hệ thống tự động tạo bản nháp mới v${res.revision.version}.`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleRegenerateSingleSection = async (sec: ArtifactSection) => {
    if (!activeArtifact || !activeCourse) return;
    if (sec.locked) {
      onNotify("Mục này đang bị khóa. Hãy mở khóa trước khi sinh lại.", true);
      return;
    }
    if (!isAiConfigured()) {
      onOpenApiKeyModal();
      return;
    }
    setRegenSectionId(sec.id);
    try {
      const replacement = await aiRegenerateSingleSection({
        section: sec,
        instruction:
          regenInstruction.trim() ||
          "Làm rõ khái niệm, bổ sung ví dụ thực tiễn sát chuẩn đầu ra CLO",
        courseVersion: activeCourse,
        clos: courseClos,
        allowedResources: effectiveResources,
        allChunks: state.resourceChunks,
      });
      const res = replaceSingleSectionSafely(state, actor, {
        artifactId: activeArtifact.id,
        sectionId: sec.id,
        replacement,
      });
      onChangeState(res.state);
      setRegenInstruction("");
      onNotify(`Đã sinh lại riêng mục "${sec.heading}" (giữ nguyên các mục khác).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setRegenSectionId(null);
    }
  };

  const handleAddQuestionToBank = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || !newQPrompt.trim()) return;
    const targetCloId = newQCloId || courseClos[0]?.id || "";
    if (!targetCloId) {
      onNotify("Cần có ít nhất 1 CLO ở M02 để gắn vào câu hỏi.", true);
      return;
    }
    const next = upsertAssessmentBankItem(state, actor, {
      courseVersionId: activeCourse.id,
      cloId: targetCloId,
      type: "essay",
      prompt: newQPrompt.trim(),
      answer: newQAnswer.trim(),
      explanation: "",
      rubric: newQAnswer.trim() ? "Chấm theo đáp án gợi ý" : "",
      bloomLevel: courseClos.find((c) => c.id === targetCloId)?.bloomLevel || "Vận dụng",
      difficulty: "medium",
      points: Number(newQPoints) || 2,
      studentVisible: true,
    });
    onChangeState(next);
    setNewQPrompt("");
    setNewQAnswer("");
    onNotify("Đã thêm câu hỏi vào Ngân hàng câu hỏi học phần.");
  };

  if (!activeCourse) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        Hãy tạo hoặc chọn Học phần (M02) và Lịch trình (M06) trước khi dùng AI Teaching Studio.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* WIZARD SINH BÀI GIẢNG (M07) */}
      {canGenerate && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#1E3A8A]">
                M07 · Wizard AI Teaching Studio ({activeCourse.courseCode})
              </h3>
              <p className="text-[11px] text-slate-500">
                Chọn buổi học, loại hồ sơ, biểu mẫu, phạm vi tài liệu → Lập dàn ý duyệt trước → Sinh vào hàng đợi Job (hoạt động cả chế độ thủ công không cần AI).
              </p>
            </div>
            {!isAiConfigured() && (
              <button
                type="button"
                onClick={onOpenApiKeyModal}
                className="px-3 py-1.5 font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg"
              >
                Cấu hình Gemini API Key
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Bước 1-2: Chọn buổi học */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="font-bold text-[#1E3A8A]">
                Bước 1–2 · Chọn buổi học ({effectiveSessionIds.length}/{sessions.length})
              </div>
              {sessions.length === 0 ? (
                <p className="text-slate-500">Chưa có buổi học nào — hãy tạo lịch ở M06.</p>
              ) : (
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {sessions.map((s) => {
                    const checked = effectiveSessionIds.includes(s.id);
                    return (
                      <label key={s.id} className="flex items-start gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedSessionIds((prev) => {
                              const base = prev.length > 0 ? prev : effectiveSessionIds;
                              return base.includes(s.id)
                                ? base.filter((x) => x !== s.id)
                                : [...base, s.id];
                            })
                          }
                          className="mt-0.5 accent-[#1E3A8A]"
                        />
                        <span>
                          <strong>T{s.week}-B{s.order}:</strong> {s.title} ({s.durationMinutes}p)
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bước 3: Chọn loại hồ sơ, biểu mẫu & học liệu */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="font-bold text-[#1E3A8A]">
                Bước 3 · Loại hồ sơ, Biểu mẫu & Học liệu
              </div>
              <div className="grid grid-cols-2 gap-1">
                {(Object.entries(ARTIFACT_KIND_LABELS) as Array<[ArtifactKind, string]>).map(
                  ([k, label]) => {
                    const checked = selectedKinds.includes(k);
                    return (
                      <label key={k} className="flex items-center gap-1 cursor-pointer text-[11px]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedKinds((prev) =>
                              prev.includes(k)
                                ? prev.length > 1
                                  ? prev.filter((x) => x !== k)
                                  : prev
                                : [...prev, k]
                            )
                          }
                          className="accent-[#1E3A8A]"
                        />
                        <span className="truncate">{label}</span>
                      </label>
                    );
                  }
                )}
              </div>

              <select
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded"
              >
                {state.templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    Mẫu: {t.name} v{t.version}
                  </option>
                ))}
              </select>

              {selectedTemplateObj && (selectedTemplateObj.aiInstructions || selectedTemplateObj.sectionRules.length > 0) && (
                <div className="p-2 bg-purple-50 border border-purple-200 rounded text-[11px] text-purple-950 space-y-1">
                  <div className="font-bold">
                    Quy tắc AI sẽ tuân thủ theo mẫu này ({selectedTemplateObj.sectionRules.length} mục):
                  </div>
                  {selectedTemplateObj.aiInstructions && (
                    <p className="line-clamp-3 text-purple-900">
                      {selectedTemplateObj.aiInstructions}
                    </p>
                  )}
                </div>
              )}

              <div className="text-[11px] text-slate-600">
                Phạm vi tài liệu được phép dùng ({effectiveResources.length}):
                <div className="flex flex-wrap gap-1 mt-1">
                  {allowedCourseResources.map((r) => {
                    const selected =
                      selectedResourceIds.length === 0 ||
                      selectedResourceIds.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() =>
                          setSelectedResourceIds((prev) => {
                            const cur =
                              prev.length === 0
                                ? allowedCourseResources.map((x) => x.id)
                                : prev;
                            return cur.includes(r.id)
                              ? cur.filter((x) => x !== r.id)
                              : [...cur, r.id];
                          })
                        }
                        className={`px-1.5 py-0.5 rounded border text-[10px] ${
                          selected
                            ? "bg-blue-50 border-[#1E3A8A] text-[#1E3A8A] font-semibold"
                            : "bg-white border-slate-300 text-slate-400"
                        }`}
                      >
                        {r.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bước 4: Yêu cầu giảng viên */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="font-bold text-[#1E3A8A]">Bước 4 · Yêu cầu Giảng viên</div>
              <input
                type="text"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                placeholder="Đối tượng học"
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded"
              />
              <input
                type="text"
                value={teachingMethod}
                onChange={(e) => setTeachingMethod(e.target.value)}
                placeholder="Phương pháp giảng dạy"
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={depth}
                  onChange={(e) => setDepth(e.target.value)}
                  placeholder="Độ sâu kiến thức"
                  className="px-2 py-1 bg-white border border-slate-300 rounded"
                />
                <input
                  type="number"
                  min={4}
                  max={25}
                  value={slideCount}
                  onChange={(e) => setSlideCount(Number(e.target.value))}
                  placeholder="Số slide"
                  className="px-2 py-1 bg-white border border-slate-300 rounded tabular-nums"
                />
              </div>
              <input
                type="text"
                value={examplesHint}
                onChange={(e) => setExamplesHint(e.target.value)}
                placeholder="Ví dụ mong muốn / bối cảnh thực tiễn..."
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded"
              />
              <input
                type="text"
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                placeholder="Ý tưởng, phong cách hoặc ghi chú bổ sung..."
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded"
              />
            </div>
          </div>

          {/* Bước 5–6: Lập dàn ý & Chạy Job */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={isPlanningOutline || isJobRunning || sessions.length === 0}
              onClick={() => void handlePlanOutline()}
              className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-[#1E3A8A] bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-45 rounded-lg"
            >
              {isPlanningOutline ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Bước 5: AI Lập dàn ý duyệt trước</span>
            </button>

            <button
              type="button"
              disabled={isJobRunning || sessions.length === 0}
              onClick={() => void handleRunGenerationJob("ai")}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#1E3A8A] hover:bg-blue-900 disabled:opacity-45 rounded-lg"
            >
              {isJobRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current text-amber-300" />
              )}
              <span>Bước 6: Chạy Job AI sinh hồ sơ</span>
            </button>

            <button
              type="button"
              disabled={isJobRunning || sessions.length === 0}
              onClick={() => void handleRunGenerationJob("manual")}
              className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 disabled:opacity-45 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Khởi tạo bản nháp thủ công (không cần AI)</span>
            </button>

            {isJobRunning && (
              <button
                type="button"
                onClick={() => {
                  cancelJobRef.current = true;
                }}
                className="inline-flex items-center gap-1 px-3 py-2 font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                <StopCircle className="w-3.5 h-3.5" />
                <span>Hủy Job</span>
              </button>
            )}
          </div>

          {outline && (
            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg space-y-2">
              <div className="font-bold text-[#1E3A8A]">
                Dàn ý AI đề xuất: {outline.title} ({outline.sections.length} mục)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {outline.sections.map((s, idx) => (
                  <div key={idx} className="p-2 bg-white border border-blue-200 rounded">
                    <div className="font-semibold">
                      {s.heading} ({s.minutes} phút)
                    </div>
                    <div className="text-[11px] text-slate-600">{s.summary}</div>
                  </div>
                ))}
              </div>
              {outline.missingInputs.length > 0 && (
                <div className="text-[11px] text-amber-900">
                  ⚠ Thiếu đầu vào: {outline.missingInputs.join(" | ")}
                </div>
              )}
            </div>
          )}

          {/* Hàng đợi Job gần đây */}
          {state.generationJobs.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-600">
                Hàng đợi tác vụ sinh hồ sơ (Job Queue):
              </div>
              <div className="flex flex-wrap gap-2">
                {state.generationJobs.slice(0, 4).map((j) => (
                  <div
                    key={j.id}
                    className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] flex items-center gap-2"
                  >
                    <span className="font-semibold">{j.artifactKinds.join(",")}</span>
                    <span className="tabular-nums">{j.progress}%</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-semibold ${
                        j.status === "completed"
                          ? "bg-emerald-100 text-emerald-800"
                          : j.status === "failed"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {j.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TRÌNH BIÊN TẬP HỒ SƠ & REVISION DIFF */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
          <div className="font-bold text-[#1E3A8A]">
            Hồ sơ đã sinh ({courseArtifacts.length})
          </div>
          {courseArtifacts.length === 0 ? (
            <p className="text-slate-500">Chưa có hồ sơ nào cho học phần này.</p>
          ) : (
            <div className="space-y-1.5 max-h-[480px] overflow-y-auto">
              {courseArtifacts.map((art) => {
                const rev = state.revisions.find((r) => r.id === art.currentRevisionId);
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => {
                      setActiveArtifactId(art.id);
                      setCompareRevisionId("");
                    }}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                      activeArtifact?.id === art.id
                        ? "bg-blue-50 border-[#1E3A8A]"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="font-bold text-slate-900 line-clamp-2">{art.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                      <span className="px-1.5 py-0.5 bg-slate-100 rounded font-semibold">
                        {ARTIFACT_KIND_LABELS[art.kind]}
                      </span>
                      <span className="font-mono">v{rev?.version || 1}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-semibold ${
                          rev?.status === "approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : rev?.status === "in_review"
                              ? "bg-blue-100 text-[#1E3A8A]"
                              : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {rev?.status || "draft"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Chi tiết Revision Editor */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 space-y-4 text-xs">
          {!activeArtifact || !currentRevision || !displayRevision ? (
            <div className="py-10 text-center text-slate-500">
              Chọn một hồ sơ bên trái hoặc chạy Wizard phía trên để biên tập.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <h4 className="font-display text-sm font-bold text-[#1E3A8A]">
                    {displayRevision.structuredContent.title} (v{currentRevision.version} ·{" "}
                    {currentRevision.status})
                  </h4>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Lịch sử: {artifactRevisions.length} phiên bản · Người tạo: {currentRevision.createdBy}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Tách chế độ xem Bản GV vs Bản SV */}
                  {actor.role !== "student" && (
                    <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setPreviewAudience("teacher")}
                        className={`px-2.5 py-1 font-semibold ${
                          previewAudience === "teacher"
                            ? "bg-[#1E3A8A] text-white"
                            : "bg-white text-slate-600"
                        }`}
                      >
                        Bản Giảng viên
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewAudience("student")}
                        className={`px-2.5 py-1 font-semibold ${
                          previewAudience === "student"
                            ? "bg-emerald-700 text-white"
                            : "bg-white text-slate-600"
                        }`}
                      >
                        <Eye className="w-3 h-3 inline mr-1" />
                        Bản Sinh viên (ẩn đáp án)
                      </button>
                    </div>
                  )}

                  {artifactRevisions.length > 1 && (
                    <select
                      value={compareRevisionId}
                      onChange={(e) => setCompareRevisionId(e.target.value)}
                      className="px-2 py-1 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="">So sánh phiên bản (Diff)</option>
                      {artifactRevisions
                        .filter((r) => r.id !== currentRevision.id)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            So với v{r.version} ({r.status})
                          </option>
                        ))}
                    </select>
                  )}
                </div>
              </div>

              {compareRevision && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <div className="font-bold text-[#1E3A8A] flex items-center gap-1.5">
                    <GitCompare className="w-4 h-4" />
                    <span>
                      So sánh Diff: v{compareRevision.version} ({compareRevision.status}) → v
                      {currentRevision.version} ({currentRevision.status})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2 bg-white border border-slate-200 rounded">
                      <div className="font-semibold text-slate-600 mb-1">
                        Phiên bản cũ v{compareRevision.version} ({compareRevision.changeSummary})
                      </div>
                      {compareRevision.structuredContent.sections.map((s) => (
                        <div key={s.id} className="mb-1">
                          <strong>{s.heading}:</strong> {s.content.slice(0, 120)}...
                        </div>
                      ))}
                    </div>
                    <div className="p-2 bg-emerald-50/50 border border-emerald-200 rounded">
                      <div className="font-semibold text-emerald-900 mb-1">
                        Phiên bản hiện tại v{currentRevision.version} ({currentRevision.changeSummary})
                      </div>
                      {currentRevision.structuredContent.sections.map((s) => (
                        <div key={s.id} className="mb-1">
                          <strong>{s.heading}:</strong> {s.content.slice(0, 120)}...
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Danh sách Sections (hỗ trợ sửa trực tiếp, khóa, sinh lại từng mục) */}
              <div className="space-y-3">
                {displayRevision.structuredContent.sections.map((sec) => (
                  <div
                    key={sec.id}
                    className={`p-3 rounded-lg border space-y-2 ${
                      sec.locked
                        ? "bg-amber-50/40 border-amber-300"
                        : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-[#1E3A8A]">
                        {sec.heading}
                        {sec.minutes !== undefined && (
                          <span className="ml-2 text-[11px] font-normal text-slate-600 tabular-nums">
                            ({sec.minutes} phút)
                          </span>
                        )}
                      </div>

                      {canEdit && previewAudience === "teacher" && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <label className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                            <input
                              type="checkbox"
                              checked={sec.studentVisible}
                              onChange={(e) =>
                                handleUpdateSectionField(sec.id, {
                                  studentVisible: e.target.checked,
                                })
                              }
                              className="accent-emerald-700"
                            />
                            <span>Hiện cho SV</span>
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateSectionField(sec.id, { locked: !sec.locked })
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] bg-white border border-slate-300 rounded"
                          >
                            {sec.locked ? (
                              <>
                                <Lock className="w-3 h-3 text-amber-600" />
                                <span>Đã khóa</span>
                              </>
                            ) : (
                              <>
                                <Unlock className="w-3 h-3 text-slate-500" />
                                <span>Khóa mục</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={sec.locked || regenSectionId === sec.id}
                            onClick={() => void handleRegenerateSingleSection(sec)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:opacity-40 rounded"
                          >
                            {regenSectionId === sec.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3 h-3" />
                            )}
                            <span>Sinh lại mục này</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {canEdit && previewAudience === "teacher" && !sec.locked ? (
                      <textarea
                        rows={3}
                        defaultValue={sec.content}
                        onBlur={(e) => {
                          if (e.target.value !== sec.content) {
                            handleUpdateSectionField(sec.id, { content: e.target.value });
                          }
                        }}
                        className="w-full p-2 bg-white border border-slate-300 rounded text-slate-800"
                      />
                    ) : (
                      <p className="text-slate-800 whitespace-pre-line">{sec.content}</p>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                      {previewAudience === "teacher" && sec.teacherAction && (
                        <div className="p-2 bg-white border border-slate-200 rounded">
                          <strong className="text-[#1E3A8A]">GV:</strong> {sec.teacherAction}
                        </div>
                      )}
                      {sec.studentAction && (
                        <div className="p-2 bg-white border border-slate-200 rounded">
                          <strong className="text-emerald-800">SV:</strong> {sec.studentAction}
                        </div>
                      )}
                    </div>

                    {sec.sourceRefs.length > 0 && (
                      <div className="text-[10px] text-slate-500">
                        Nguồn:{" "}
                        {sec.sourceRefs
                          .map((r) => `${r.fileName || r.sourceId} (${r.pageOrSection || r.locator || ""})`)
                          .join(" · ")}
                      </div>
                    )}
                  </div>
                ))}

                {canEdit && previewAudience === "teacher" && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={regenInstruction}
                      onChange={(e) => setRegenInstruction(e.target.value)}
                      placeholder="Gợi ý cho nút 'Sinh lại mục này' (VD: thêm 1 ví dụ về kiểm thử form đăng nhập)..."
                      className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
              </div>

              {/* Câu hỏi lượng giá trong hồ sơ */}
              {displayRevision.structuredContent.assessments.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="font-bold text-[#1E3A8A]">
                    Câu hỏi lượng giá ({displayRevision.structuredContent.assessments.length}) —{" "}
                    {previewAudience === "student"
                      ? "Đang ẩn đáp án & rubric (Bản Sinh viên)"
                      : "Hiển thị đầy đủ đáp án & rubric (Bản Giảng viên)"}
                  </div>
                  {displayRevision.structuredContent.assessments.map((q, idx) => (
                    <div key={q.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                      <div className="font-semibold text-slate-900">
                        Câu {idx + 1} ({q.type.toUpperCase()} · {q.points}đ): {q.prompt}
                      </div>
                      {q.options && (
                        <div className="grid grid-cols-2 gap-1 text-[11px]">
                          {q.options.map((opt, oi) => (
                            <div
                              key={oi}
                              className={`px-2 py-1 rounded border ${
                                previewAudience === "teacher" && oi === q.correctIndex
                                  ? "bg-emerald-50 border-emerald-300 font-semibold text-emerald-900"
                                  : "bg-white border-slate-200"
                              }`}
                            >
                              {String.fromCharCode(65 + oi)}. {opt}
                            </div>
                          ))}
                        </div>
                      )}
                      {previewAudience === "teacher" && (q.answer || q.rubric) && (
                        <div className="text-[11px] text-emerald-900 bg-emerald-50 p-2 rounded">
                          {q.answer && (
                            <div>
                              <strong>Đáp án:</strong> {q.answer}
                            </div>
                          )}
                          {q.rubric && (
                            <div>
                              <strong>Rubric:</strong> {q.rubric}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* NGÂN HÀNG CÂU HỎI HỌC PHẦN */}
      {canEdit && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
          <div className="font-bold text-[#1E3A8A]">
            Ngân hàng câu hỏi gắn CLO ({state.assessmentBank.filter((q) => q.courseVersionId === activeCourse.id).length} câu)
          </div>
          <form onSubmit={handleAddQuestionToBank} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <select
              value={newQCloId || courseClos[0]?.id || ""}
              onChange={(e) => setNewQCloId(e.target.value)}
              className="sm:col-span-2 px-2 py-1.5 bg-white border border-slate-300 rounded"
            >
              {courseClos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newQPrompt}
              onChange={(e) => setNewQPrompt(e.target.value)}
              placeholder="Nội dung câu hỏi..."
              className="sm:col-span-4 px-2 py-1.5 border border-slate-300 rounded"
            />
            <input
              type="text"
              value={newQAnswer}
              onChange={(e) => setNewQAnswer(e.target.value)}
              placeholder="Đáp án / Rubric chấm điểm (ẩn ở bản Sinh viên)"
              className="sm:col-span-4 px-2 py-1.5 border border-slate-300 rounded"
            />
            <input
              type="number"
              min={1}
              max={10}
              value={newQPoints}
              onChange={(e) => setNewQPoints(Number(e.target.value))}
              className="sm:col-span-1 px-2 py-1.5 border border-slate-300 rounded tabular-nums"
            />
            <button
              type="submit"
              className="sm:col-span-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 font-semibold text-white bg-[#1E3A8A] rounded"
            >
              <Save className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
