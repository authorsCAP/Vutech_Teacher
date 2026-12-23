import type {
  AgentStepState,
  DigitalMaterial,
  PendingPipelineGate,
} from "../types/vutech";

export type MacroStageStatus = "pending" | "active" | "waiting" | "done" | "warning";

export interface MacroWorkflowStage {
  stepNumber: number;
  key: "prepare" | "analyze_gate1" | "author_content" | "gate3_repair" | "ai_check_export";
  label: string;
  shortHint: string;
  status: MacroStageStatus;
}

export interface MacroStageInput {
  hasPlo: boolean;
  hasTemplate: boolean;
  courseCount: number;
  agentSteps: AgentStepState[];
  pendingGate: PendingPipelineGate | null;
  selectedMaterial: DigitalMaterial | null;
  isPreparingAi?: boolean;
  isPipelineRunning: boolean;
  isRepairingQuality: boolean;
  isCheckingQuality: boolean;
  isRefining: boolean;
  isExportBusy: boolean;
  activeActivityLabel: string | null;
}

export function computeMacroWorkflowStages(input: MacroStageInput): MacroWorkflowStage[] {
  const stepMap = new Map(input.agentSteps.map((s) => [s.key, s]));
  const s1 = stepMap.get("orchestrator");
  const s2 = stepMap.get("obe_mapper");
  const s3 = stepMap.get("knowledge_grounder");
  const s4 = stepMap.get("content_builder");
  const s5 = stepMap.get("assessment_builder");
  const s6 = stepMap.get("quality_gate");

  const prepReady = input.hasPlo && input.hasTemplate && input.courseCount > 0;
  const activeRunInProgress =
    Boolean(input.isPreparingAi) || input.isPipelineRunning || Boolean(input.pendingGate);
  const useSelectedMaterial = !activeRunInProgress && Boolean(input.selectedMaterial);

  const stage1Running =
    s1?.status === "running" || s2?.status === "running" || s3?.status === "running";
  const stage2DoneByAgents =
    s1?.status === "done" && s2?.status === "done" && s3?.status === "done";
  const stage3Running = s4?.status === "running" || s5?.status === "running";
  const stage3DoneByAgents = s4?.status === "done" && s5?.status === "done";

  const labelLower = (input.activeActivityLabel || "").toLowerCase();
  const stage4ActiveByAgent6 =
    s6?.status === "running" &&
    (labelLower.includes("cổng 3") || labelLower.includes("tự sửa") || labelLower.includes("12 luật"));
  const stage5ActiveByAgent6 = s6?.status === "running" && !stage4ActiveByAgent6;

  // Stage 1: Chuẩn bị 3 Tầng
  const prepareStatus: MacroStageStatus = input.isPreparingAi
    ? "active"
    : prepReady
      ? "done"
      : "active";

  // Stage 2: Phân tích & Cổng 1
  let analyzeStatus: MacroStageStatus = "pending";
  if (stage1Running) analyzeStatus = "active";
  else if (input.pendingGate) analyzeStatus = "waiting";
  else if (stage2DoneByAgents || useSelectedMaterial) analyzeStatus = "done";

  // Stage 3: Soạn 3C & Quiz
  let authorStatus: MacroStageStatus = "pending";
  if (stage3Running) authorStatus = "active";
  else if (stage3DoneByAgents || useSelectedMaterial) authorStatus = "done";

  // Stage 4: Cổng 3 & Tự sửa
  let gate3Status: MacroStageStatus = "pending";
  if (input.isRepairingQuality || stage4ActiveByAgent6) {
    gate3Status = "active";
  } else if (stage5ActiveByAgent6 || s6?.status === "done") {
    gate3Status = "done";
  } else if (useSelectedMaterial && input.selectedMaterial) {
    const g3 = input.selectedMaterial.gate3Report;
    if (!g3 || g3.blockingFailCount === 0) gate3Status = "done";
    else gate3Status = "warning";
  }

  // Stage 5: AI Check & Xuất bản
  let checkExportStatus: MacroStageStatus = "pending";
  if (
    input.isCheckingQuality ||
    stage5ActiveByAgent6 ||
    input.isRefining ||
    input.isExportBusy
  ) {
    checkExportStatus = "active";
  } else if (useSelectedMaterial && input.selectedMaterial) {
    const mat = input.selectedMaterial;
    const g3Blocking = mat.gate3Report?.blockingFailCount ?? 0;
    checkExportStatus = mat.rubric.passed && g3Blocking === 0 ? "done" : "warning";
  } else if (s6?.status === "done") {
    checkExportStatus = "done";
  }

  return [
    {
      stepNumber: 1,
      key: "prepare",
      label: "Chuẩn bị 3 Tầng",
      shortHint: input.isPreparingAi
        ? "Đang xử lý Tầng 1–2"
        : prepReady
          ? "Đủ PLO · Mẫu · Môn"
          : "Nạp PLO, Mẫu & Môn",
      status: prepareStatus,
    },
    {
      stepNumber: 2,
      key: "analyze_gate1",
      label: "Phân tích & Cổng 1",
      shortHint:
        analyzeStatus === "waiting"
          ? "Chờ GV duyệt khung"
          : analyzeStatus === "active"
            ? "Agent 1–3 đang chạy"
            : "PLO–CLO & KB",
      status: analyzeStatus,
    },
    {
      stepNumber: 3,
      key: "author_content",
      label: "Soạn 3C & Quiz",
      shortHint:
        authorStatus === "active" ? "Agent 4–5 đang viết" : "Khóa mẫu & Bloom",
      status: authorStatus,
    },
    {
      stepNumber: 4,
      key: "gate3_repair",
      label: "Cổng 3 & Tự sửa",
      shortHint:
        gate3Status === "active"
          ? "Đang kiểm & tự vá"
          : gate3Status === "warning"
            ? "Còn luật cần vá"
            : "12 luật chuẩn cứng",
      status: gate3Status,
    },
    {
      stepNumber: 5,
      key: "ai_check_export",
      label: "AI Check & Xuất bản",
      shortHint:
        checkExportStatus === "active"
          ? "AI đang thẩm định"
          : checkExportStatus === "warning"
            ? "Cần xem báo cáo"
            : checkExportStatus === "done"
              ? "Đạt chuẩn · Sẵn sàng"
              : "Rubric 28đ & Hồ sơ",
      status: checkExportStatus,
    },
  ];
}

export function computeWorkflowProgressPercent(stages: MacroWorkflowStage[]): number {
  if (stages.length === 0) return 0;
  let weight = 0;
  for (const st of stages) {
    if (st.status === "done") weight += 1;
    else if (st.status === "active" || st.status === "waiting" || st.status === "warning") {
      weight += 0.5;
    }
  }
  return Math.min(100, Math.round((weight / stages.length) * 100));
}
