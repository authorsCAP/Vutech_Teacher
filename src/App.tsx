import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  FolderArchive,
  GripVertical,
  Layers,
  Sparkles,
} from "lucide-react";
import { ApiKeyModal } from "./components/ApiKeyModal";
import { AuthGateScreen } from "./components/AuthGateScreen";
import { ChangePasswordModal } from "./components/ChangePasswordModal";
import { ClaudeKeyModal } from "./components/ClaudeKeyModal";
import { ToastStack, type ToastItem, type ToastTone } from "./components/ToastStack";
import { TopBar } from "./components/TopBar";
import {
  enhanceSingleSlideWithClaude,
  generateSlideDeckWithClaude,
  getStoredClaudeModel,
  isClaudeConnected as checkClaudeConnected,
} from "./services/claudeSlideService";
import {
  clearLocalLecturerSession,
  fetchServerAuthSession,
  getStoredLocalLecturer,
  logoutServerAccount,
  signInAsLocalLecturer,
  type AuthBackendMode,
} from "./services/authService";
import {
  fetchDatabaseStatus,
  loadRemoteWorkspace,
  saveRemoteWorkspace,
} from "./services/dbService";
import { isTestDeploymentSite } from "./utils/envBadge";

const LeftResourcePanel = lazy(() =>
  import("./components/LeftResourcePanel").then((m) => ({
    default: m.LeftResourcePanel,
  }))
);
const CenterWorkbench = lazy(() =>
  import("./components/CenterWorkbench").then((m) => ({
    default: m.CenterWorkbench,
  }))
);
const RightMaterialsPanel = lazy(() =>
  import("./components/RightMaterialsPanel").then((m) => ({
    default: m.RightMaterialsPanel,
  }))
);
const ScheduleBuilderModal = lazy(() =>
  import("./components/ScheduleBuilderModal").then((m) => ({
    default: m.ScheduleBuilderModal,
  }))
);
const LessonReadViewModal = lazy(() =>
  import("./components/LessonReadViewModal").then((m) => ({
    default: m.LessonReadViewModal,
  }))
);
const LessonRefineModal = lazy(() =>
  import("./components/LessonRefineModal").then((m) => ({
    default: m.LessonRefineModal,
  }))
);
import {
  askMaterialsWithAI,
  auditMaterialsWithAI,
  cancelActiveAiOperations,
  designVutechTemplateWithAI,
  extractCourseSyllabusWithAI,
  generateCustomDossierWithAI,
  generateCustomSlideWithAI,
  generateSlidesWithAI,
  generateVideoScenesWithAI,
  getStoredActiveModel,
  getStoredAvailableModels,
  getStoredPersonalApiKey,
  isAiOperationCancelledError,
  isValidApiKeyFormat,
  MissingPersonalApiKeyError,
  parsePloItemsWithAI,
  readSummarizeMaterialsWithAI,
  refineMaterialAndRegradeWithAI,
  refineSingleSlideWithAI,
  resetAiCancellation,
  runAgent1Orchestrator,
  runAgent2ObeMapper,
  runAgent3KnowledgeGrounder,
  runAgent4ContentBuilder,
  runAgent5AssessmentBuilder,
  runAgent6QualityGateReviewer,
  runTargetedAgent4ContentRepair,
  setOnModelAutoSwitched,
  setStoredActiveModel,
} from "./services/geminiService";
import type {
  AgentStepKey,
  AgentStepState,
  AgentStepStatus,
  ApprovedArtifactItem,
  ArtifactFormatKey,
  ClaudeSlideModel,
  CourseItem,
  CourseSchedule,
  DbSyncState,
  DigitalMaterial,
  GoogleLecturerUser,
  LecturerRole,
  MaterialActionMode,
  MaterialActionResult,
  OutputFormatKey,
  PendingPipelineGate,
  PipelineLogEntry,
  PipelineLogStatus,
  PreviewFormatTab,
  QualityLoopConfig,
  QualityLoopRunLog,
  ScheduleRow,
  SelectedOutputsConfig,
  SlideItem,
  SlideThemeKey,
  SupplementaryMaterialItem,
  VutechWorkspaceData,
} from "./types/vutech";
import {
  autoPatchLessonDeterministic,
  evaluateGate3Rules,
  isCandidateQualityBetter,
  routeQualityRepairTargets,
} from "./utils/qualityGateEngine";
import { buildInstantSlideDeckNoApi } from "./utils/slideDeckQuality";
import {
  exportAudioScriptToText,
  exportLessonToDocx,
  exportSlidesToPptx,
  exportVideoScriptToText,
} from "./utils/exporters";
import {
  buildApprovedFileName,
  buildTemplateId,
  createApprovedArtifactSnapshot,
  enforceTemplateLockOnBlocks,
  getActiveTemplateDisplayName,
  getFormatDraftVersion,
  hydrateMaterialFromApprovedSnapshot,
  verifyTemplateStructureFidelity,
} from "./utils/lessonVersioning";
import { exportScheduleToTemplateFile } from "./utils/scheduleEngine";
import {
  downloadAudioFile,
  downloadJpgPage,
  downloadVideoFile,
  exportJpgPagesToPdf,
  renderLessonVideo,
  renderMaterialToJpgPages,
  synthesizeLessonAudio,
} from "./utils/mediaExporters";
import {
  extractTemplateHeadings,
  isInternalTemplateMarker,
  stripTechnicalTemplateMarkersOnly,
  stripTemplateMarkers,
} from "./utils/fileReader";
import {
  extractTemplatePlaceholderSlots,
  fillPlaceholdersInBlocks,
} from "./utils/templatePlaceholders";
import {
  buildLessonInputKey,
  buildPloSetId,
  downloadWorkspaceBackup,
  EMPTY_WORKSPACE,
  getPloSetDisplayName,
  isWorkspaceEmpty,
  loadWorkspaceData,
  mergeRemoteAndLocalWorkspace,
  normalizeWorkspaceData,
  parseWorkspaceBackupFile,
  saveWorkspaceData,
} from "./utils/storage";

const INITIAL_AGENT_STEPS: AgentStepState[] = [
  {
    key: "orchestrator",
    stepNumber: 1,
    title: "Sync & Parser Agent",
    subtitle: "Xác thực nguồn & khóa mẫu Tầng 1",
    status: "idle",
  },
  {
    key: "obe_mapper",
    stepNumber: 2,
    title: "OBE & Pacing Agent",
    subtitle: "Ánh xạ PLO–CLO–Bloom & nhịp 15–20'",
    status: "idle",
  },
  {
    key: "knowledge_grounder",
    stepNumber: 3,
    title: "Grounder & Empathize",
    subtitle: "Rào cản SV & Khối tri thức KB",
    status: "idle",
  },
  {
    key: "content_builder",
    stepNumber: 4,
    title: "Content 3C Builder",
    subtitle: "Toàn văn 3C khóa 100% mẫu",
    status: "idle",
  },
  {
    key: "assessment_builder",
    stepNumber: 5,
    title: "Assessment & Flashcards",
    subtitle: "Quiz Bloom, phản hồi & Flashcards",
    status: "idle",
  },
  {
    key: "quality_gate",
    stepNumber: 6,
    title: "Gate 3 & Rubric Loop",
    subtitle: "Đảm bảo Rubric cao & tự lặp sửa",
    status: "idle",
  },
];

const DEFAULT_SELECTED_OUTPUTS: SelectedOutputsConfig = {
  docx: true,
  pptx: false,
  pdf: false,
  mp3: false,
  mp4: false,
};

const LEFT_WIDTH_KEY = "vutech_left_panel_width";
const RIGHT_WIDTH_KEY = "vutech_right_panel_width";

function buildFreshAgentSteps(activeTemplateName?: string): AgentStepState[] {
  return INITIAL_AGENT_STEPS.map((step) =>
    step.key === "orchestrator" && activeTemplateName
      ? { ...step, subtitle: `Khóa cấu trúc: ${activeTemplateName}` }
      : step.key === "content_builder" && activeTemplateName
        ? { ...step, subtitle: `Hoạt động theo ${activeTemplateName}` }
        : step.key === "assessment_builder" && activeTemplateName
          ? { ...step, subtitle: `Đổ slot vào ${activeTemplateName}` }
          : { ...step }
  );
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<GoogleLecturerUser | null>(null);
  const [authMode, setAuthMode] = useState<AuthBackendMode>("postgresql");
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState<boolean>(false);

  const [workspace, setWorkspace] = useState<VutechWorkspaceData>(() =>
    normalizeWorkspaceData(EMPTY_WORKSPACE)
  );
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);
  const [dbSyncState, setDbSyncState] = useState<DbSyncState>({
    provider: "local_only",
    configured: false,
    connected: false,
    label: "CSDL cục bộ trình duyệt",
    syncing: false,
  });
  const workspaceRef = useRef<VutechWorkspaceData>(workspace);
  workspaceRef.current = workspace;
  const skipNextRemoteSaveRef = useRef(false);
  const lastRestoredInputKeyRef = useRef<string>("");

  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [selectedScheduleSessionNumber, setSelectedScheduleSessionNumber] = useState<
    number | null
  >(null);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [allowStandardKnowledgeFallback, setAllowStandardKnowledgeFallback] =
    useState(false);
  const [lessonTitle, setLessonTitle] = useState("");
  const [draftMainText, setDraftMainText] = useState("");
  const [draftMainFileName, setDraftMainFileName] = useState<string | undefined>();
  const [supplementaryDocs, setSupplementaryDocs] = useState<
    SupplementaryMaterialItem[]
  >([]);
  const [lecturerIdeas, setLecturerIdeas] = useState("");

  const [selectedOutputs, setSelectedOutputs] =
    useState<SelectedOutputsConfig>(DEFAULT_SELECTED_OUTPUTS);

  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
  const [readViewTarget, setReadViewTarget] = useState<{
    materialId: string;
    format: ArtifactFormatKey;
    approvedItem?: ApprovedArtifactItem;
  } | null>(null);
  const [refineTarget, setRefineTarget] = useState<{
    materialId: string;
    format: ArtifactFormatKey;
  } | null>(null);
  const [leftPanelWidth, setLeftPanelWidth] = useState<number>(() => {
    try {
      const n = Number(localStorage.getItem(LEFT_WIDTH_KEY));
      if (Number.isFinite(n) && n >= 270 && n <= 520) return n;
    } catch {
      // ignore
    }
    return 335;
  });
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(() => {
    try {
      const n = Number(localStorage.getItem(RIGHT_WIDTH_KEY));
      if (Number.isFinite(n) && n >= 285 && n <= 540) return n;
    } catch {
      // ignore
    }
    return 355;
  });
  const [mobilePanelTab, setMobilePanelTab] = useState<
    "resources" | "workbench" | "materials"
  >("resources");
  const [isLeftPanelOpen, setIsLeftPanelOpen] = useState(true);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(true);
  const [activeTierSignal, setActiveTierSignal] = useState<{
    tier: 1 | 2 | 3;
    seq: number;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [checkedMaterialIds, setCheckedMaterialIds] = useState<string[]>([]);
  const [activePreviewTab, setActivePreviewTab] = useState<PreviewFormatTab>("docx");
  const [refinementPrompt, setRefinementPrompt] = useState("");

  const [agentSteps, setAgentSteps] = useState<AgentStepState[]>(INITIAL_AGENT_STEPS);
  const [pendingGate, setPendingGate] = useState<PendingPipelineGate | null>(null);
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [isSavingPlo, setIsSavingPlo] = useState(false);
  const [isDesigningTemplate, setIsDesigningTemplate] = useState(false);
  const [isAddingCourse, setIsAddingCourse] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [isCheckingQuality, setIsCheckingQuality] = useState(false);
  const [isRepairingQuality, setIsRepairingQuality] = useState(false);
  const [isGeneratingDossier, setIsGeneratingDossier] = useState(false);
  const [pipelineLogs, setPipelineLogs] = useState<PipelineLogEntry[]>([]);
  const [pipelineStartedAt, setPipelineStartedAt] = useState<number | null>(null);
  const pipelineStartedAtRef = useRef<number | null>(null);
  const [pipelineFinishedDurationSec, setPipelineFinishedDurationSec] = useState<
    number | null
  >(null);
  const [activeActivityLabel, setActiveActivityLabel] = useState<string | null>(null);
  const [sessionApiCalls, setSessionApiCalls] = useState<number>(0);
  const [aiCheckAutoExpandSeq, setAiCheckAutoExpandSeq] = useState<number>(0);
  const [qualityLoopConfig, setQualityLoopConfig] = useState<QualityLoopConfig>({
    targetRubricScore: 21,
    maxAutoLoops: 1,
  });
  const [isGeneratingSlides, setIsGeneratingSlides] = useState(false);
  const [isAddingCustomSlide, setIsAddingCustomSlide] = useState(false);
  const [isRefiningSingleSlide, setIsRefiningSingleSlide] = useState(false);
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
  const [isGeneratingPdfJpg, setIsGeneratingPdfJpg] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [isRenderingMp4, setIsRenderingMp4] = useState(false);

  const [isRunningMaterialAction, setIsRunningMaterialAction] = useState(false);
  const [materialActionResult, setMaterialActionResult] =
    useState<MaterialActionResult | null>(null);

  const [lastSyncNotice, setLastSyncNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [isClaudeKeyModalOpen, setIsClaudeKeyModalOpen] = useState(false);
  const [claudeConnected, setClaudeConnected] = useState<boolean>(() =>
    checkClaudeConnected()
  );
  const [claudeModel, setClaudeModel] = useState<ClaudeSlideModel>(() =>
    getStoredClaudeModel()
  );
  const [isGeneratingClaudeSlides, setIsGeneratingClaudeSlides] = useState(false);
  const [isGeminiConnected, setIsGeminiConnected] = useState<boolean>(() => {
    const key = getStoredPersonalApiKey();
    const model = getStoredActiveModel();
    return isValidApiKeyFormat(key) && Boolean(model);
  });
  const [activeModel, setActiveModel] = useState<string>(() => getStoredActiveModel());
  const [availableModels, setAvailableModels] = useState<string[]>(() =>
    getStoredAvailableModels()
  );

  const pushToast = useCallback(
    (tone: ToastTone, message: string, title?: string) => {
      const clean = message.trim();
      if (!clean) return;
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, message: clean }]);
      const durationMs = tone === "error" || tone === "warning" ? 7000 : 4200;
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    if (!errorMessage) return;
    pushToast("error", errorMessage);
    setErrorMessage(null);
  }, [errorMessage, pushToast]);

  const handleFocusTier = useCallback((tier: 1 | 2 | 3) => {
    setIsLeftPanelOpen(true);
    setMobilePanelTab("resources");
    setActiveTierSignal((prev) => ({ tier, seq: (prev?.seq || 0) + 1 }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const verifyInitialSession = async () => {
      const session = await fetchServerAuthSession();
      if (cancelled) return;
      if (session.configured) {
        setAuthMode("postgresql");
        if (session.authenticated && session.user) {
          setCurrentUser(session.user);
        } else {
          clearLocalLecturerSession();
          setCurrentUser(null);
        }
      } else {
        setAuthMode("local_only");
        setCurrentUser(getStoredLocalLecturer());
      }
      setIsCheckingAuth(false);
    };
    void verifyInitialSession();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isTestDeploymentSite() && !document.title.startsWith("[TEST]")) {
      document.title = `[TEST] ${document.title}`;
    }
  }, []);

  const cleanLoadedWorkspace = useCallback(
    (loaded: VutechWorkspaceData): VutechWorkspaceData => {
      const normalized = normalizeWorkspaceData(loaded);
      const cleanTemplates = (normalized.templateLibrary || []).map((tpl) => {
        const cleanedContent = stripTechnicalTemplateMarkersOnly(tpl.content || "");
        const placeholders =
          tpl.detectedPlaceholders && tpl.detectedPlaceholders.length > 0
            ? tpl.detectedPlaceholders
            : extractTemplatePlaceholderSlots(cleanedContent);
        return {
          ...tpl,
          templateId: tpl.templateId || buildTemplateId(tpl.source),
          content: cleanedContent,
          detectedHeadings: (tpl.detectedHeadings || []).filter(
            (h) => !isInternalTemplateMarker(h)
          ),
          detectedPlaceholders: placeholders.length > 0 ? placeholders : undefined,
        };
      });
      const cleanedMaterials = normalized.materials.map((m) => ({
        ...m,
        lessonObjectives: (m.lessonObjectives || [])
          .map((o) => stripTemplateMarkers(String(o || "")))
          .filter(Boolean),
        lessonSections: (m.lessonSections || []).map((s) => ({
          ...s,
          heading: stripTemplateMarkers(s.heading || ""),
          content: stripTemplateMarkers(s.content || ""),
          examples: s.examples ? stripTemplateMarkers(s.examples) : undefined,
          keyTakeaways: s.keyTakeaways
            ? s.keyTakeaways
                .map((k) => stripTemplateMarkers(String(k || "")))
                .filter(Boolean)
            : undefined,
          slideContent: s.slideContent
            ? stripTemplateMarkers(s.slideContent)
            : undefined,
          speakerNotes: s.speakerNotes
            ? stripTemplateMarkers(s.speakerNotes)
            : undefined,
        })),
        references: (m.references || [])
          .map((r) => stripTemplateMarkers(String(r || "")))
          .filter(Boolean),
        templateAlignedBlocks:
          m.templateAlignedBlocks && m.templateAlignedBlocks.length > 0
            ? m.templateAlignedBlocks.map((b) => ({
                ...b,
                heading: stripTemplateMarkers(b.heading || ""),
                paragraphs: (b.paragraphs || [])
                  .map((p) => stripTemplateMarkers(String(p || "")))
                  .filter(Boolean),
                tableHeaders: b.tableHeaders?.map((h) =>
                  stripTemplateMarkers(String(h || ""))
                ),
                tableRows: b.tableRows?.map((r) =>
                  Array.isArray(r)
                    ? r.map((c) => stripTemplateMarkers(String(c || "")))
                    : []
                ),
              }))
            : m.templateAlignedBlocks,
      }));
      return normalizeWorkspaceData({
        ...normalized,
        templateLibrary: cleanTemplates,
        materials: cleanedMaterials,
      });
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    setWorkspaceLoaded(false);
    const userEmail = currentUser?.email;

    const bootstrapWorkspace = async () => {
      const localRaw = await loadWorkspaceData(userEmail);
      let resolved = cleanLoadedWorkspace(localRaw);

      if (!cancelled) {
        setWorkspace(resolved);
        if (resolved.templateData) {
          setAgentSteps(
            buildFreshAgentSteps(getActiveTemplateDisplayName(resolved.templateData))
          );
        }
        setSelectedCourseId(resolved.courses[0]?.id || "");
        setSelectedMaterialId(resolved.materials[0]?.id || null);
      }

      if (userEmail) {
        setDbSyncState((prev) => ({ ...prev, syncing: true }));
        const [status, remote] = await Promise.all([
          fetchDatabaseStatus(),
          loadRemoteWorkspace(userEmail),
        ]);
        if (cancelled) return;

        if (remote.authRequired) {
          clearLocalLecturerSession();
          setCurrentUser(null);
          pushToast(
            "warning",
            "Phiên đăng nhập đã hết hạn hoặc mật khẩu vừa được thay đổi. Vui lòng đăng nhập lại.",
            "Yêu cầu đăng nhập lại"
          );
          return;
        }

        if (remote.configured && remote.connected) {
          if (remote.exists && remote.data) {
            const merged = cleanLoadedWorkspace(
              mergeRemoteAndLocalWorkspace(resolved, remote.data)
            );
            resolved = merged;
            skipNextRemoteSaveRef.current = true;
            setWorkspace(merged);
            void saveWorkspaceData(merged, userEmail);
            if (merged.templateData) {
              setAgentSteps(
                buildFreshAgentSteps(getActiveTemplateDisplayName(merged.templateData))
              );
            }
            if (merged.courses.length > 0) {
              setSelectedCourseId((curr) =>
                curr && merged.courses.some((c) => c.id === curr)
                  ? curr
                  : merged.courses[0].id
              );
            }
            if (merged.materials.length > 0) {
              setSelectedMaterialId((curr) =>
                curr && merged.materials.some((m) => m.id === curr)
                  ? curr
                  : merged.materials[0].id
              );
            }
            setDbSyncState({
              provider: "postgresql",
              configured: true,
              connected: true,
              label: remote.label || status.label,
              syncing: false,
              lastSavedAt: remote.updatedAt || Date.now(),
            });
          } else if (!isWorkspaceEmpty(resolved) && currentUser) {
            // Di chuyển tự động dữ liệu cục bộ lên PostgreSQL ở lần đầu kết nối
            const saveRes = await saveRemoteWorkspace(currentUser, resolved);
            if (!cancelled) {
              setDbSyncState({
                provider: "postgresql",
                configured: true,
                connected: saveRes.connected,
                label: saveRes.label || status.label,
                syncing: false,
                lastSavedAt: saveRes.savedAt || Date.now(),
                error: saveRes.error,
              });
            }
          } else {
            setDbSyncState({
              provider: "postgresql",
              configured: true,
              connected: true,
              label: remote.label || status.label,
              syncing: false,
            });
          }
        } else {
          setDbSyncState({
            ...status,
            syncing: false,
            error: remote.error || status.error,
          });
        }
      } else {
        const status = await fetchDatabaseStatus();
        if (!cancelled) {
          setDbSyncState({ ...status, syncing: false });
        }
      }

      if (!cancelled) {
        setWorkspaceLoaded(true);
      }
    };

    void bootstrapWorkspace();
    return () => {
      cancelled = true;
    };
  }, [currentUser?.email, cleanLoadedWorkspace]);

  useEffect(() => {
    setOnModelAutoSwitched((newModel) => {
      setActiveModel(newModel);
    });
    return () => setOnModelAutoSwitched(null);
  }, []);

  // Tự động lưu cục bộ IndexedDB (600ms debounce)
  useEffect(() => {
    if (!workspaceLoaded) return;
    const userEmail = currentUser?.email;
    const timer = window.setTimeout(() => {
      void saveWorkspaceData(workspace, userEmail).then(() => {
        setDbSyncState((prev) =>
          prev.provider === "local_only"
            ? { ...prev, lastSavedAt: Date.now() }
            : prev
        );
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [workspace, workspaceLoaded, currentUser?.email]);

  // Tự động đồng bộ sang PostgreSQL Server / Cloud khi đã cấu hình DATABASE_URL (1400ms debounce)
  useEffect(() => {
    if (!workspaceLoaded || !currentUser?.email || !dbSyncState.configured) return;
    if (skipNextRemoteSaveRef.current) {
      skipNextRemoteSaveRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      setDbSyncState((prev) => ({ ...prev, syncing: true }));
      void saveRemoteWorkspace(currentUser, workspaceRef.current).then((res) => {
        if (res.authRequired) {
          clearLocalLecturerSession();
          setCurrentUser(null);
          pushToast(
            "warning",
            "Phiên đăng nhập đã hết hạn. Dữ liệu cục bộ vẫn an toàn — vui lòng đăng nhập lại để đồng bộ lên CSDL.",
            "Cần đăng nhập lại"
          );
          return;
        }
        setDbSyncState((prev) => ({
          ...prev,
          provider: res.configured ? "postgresql" : "local_only",
          configured: res.configured,
          connected: res.connected,
          label: res.label || prev.label,
          syncing: false,
          lastSavedAt: res.savedAt || prev.lastSavedAt,
          error: res.error,
        }));
      });
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [workspace, workspaceLoaded, currentUser, dbSyncState.configured]);

  // Tự động khôi phục Tài liệu tham khảo & Ý tưởng GV đã lưu khi chọn lại Bài học cũ
  useEffect(() => {
    if (!workspaceLoaded) return;
    const key = buildLessonInputKey(selectedCourseId, lessonTitle);
    if (!key) {
      lastRestoredInputKeyRef.current = "";
      return;
    }
    if (lastRestoredInputKeyRef.current === key) return;
    const saved = workspace.lessonInputs?.[key];
    if (saved) {
      lastRestoredInputKeyRef.current = key;
      setSupplementaryDocs(saved.supplementaryDocs || []);
      setLecturerIdeas(saved.lecturerIdeas || "");
      setAllowStandardKnowledgeFallback(
        Boolean(saved.allowStandardKnowledgeFallback)
      );
    } else if (lastRestoredInputKeyRef.current) {
      // Đổi sang bài học mới chưa có bản lưu riêng -> làm sạch nguồn riêng của bài cũ
      lastRestoredInputKeyRef.current = key;
      setSupplementaryDocs([]);
      setLecturerIdeas("");
      setAllowStandardKnowledgeFallback(false);
    }
  }, [selectedCourseId, lessonTitle, workspaceLoaded, workspace.lessonInputs]);

  const persistCurrentLessonInput = useCallback(
    (patch: {
      supplementaryDocs?: SupplementaryMaterialItem[];
      lecturerIdeas?: string;
      allowStandardKnowledgeFallback?: boolean;
      selectedScheduleSessionNumber?: number | null;
    }) => {
      const key = buildLessonInputKey(selectedCourseId, lessonTitle);
      if (!key) return;
      lastRestoredInputKeyRef.current = key;
      setWorkspace((prev) => {
        const existing = prev.lessonInputs?.[key];
        const nextRecord = {
          inputKey: key,
          courseId: selectedCourseId,
          lessonTitle: lessonTitle.trim(),
          selectedScheduleSessionNumber:
            patch.selectedScheduleSessionNumber !== undefined
              ? patch.selectedScheduleSessionNumber
              : (existing?.selectedScheduleSessionNumber ??
                  selectedScheduleSessionNumber),
          supplementaryDocs:
            patch.supplementaryDocs !== undefined
              ? patch.supplementaryDocs
              : existing?.supplementaryDocs ?? supplementaryDocs,
          lecturerIdeas:
            patch.lecturerIdeas !== undefined
              ? patch.lecturerIdeas
              : existing?.lecturerIdeas ?? lecturerIdeas,
          allowStandardKnowledgeFallback:
            patch.allowStandardKnowledgeFallback !== undefined
              ? patch.allowStandardKnowledgeFallback
              : existing?.allowStandardKnowledgeFallback ??
                allowStandardKnowledgeFallback,
          updatedAt: Date.now(),
        };
        return {
          ...prev,
          lessonInputs: {
            ...(prev.lessonInputs || {}),
            [key]: nextRecord,
          },
        };
      });
    },
    [
      selectedCourseId,
      lessonTitle,
      selectedScheduleSessionNumber,
      supplementaryDocs,
      lecturerIdeas,
      allowStandardKnowledgeFallback,
    ]
  );

  const handleSyncDbNow = async () => {
    if (!currentUser?.email) return;
    setDbSyncState((prev) => ({ ...prev, syncing: true, error: undefined }));
    const status = await fetchDatabaseStatus();
    if (!status.configured) {
      await saveWorkspaceData(workspaceRef.current, currentUser.email);
      setDbSyncState({
        ...status,
        syncing: false,
        lastSavedAt: Date.now(),
      });
      pushToast(
        "info",
        "Đang lưu an toàn trên CSDL cục bộ trình duyệt. Để đồng bộ đa thiết bị, cấu hình biến DATABASE_URL (PostgreSQL) trên Vercel hoặc Server trường.",
        "CSDL cục bộ đã lưu"
      );
      return;
    }

    const remote = await loadRemoteWorkspace(currentUser.email);
    let target = workspaceRef.current;
    if (remote.connected && remote.exists && remote.data) {
      target = cleanLoadedWorkspace(
        mergeRemoteAndLocalWorkspace(workspaceRef.current, remote.data)
      );
      skipNextRemoteSaveRef.current = true;
      setWorkspace(target);
      await saveWorkspaceData(target, currentUser.email);
    }

    const saveRes = await saveRemoteWorkspace(currentUser, target);
    setDbSyncState({
      provider: saveRes.configured ? "postgresql" : "local_only",
      configured: saveRes.configured,
      connected: saveRes.connected,
      label: saveRes.label || status.label,
      syncing: false,
      lastSavedAt: saveRes.savedAt || Date.now(),
      error: saveRes.error,
    });

    if (saveRes.saved) {
      pushToast(
        "success",
        `Đã đồng bộ ${target.ploSets?.length || 0} bộ PLO, ${target.templateLibrary?.length || 0} mẫu, ${target.courses.length} học phần và ${target.materials.length} bài giảng với ${saveRes.label || "PostgreSQL"}.`,
        "Đồng bộ CSDL thành công"
      );
    } else {
      pushToast(
        "warning",
        saveRes.error || "Chưa kết nối được PostgreSQL — dữ liệu vẫn an toàn tại CSDL cục bộ.",
        "Cảnh báo đồng bộ CSDL"
      );
    }
  };

  const resetSessionUiState = useCallback(() => {
    setWorkspace(normalizeWorkspaceData(EMPTY_WORKSPACE));
    setWorkspaceLoaded(false);
    setSelectedCourseId("");
    setSelectedScheduleSessionNumber(null);
    setSelectedMaterialId(null);
    setCheckedMaterialIds([]);
    setPendingGate(null);
    setLessonTitle("");
    setDraftMainText("");
    setDraftMainFileName(undefined);
    setSupplementaryDocs([]);
    setLecturerIdeas("");
    setAllowStandardKnowledgeFallback(false);
    setRefinementPrompt("");
    setMaterialActionResult(null);
    setReadViewTarget(null);
    setRefineTarget(null);
    setAgentSteps(buildFreshAgentSteps());
    setLastSyncNotice(null);
    setErrorMessage(null);
    setPipelineLogs([]);
    setPipelineFinishedDurationSec(null);
    setSessionApiCalls(0);
    setIsChangePasswordOpen(false);
    lastRestoredInputKeyRef.current = "";
  }, []);

  const handleServerAuthenticated = (
    user: GoogleLecturerUser,
    meta?: { claimedLegacy?: boolean; isNewAccount?: boolean }
  ) => {
    resetSessionUiState();
    setCurrentUser(user);
    if (meta?.claimedLegacy) {
      pushToast(
        "success",
        `Đã đặt mật khẩu bảo vệ & giữ nguyên toàn bộ dữ liệu cũ của ${user.email}.`,
        "Kích hoạt tài khoản thành công"
      );
    } else if (meta?.isNewAccount) {
      pushToast(
        "success",
        `Chào mừng ${user.displayName}! Không gian học liệu riêng của Thầy/Cô đã sẵn sàng.`,
        "Đăng ký thành công"
      );
    } else {
      pushToast(
        "success",
        `Đang đồng bộ kho học liệu riêng của ${user.displayName} (${user.email}).`,
        "Đăng nhập thành công"
      );
    }
  };

  const handleLocalSignIn = (profile: {
    displayName: string;
    email?: string;
    role?: LecturerRole;
    orgUnit?: string;
  }) => {
    resetSessionUiState();
    const user = signInAsLocalLecturer(profile);
    setCurrentUser(user);
  };

  const handleSignOut = () => {
    void logoutServerAccount();
    clearLocalLecturerSession();
    resetSessionUiState();
    setCurrentUser(null);
    pushToast("info", "Đã đăng xuất an toàn khỏi phiên làm việc Giảng viên.");
  };

  const centerWorkbenchRef = useRef<HTMLDivElement | null>(null);
  const dragPanelRef = useRef<"left" | "right" | null>(null);
  const dragStartXRef = useRef(0);
  const dragStartWidthRef = useRef(0);

  useEffect(() => {
    const onMouseMove = (ev: MouseEvent) => {
      if (!dragPanelRef.current) return;
      const dx = ev.clientX - dragStartXRef.current;
      const maxWidth = Math.min(540, Math.max(300, Math.floor(window.innerWidth * 0.34)));
      if (dragPanelRef.current === "left") {
        const next = Math.max(270, Math.min(maxWidth, dragStartWidthRef.current + dx));
        setLeftPanelWidth(next);
      } else {
        const next = Math.max(285, Math.min(maxWidth, dragStartWidthRef.current - dx));
        setRightPanelWidth(next);
      }
    };
    const onMouseUp = () => {
      if (!dragPanelRef.current) return;
      const which = dragPanelRef.current;
      dragPanelRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      try {
        if (which === "left") {
          localStorage.setItem(LEFT_WIDTH_KEY, String(leftPanelWidth));
        } else {
          localStorage.setItem(RIGHT_WIDTH_KEY, String(rightPanelWidth));
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [leftPanelWidth, rightPanelWidth]);

  const startPanelResize = (side: "left" | "right", ev: React.MouseEvent) => {
    ev.preventDefault();
    dragPanelRef.current = side;
    dragStartXRef.current = ev.clientX;
    dragStartWidthRef.current = side === "left" ? leftPanelWidth : rightPanelWidth;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  const ensureAuthenticated = (): boolean => {
    const key = getStoredPersonalApiKey();
    const model = getStoredActiveModel();
    if (!isValidApiKeyFormat(key) || !model) {
      setErrorMessage(
        "Thầy/Cô cần kết nối Gemini API Key cá nhân trước khi chạy AI Agents."
      );
      setIsApiKeyModalOpen(true);
      return false;
    }
    return true;
  };

  const handleAiError = (err: unknown) => {
    if (isAiOperationCancelledError(err)) {
      return;
    }
    if (err instanceof MissingPersonalApiKeyError) {
      setIsApiKeyModalOpen(true);
      return;
    }
    setErrorMessage(err instanceof Error ? err.message : String(err));
  };

  const startActivityTracking = useCallback(
    (initialLabel: string, resetLogs = false) => {
      resetAiCancellation();
      const now = Date.now();
      pipelineStartedAtRef.current = now;
      setPipelineStartedAt(now);
      setPipelineFinishedDurationSec(null);
      setActiveActivityLabel(initialLabel);
      if (resetLogs) {
        setPipelineLogs([]);
        setSessionApiCalls(0);
      }
    },
    []
  );

  const appendPipelineLog = useCallback(
    (
      stepTag: string,
      message: string,
      status: PipelineLogStatus = "info",
      apiCallsDelta = 0
    ) => {
      if (status === "error" && message.includes("Đã dừng tác vụ AI theo yêu cầu")) {
        return;
      }
      const apiTag =
        apiCallsDelta > 0
          ? `+${apiCallsDelta} API`
          : apiCallsDelta === 0 && (stepTag.includes("0 API") || stepTag.includes("Cổng 3"))
            ? "0 API"
            : undefined;
      const entry: PipelineLogEntry = {
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        stepTag: stepTag.replace(/\s*·\s*0 API$/i, ""),
        message,
        status,
        apiTag,
      };
      setPipelineLogs((prev) => [...prev.slice(-39), entry]);
      if (status === "running") {
        setActiveActivityLabel(`${entry.stepTag}: ${message}`);
      }
      if (apiCallsDelta > 0) {
        setSessionApiCalls((prev) => prev + apiCallsDelta);
      }
    },
    []
  );

  const finishActivityTracking = useCallback(() => {
    if (pipelineStartedAtRef.current) {
      const sec = Math.max(
        1,
        Math.round((Date.now() - pipelineStartedAtRef.current) / 1000)
      );
      setPipelineFinishedDurationSec(sec);
    }
    pipelineStartedAtRef.current = null;
    setPipelineStartedAt(null);
    setActiveActivityLabel(null);
  }, []);

  const clearPipelineLogs = useCallback(() => {
    setPipelineLogs([]);
    setPipelineFinishedDurationSec(null);
    setSessionApiCalls(0);
  }, []);

  const handleStopActiveTask = useCallback(() => {
    cancelActiveAiOperations();
    setAgentSteps((prev) =>
      prev.map((s) => (s.status === "running" ? { ...s, status: "idle" } : s))
    );
    appendPipelineLog(
      "Đã dừng",
      "Đã hủy tác vụ AI đang chạy theo yêu cầu của Giảng viên.",
      "warning"
    );
    finishActivityTracking();
    pushToast(
      "warning",
      "Đã dừng tác vụ AI đang chạy. Thầy/Cô có thể chỉnh thông tin hoặc chạy lại bất cứ lúc nào.",
      "Đã dừng tiến trình"
    );
  }, [appendPipelineLog, finishActivityTracking, pushToast]);

  const updateStepStatus = (
    key: AgentStepKey,
    status: AgentStepStatus,
    summary?: string
  ) => {
    setAgentSteps((prev) =>
      prev.map((step) =>
        step.key === key
          ? { ...step, status, summary: summary ?? step.summary }
          : step
      )
    );
  };

  const handleToggleOutputFormat = (key: OutputFormatKey) => {
    setSelectedOutputs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.docx && !next.pptx && !next.pdf && !next.mp3 && !next.mp4) {
        next.docx = true;
      }
      setPendingGate((g) => (g ? { ...g, selectedOutputs: next } : null));
      return next;
    });
  };

  const buildMaterialOutputs = async (
    baseMaterial: DigitalMaterial,
    outputs: SelectedOutputsConfig
  ): Promise<DigitalMaterial> => {
    let mat: DigitalMaterial = { ...baseMaterial };
    const formats: OutputFormatKey[] = [];
    if (outputs.docx) formats.push("docx");

    if (outputs.pptx) {
      try {
        const slides = await generateSlidesWithAI(mat);
        mat = { ...mat, slides: slides.length > 0 ? slides : buildInstantSlideDeckNoApi(mat) };
      } catch {
        // Nếu Gemini Free Key chạm quota ở bước Slide -> tự dựng ngay bộ Slide đồ họa 0 API để không hỏng cả bài giảng
        mat = { ...mat, slides: buildInstantSlideDeckNoApi(mat) };
      }
      formats.push("pptx");
    }

    if (outputs.pdf) {
      const pdfJpgPages = renderMaterialToJpgPages(mat);
      mat = { ...mat, pdfJpgPages };
      formats.push("pdf");
    }

    if (outputs.mp3) {
      const audio = await synthesizeLessonAudio(mat, getStoredPersonalApiKey());
      mat = {
        ...mat,
        audioScript: audio.audioScript,
        audioDataUrl: audio.audioDataUrl,
        audioMimeType: audio.audioMimeType,
      };
      formats.push("mp3");
    }

    if (outputs.mp4) {
      const videoScenes =
        mat.videoScenes && mat.videoScenes.length > 0
          ? mat.videoScenes
          : await generateVideoScenesWithAI(mat);
      mat = { ...mat, videoScenes };
      const rendered = await renderLessonVideo(mat);
      mat = {
        ...mat,
        videoDataUrl: rendered.videoDataUrl,
        videoMimeType: rendered.videoMimeType,
      };
      formats.push("mp4");
    }

    return {
      ...mat,
      generatedFormats: formats.length > 0 ? formats : ["docx"],
    };
  };

  const handleSavePlo = async (
    rawText: string,
    fileName?: string,
    options?: { label?: string; saveAsNew?: boolean }
  ) => {
    if (!ensureAuthenticated()) return;
    setErrorMessage(null);
    setIsSavingPlo(true);
    startActivityTracking("Tầng 1 · Đang dùng AI trích xuất Chuẩn đầu ra PLO...", false);
    appendPipelineLog(
      "Tầng 1 · PLO",
      `Đang trích xuất danh mục Chuẩn đầu ra PLO${fileName ? ` từ "${fileName}"` : ""}...`,
      "running"
    );
    try {
      const ploItems = await parsePloItemsWithAI(rawText);
      const now = Date.now();
      setWorkspace((prev) => {
        const existingSets = prev.ploSets || (prev.ploData ? [prev.ploData] : []);
        const updateCurrent =
          !options?.saveAsNew && Boolean(prev.ploData?.id) && existingSets.length > 0;
        const targetId = updateCurrent ? prev.ploData!.id! : buildPloSetId(now);
        const nextItem = {
          id: targetId,
          label:
            options?.label?.trim() ||
            fileName?.trim() ||
            (updateCurrent && prev.ploData ? getPloSetDisplayName(prev.ploData) : "") ||
            `Bộ PLO (${ploItems.length} chuẩn)`,
          rawText,
          ploItems,
          fileName,
          savedAt: now,
        };
        const nextSets = updateCurrent
          ? existingSets.map((item) => (item.id === targetId ? nextItem : item))
          : [nextItem, ...existingSets];
        return normalizeWorkspaceData({
          ...prev,
          ploData: nextItem,
          ploSets: nextSets,
          activePloSetId: targetId,
        });
      });
      appendPipelineLog(
        "Tầng 1 · PLO",
        `Đã trích xuất và lưu ${ploItems.length} chuẩn đầu ra PLO vào Thư viện & CSDL.`,
        "done",
        1
      );
      pushToast(
        "success",
        `Đã trích xuất và lưu ${ploItems.length} chuẩn đầu ra PLO vào Thư viện.`,
        "Lưu Tầng 1 thành công"
      );
    } catch (err) {
      appendPipelineLog("Lỗi PLO", err instanceof Error ? err.message : String(err), "error");
      handleAiError(err);
    } finally {
      setIsSavingPlo(false);
      finishActivityTracking();
    }
  };

  const handleSelectPloSet = (ploSetId: string) => {
    setWorkspace((prev) => {
      const target = (prev.ploSets || []).find((p) => p.id === ploSetId);
      if (!target) return prev;
      return normalizeWorkspaceData({
        ...prev,
        ploData: target,
        activePloSetId: target.id || ploSetId,
      });
    });
    if (pendingGate) {
      invalidatePipelineOnResourceChange(
        "Đã chuyển bộ Chuẩn đầu ra PLO — cần chạy lại 6 AI Agents để ánh xạ mới."
      );
    }
  };

  const handleDeletePloSet = (ploSetId: string) => {
    setWorkspace((prev) => {
      const remaining = (prev.ploSets || []).filter((p) => p.id !== ploSetId);
      const nextActive = remaining[0] || null;
      return normalizeWorkspaceData({
        ...prev,
        ploSets: remaining,
        ploData: nextActive,
        activePloSetId: nextActive?.id || null,
      });
    });
    pushToast("info", "Đã xóa bộ chuẩn đầu ra PLO khỏi thư viện.");
  };

  const invalidatePipelineOnResourceChange = (
    reason: string,
    nextTemplateName?: string
  ) => {
    const resolvedName =
      nextTemplateName ?? getActiveTemplateDisplayName(workspace.templateData);
    setPendingGate(null);
    setAgentSteps(buildFreshAgentSteps(resolvedName || undefined));
    setLastSyncNotice(reason);
  };

  const handleUploadTemplate = (payload: {
    content: string;
    fileName?: string;
    originalDocxBase64?: string;
    detectedHeadings?: string[];
    detectedPlaceholders?: import("./types/vutech").TemplatePlaceholderSlot[];
  }) => {
    const prevName = getActiveTemplateDisplayName(workspace.templateData);
    const cleanContent = stripTechnicalTemplateMarkersOnly(payload.content);
    const cleanHeadings = (
      payload.detectedHeadings || extractTemplateHeadings(cleanContent)
    ).filter((h) => !isInternalTemplateMarker(h));
    const detectedPlaceholders =
      payload.detectedPlaceholders && payload.detectedPlaceholders.length > 0
        ? payload.detectedPlaceholders
        : extractTemplatePlaceholderSlots(cleanContent);
    const newId = buildTemplateId("upload");
    const newName = (payload.fileName || "").trim() || "Mẫu bài giảng VUTECH hiện hành";
    const newTemplate = {
      templateId: newId,
      label: newName,
      content: cleanContent,
      source: "upload" as const,
      fileName: payload.fileName,
      originalDocxBase64: payload.originalDocxBase64,
      detectedHeadings: cleanHeadings,
      detectedPlaceholders:
        detectedPlaceholders.length > 0 ? detectedPlaceholders : undefined,
      updatedAt: Date.now(),
    };
    setWorkspace((prev) => {
      const existingLib = prev.templateLibrary || (prev.templateData ? [prev.templateData] : []);
      return normalizeWorkspaceData({
        ...prev,
        templateData: newTemplate,
        templateLibrary: [newTemplate, ...existingLib],
        activeTemplateId: newId,
      });
    });
    const slotSuffix =
      detectedPlaceholders.length > 0
        ? ` · ${detectedPlaceholders.length} gợi ý [...] sẽ được AI chắt lọc điền`
        : "";
    invalidatePipelineOnResourceChange(
      prevName && prevName !== newName
        ? `Đã thêm vào Thư viện mẫu & kích hoạt "${newName}" (${cleanHeadings.length} mục${slotSuffix}).`
        : `Đã lưu & đồng bộ mẫu mới (${cleanHeadings.length} đề mục${slotSuffix}).`,
      newName
    );
    pushToast(
      "success",
      `Đã lưu "${newName}" (${cleanHeadings.length} đề mục${slotSuffix}) vào Thư viện mẫu — mẫu cũ vẫn được giữ lại.`,
      "Tải mẫu bài giảng thành công"
    );
  };

  const handleSelectTemplate = (templateId: string) => {
    const target = (workspace.templateLibrary || []).find(
      (t) => t.templateId === templateId
    );
    if (!target) return;
    const nextName = getActiveTemplateDisplayName(target);
    setWorkspace((prev) =>
      normalizeWorkspaceData({
        ...prev,
        templateData: target,
        activeTemplateId: target.templateId || templateId,
      })
    );
    invalidatePipelineOnResourceChange(
      `Đã chuyển sang mẫu "${nextName}" từ Thư viện mẫu đã lưu.`,
      nextName
    );
  };

  const handleDesignTemplateWithAI = async () => {
    if (!ensureAuthenticated()) return;
    setErrorMessage(null);
    setIsDesigningTemplate(true);
    startActivityTracking("Tầng 1 · AI đang thiết kế Mẫu bài giảng chuẩn VUTECH...", false);
    appendPipelineLog(
      "Tầng 1 · Mẫu AI",
      "Đang thiết kế cấu trúc Mẫu bài giảng chuẩn VUTECH bằng AI...",
      "running"
    );
    try {
      const prevName = getActiveTemplateDisplayName(workspace.templateData);
      const content = await designVutechTemplateWithAI();
      const headings = extractTemplateHeadings(content);
      const newId = buildTemplateId("ai");
      const newName = "Mẫu thiết kế AI VUTECH";
      const newTemplate = {
        templateId: newId,
        label: newName,
        content,
        source: "ai" as const,
        fileName: newName,
        detectedHeadings: headings,
        updatedAt: Date.now(),
      };
      setWorkspace((prev) => {
        const existingLib = prev.templateLibrary || (prev.templateData ? [prev.templateData] : []);
        return normalizeWorkspaceData({
          ...prev,
          templateData: newTemplate,
          templateLibrary: [newTemplate, ...existingLib],
          activeTemplateId: newId,
        });
      });
      invalidatePipelineOnResourceChange(
        prevName
          ? `Đã thêm ${newName} vào Thư viện mẫu & áp dụng (${headings.length} mục).`
          : `Đã đồng bộ ${newName} (${headings.length} đề mục).`,
        newName
      );
      appendPipelineLog(
        "Tầng 1 · Mẫu AI",
        `Đã thiết kế xong "${newName}" (${headings.length} đề mục) & lưu Thư viện mẫu.`,
        "done",
        1
      );
    } catch (err) {
      appendPipelineLog("Lỗi Mẫu AI", err instanceof Error ? err.message : String(err), "error");
      handleAiError(err);
    } finally {
      setIsDesigningTemplate(false);
      finishActivityTracking();
    }
  };

  const handleUpdateTemplateText = (content: string) => {
    const cleanContent = stripTechnicalTemplateMarkersOnly(content);
    const headings = extractTemplateHeadings(cleanContent);
    const detectedPlaceholders = extractTemplatePlaceholderSlots(cleanContent);
    const updatedName = getActiveTemplateDisplayName(workspace.templateData);
    setWorkspace((prev) => {
      const current = prev.templateData;
      const targetId = current?.templateId || buildTemplateId("upload");
      const updatedTpl = current
        ? {
            ...current,
            templateId: targetId,
            content: cleanContent,
            detectedHeadings: headings,
            detectedPlaceholders:
              detectedPlaceholders.length > 0 ? detectedPlaceholders : undefined,
            updatedAt: Date.now(),
          }
        : {
            templateId: targetId,
            label: "Mẫu bài giảng VUTECH",
            content: cleanContent,
            source: "upload" as const,
            detectedHeadings: headings,
            detectedPlaceholders:
              detectedPlaceholders.length > 0 ? detectedPlaceholders : undefined,
            updatedAt: Date.now(),
          };
      const existingLib = prev.templateLibrary || [];
      const nextLib = existingLib.some((t) => t.templateId === targetId)
        ? existingLib.map((t) => (t.templateId === targetId ? updatedTpl : t))
        : [updatedTpl, ...existingLib];
      return normalizeWorkspaceData({
        ...prev,
        templateData: updatedTpl,
        templateLibrary: nextLib,
        activeTemplateId: targetId,
      });
    });
    invalidatePipelineOnResourceChange(
      `Đã cập nhật & khóa lại cấu trúc mẫu (${headings.length} đề mục).`,
      updatedName
    );
  };

  const handleDeleteTemplate = () => {
    const removedId = workspace.templateData?.templateId;
    const removedName = getActiveTemplateDisplayName(workspace.templateData);
    setWorkspace((prev) => {
      const remaining = (prev.templateLibrary || []).filter(
        (t) => t.templateId !== removedId
      );
      const nextActive = remaining[0] || null;
      return normalizeWorkspaceData({
        ...prev,
        templateLibrary: remaining,
        templateData: nextActive,
        activeTemplateId: nextActive?.templateId || null,
      });
    });
    setPendingGate(null);
    setAgentSteps(buildFreshAgentSteps());
    setLastSyncNotice(
      removedName
        ? `Đã xóa mẫu "${removedName}" khỏi Thư viện mẫu.`
        : "Đã xóa file mẫu và dọn sạch cache/schema cũ."
    );
  };

  const handleAddCourse = async (payload: {
    name: string;
    code: string;
    credits: number;
    faculty: string;
    syllabusText: string;
    syllabusFileName?: string;
  }) => {
    if (!ensureAuthenticated()) {
      throw new Error("Cần kết nối Gemini API Key cá nhân trước.");
    }
    setErrorMessage(null);
    setIsAddingCourse(true);
    startActivityTracking(
      `Tầng 2 · AI đang trích xuất CLO & chương từ đề cương ${payload.code}...`,
      false
    );
    appendPipelineLog(
      "Tầng 2 · Học phần",
      `Đang phân tích đề cương "${payload.code} — ${payload.name}" để trích xuất CLO & danh mục bài học...`,
      "running"
    );
    try {
      const extracted = await extractCourseSyllabusWithAI({
        courseName: payload.name,
        courseCode: payload.code,
        syllabusText: payload.syllabusText,
      });

      const newCourse: CourseItem = {
        id: `course_${Date.now()}`,
        name: payload.name,
        code: payload.code,
        credits: payload.credits,
        faculty: payload.faculty,
        syllabusText: payload.syllabusText,
        syllabusFileName: payload.syllabusFileName,
        clos: extracted.clos,
        chapters: extracted.chapters,
        syllabusLessons: extracted.syllabusLessons,
        mainTextbookText: draftMainText.trim() || undefined,
        mainTextbookFileName: draftMainFileName,
        mainTextbookSavedAt: draftMainText.trim() ? Date.now() : undefined,
        createdAt: Date.now(),
      };

      setWorkspace((prev) => ({
        ...prev,
        courses: [newCourse, ...prev.courses],
      }));
      setSelectedCourseId(newCourse.id);
      appendPipelineLog(
        "Tầng 2 · Học phần",
        `Đã lưu ${newCourse.code} — ${newCourse.name} (${extracted.clos.length} CLO · ${extracted.chapters.length} chương/bài).`,
        "done",
        1
      );
      pushToast(
        "success",
        `Đã thêm học phần ${newCourse.code} — ${newCourse.name} (${extracted.clos.length} CLO, ${extracted.chapters.length} chương/bài).`,
        "Thêm học phần thành công"
      );
    } catch (err) {
      appendPipelineLog("Lỗi Học phần", err instanceof Error ? err.message : String(err), "error");
      handleAiError(err);
      throw err;
    } finally {
      setIsAddingCourse(false);
      finishActivityTracking();
    }
  };

  const handleDeleteCourse = (courseId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== courseId),
    }));
    if (selectedCourseId === courseId) {
      setSelectedCourseId("");
    }
  };

  const activeCourse =
    workspace.courses.find((c) => c.id === selectedCourseId) || null;
  const activeMainTextbookText =
    activeCourse?.mainTextbookText ?? draftMainText;
  const activeMainTextbookFileName =
    activeCourse?.mainTextbookText !== undefined
      ? activeCourse.mainTextbookFileName
      : draftMainFileName;

  const handleSaveMainTextbook = (text: string, fileName?: string) => {
    if (selectedCourseId) {
      setWorkspace((prev) => ({
        ...prev,
        courses: prev.courses.map((c) =>
          c.id === selectedCourseId
            ? {
                ...c,
                mainTextbookText: text,
                mainTextbookFileName: fileName,
                mainTextbookSavedAt: Date.now(),
              }
            : c
        ),
      }));
    } else {
      setDraftMainText(text);
      setDraftMainFileName(fileName);
    }
    if (pendingGate) {
      invalidatePipelineOnResourceChange(
        `Đã thay đổi giáo trình chính (${fileName || "nội dung mới"}) — cần chạy lại 6 AI Agents để đồng bộ.`
      );
    }
  };

  const handleLaunchAgents = async () => {
    if (isPipelineRunning) return;
    if (!ensureAuthenticated()) return;
    setErrorMessage(null);

    if (!workspace.ploData) {
      setErrorMessage(
        "Tầng 1 chưa có Chuẩn đầu ra PLO. Thầy/Cô vui lòng nạp Danh mục PLO trước khi chạy AI Agents."
      );
      return;
    }
    if (!workspace.templateData) {
      setErrorMessage(
        "Tầng 1 chưa có Mẫu bài giảng chuẩn VUTECH. Thầy/Cô vui lòng tải mẫu hoặc bấm 'AI tự thiết kế mẫu chuẩn VUTECH'."
      );
      return;
    }
    const course = workspace.courses.find((c) => c.id === selectedCourseId);
    if (!course) {
      setErrorMessage(
        "Tầng 2 chưa chọn Học phần giảng dạy. Thầy/Cô vui lòng chọn hoặc thêm môn học mới."
      );
      return;
    }
    const mainText = (course.mainTextbookText ?? draftMainText).trim();
    const mainFileName =
      course.mainTextbookText !== undefined
        ? course.mainTextbookFileName
        : draftMainFileName;
    const ideasText = lecturerIdeas.trim();

    const hasAnySource = Boolean(
      mainText || supplementaryDocs.length > 0 || ideasText
    );
    if (!lessonTitle.trim()) {
      setErrorMessage(
        "Tầng 3 (Bước 3): Thầy/Cô vui lòng chọn bài giảng từ Lịch trình hoặc nhập Tên bài/chương cần soạn."
      );
      return;
    }
    if (!hasAnySource && !allowStandardKnowledgeFallback) {
      setErrorMessage(
        "Tầng 3: Cả 3 nguồn (Tài liệu chính, Tài liệu tham khảo, Ý tưởng GV) đang trống. Vui lòng cung cấp ít nhất 01 nguồn hoặc tick xác nhận cho phép sinh theo kiến thức chuẩn & đề cương Tầng 2."
      );
      return;
    }

    const activeRow =
      course.schedule?.rows.find(
        (r) => !r.isSectionHeader && r.sessionNumber === selectedScheduleSessionNumber
      ) ||
      course.schedule?.rows.find(
        (r) => !r.isSectionHeader && r.lessonContent.trim() === lessonTitle.trim()
      ) ||
      null;

    const scheduleMeta = activeRow
      ? {
          sessionNumber: activeRow.sessionNumber,
          date: activeRow.date,
          dayLabel: activeRow.dayLabel,
          periods: activeRow.periods,
          periodCount: activeRow.periodCount,
          expectedDurationMinutes:
            activeRow.durationMinutes ??
            (course.schedule?.scheduleType === "practice"
              ? 240
              : activeRow.periodCount * 50),
          room: activeRow.room,
          lecturer: activeRow.lecturer,
        }
      : undefined;

    const primaryDocNames = mainText
      ? [mainFileName || "Giáo trình chính học phần"]
      : [];
    const referenceDocNames = supplementaryDocs.map((d) => d.fileName);

    const sourceParts: string[] = [];
    if (ideasText) {
      sourceParts.push(
        `=== [ƯU TIÊN 1 - KỊCH BẢN & Ý TƯỞNG GIẢNG VIÊN (lecturer_prompt)] ===\n${ideasText}`
      );
    }
    if (mainText) {
      sourceParts.push(
        `=== [ƯU TIÊN 2 - TÀI LIỆU CHÍNH (primary_docs): ${mainFileName || "Giáo trình học phần"}] ===\n${mainText}`
      );
    }
    if (supplementaryDocs.length > 0) {
      sourceParts.push(
        `=== [ƯU TIÊN 3 - TÀI LIỆU THAM KHẢO (reference_docs): ${supplementaryDocs.length} tài liệu] ===\n${supplementaryDocs
          .map((d, idx) => `--- Tài liệu tham khảo ${idx + 1}: ${d.fileName} ---\n${d.text}`)
          .join("\n\n")}`
      );
    }
    if (!hasAnySource && allowStandardKnowledgeFallback) {
      sourceParts.push(
        `=== [ĐỀ CƯƠNG TẦNG 2 & KIẾN THỨC CHUẨN ĐẠI HỌC] ===\nHọc phần: ${course.code} - ${course.name}\nĐề cương:\n${course.syllabusText.slice(0, 8000)}`
      );
    }
    const combinedSourceText = sourceParts.join("\n\n");
    persistCurrentLessonInput({
      supplementaryDocs,
      lecturerIdeas: ideasText,
      allowStandardKnowledgeFallback,
      selectedScheduleSessionNumber,
    });
    const combinedSourceLabel = [
      mainText ? `Chính: ${mainFileName || "Giáo trình"}` : null,
      supplementaryDocs.length > 0 ? `+${supplementaryDocs.length} tham khảo` : null,
      ideasText ? "Kèm kịch bản GV" : null,
      !hasAnySource && allowStandardKnowledgeFallback ? "Đề cương Tầng 2 + Kiến thức chuẩn" : null,
    ]
      .filter(Boolean)
      .join(" · ");

    // Pre-flight Validation: cross-check latest template, course & lesson before Agent 1 starts
    const latestTemplate = workspace.templateData;
    const activeTemplateName = getActiveTemplateDisplayName(latestTemplate);
    const activeTemplateSnapshot = {
      templateId: latestTemplate.templateId || buildTemplateId(latestTemplate.source),
      fileName: activeTemplateName,
      source: latestTemplate.source,
      updatedAt: latestTemplate.updatedAt,
      detectedHeadings: latestTemplate.detectedHeadings || [],
    };
    const hadStaleGate =
      Boolean(pendingGate) &&
      (pendingGate!.templateSnapshot?.templateId !== activeTemplateSnapshot.templateId ||
        pendingGate!.templateSnapshot?.fileName !== activeTemplateSnapshot.fileName ||
        pendingGate!.templateSnapshot?.updatedAt !== activeTemplateSnapshot.updatedAt ||
        pendingGate!.course.id !== course.id ||
        pendingGate!.lessonTitle !== lessonTitle.trim());

    setAgentSteps(buildFreshAgentSteps(activeTemplateName));
    setPendingGate(null);
    setLastSyncNotice(
      hadStaleGate
        ? `Pre-flight Check: Đã tự đồng bộ lại ${activeTemplateName}, ${course.code} & "${lessonTitle.trim()}".`
        : `Pre-flight Check đạt: ${activeTemplateName} · ${course.code} · "${lessonTitle.trim()}".`
    );
    setIsPipelineRunning(true);
    startActivityTracking(
      `Agent 1 (Sync & Parser): Đang xác thực nguồn & khóa ${activeTemplateName}...`,
      true
    );
    setMobilePanelTab("workbench");
    setTimeout(() => {
      centerWorkbenchRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 60);

    try {
      updateStepStatus(
        "orchestrator",
        "running",
        `Đang đồng bộ & khóa ${activeTemplateName}...`
      );
      appendPipelineLog(
        "Agent 1 · 0 API",
        `Đang xác thực PLO, đề cương ${course.code} và khóa cấu trúc mẫu "${activeTemplateName}"...`,
        "running"
      );
      const orchestratorSummary = await runAgent1Orchestrator({
        ploData: workspace.ploData,
        templateData: latestTemplate,
        course,
        lessonTitle: lessonTitle.trim(),
        sourceText: combinedSourceText,
        supplementaryCount: supplementaryDocs.length,
        hasLecturerIdeas: Boolean(ideasText),
      });
      updateStepStatus(
        "orchestrator",
        "done",
        `Đã khóa ${activeTemplateName}`
      );
      appendPipelineLog(
        "Agent 1 · 0 API",
        `Đã đồng bộ & khóa mẫu "${activeTemplateName}" (${latestTemplate.detectedHeadings?.length || 0} đề mục).`,
        "done"
      );

      updateStepStatus("obe_mapper", "running", "Đang ánh xạ PLO–CLO...");
      appendPipelineLog(
        "Agent 2",
        `Đang ánh xạ chuẩn đầu ra PLO–CLO–Bloom & chia nhịp giảng cho bài "${lessonTitle.trim()}"...`,
        "running"
      );
      const obeResult = await runAgent2ObeMapper({
        ploData: workspace.ploData,
        course,
        lessonTitle: lessonTitle.trim(),
        sourceText: combinedSourceText,
        scheduleMeta,
      });
      updateStepStatus(
        "obe_mapper",
        "waiting_approval",
        `${obeResult.mappings.length} CLO · ${obeResult.pacing.length} nhịp`
      );
      appendPipelineLog(
        "Agent 2",
        `Hoàn tất ánh xạ ${obeResult.mappings.length} CLO và lập ${obeResult.pacing.length} phân đoạn thời lượng.`,
        "done",
        1
      );

      updateStepStatus("knowledge_grounder", "running", "Đang phân tích rào cản & trích xuất KB...");
      appendPipelineLog(
        "Agent 3",
        "Đang phân tích chân dung người học, rào cản nhận thức và trích xuất khối tri thức nguyên tử KB...",
        "running"
      );
      const grounding = await runAgent3KnowledgeGrounder({
        lessonTitle: lessonTitle.trim(),
        sourceText: combinedSourceText,
        courseName: course.name,
        faculty: course.faculty,
      });
      updateStepStatus(
        "knowledge_grounder",
        "waiting_approval",
        `${grounding.knowledgeBlocks?.length || grounding.keyConcepts.length} KB · ${grounding.cognitiveBarriers?.length || 0} rào cản`
      );
      appendPipelineLog(
        "Agent 3",
        `Trích xuất được ${grounding.knowledgeBlocks?.length || grounding.keyConcepts.length} khối tri thức KB và ${grounding.cognitiveBarriers?.length || 0} rào cản SV.`,
        "done",
        1
      );
      appendPipelineLog(
        "Cổng 1",
        "Sẵn sàng khung ánh xạ — Đang chờ Thầy/Cô rà soát và bấm 'Duyệt khung & Xuất học liệu'.",
        "warning"
      );

      setPendingGate({
        course,
        lessonTitle: lessonTitle.trim(),
        sourceFileName: combinedSourceLabel || undefined,
        sourceText: combinedSourceText,
        lecturerIdeas: ideasText || undefined,
        supplementaryCount: supplementaryDocs.length,
        primaryDocNames,
        referenceDocNames,
        allowStandardKnowledgeFallback: !hasAnySource && allowStandardKnowledgeFallback,
        scheduleMeta,
        orchestratorSummary,
        mappings: obeResult.mappings,
        pacing: obeResult.pacing,
        grounding,
        selectedOutputs,
        templateSnapshot: activeTemplateSnapshot,
      });
      setTimeout(() => {
        centerWorkbenchRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 80);
    } catch (err) {
      if (!isAiOperationCancelledError(err)) {
        appendPipelineLog(
          "Lỗi tiến trình",
          err instanceof Error ? err.message : String(err),
          "error"
        );
        handleAiError(err);
        setAgentSteps((prev) =>
          prev.map((s) => (s.status === "running" ? { ...s, status: "error" } : s))
        );
      }
    } finally {
      setIsPipelineRunning(false);
      finishActivityTracking();
    }
  };

  const handleApproveGate = async () => {
    if (!pendingGate || !workspace.templateData || isPipelineRunning) return;
    if (!ensureAuthenticated()) return;

    setErrorMessage(null);
    setIsPipelineRunning(true);
    updateStepStatus("obe_mapper", "done");
    updateStepStatus("knowledge_grounder", "done");

    const latestTemplate = workspace.templateData;
    const latestTemplateName = getActiveTemplateDisplayName(latestTemplate);
    startActivityTracking(
      `Agent 4 (Content 3C Builder): Đang soạn toàn văn theo ${latestTemplateName}...`,
      false
    );
    appendPipelineLog(
      "Cổng 1",
      `Giảng viên đã duyệt khung — Bắt đầu giai đoạn soạn toàn văn & kiểm định chất lượng.`,
      "done"
    );
    if (
      pendingGate.templateSnapshot &&
      (pendingGate.templateSnapshot.templateId !== latestTemplate.templateId ||
        pendingGate.templateSnapshot.fileName !== latestTemplateName ||
        pendingGate.templateSnapshot.updatedAt !== latestTemplate.updatedAt)
    ) {
      setLastSyncNotice(
        `Đã tự nạp lại file mẫu mới nhất (${latestTemplateName}) trước khi xuất.`
      );
    }

    try {
      updateStepStatus(
        "content_builder",
        "running",
        `Đang soạn toàn văn 3C theo ${latestTemplateName}...`
      );
      appendPipelineLog(
        "Agent 4",
        `Đang soạn bài giảng chi tiết 3C (Context–Content–Call to Action) khóa 100% mẫu "${latestTemplateName}"...`,
        "running"
      );
      let currentContent = await runAgent4ContentBuilder({
        templateData: latestTemplate,
        gateData: pendingGate,
      });
      updateStepStatus(
        "content_builder",
        "done",
        `${currentContent.lessonSections.length} mục 3C`
      );
      appendPipelineLog(
        "Agent 4",
        `Đã soạn xong ${currentContent.lessonSections.length} mục 3C và ${currentContent.lessonObjectives.length} mục tiêu bài học.`,
        "done",
        1
      );

      updateStepStatus(
        "assessment_builder",
        "running",
        "Đang tạo Quiz Bloom & Flashcards..."
      );
      appendPipelineLog(
        "Agent 5",
        "Đang biên soạn câu hỏi trắc nghiệm Bloom kèm phản hồi từng đáp án, tự luận & Flashcards...",
        "running"
      );
      let currentAssessments = await runAgent5AssessmentBuilder({
        gateData: pendingGate,
        lessonSections: currentContent.lessonSections,
      });
      updateStepStatus(
        "assessment_builder",
        "done",
        `${currentAssessments.mcqQuestions.length} TN · ${currentAssessments.flashcards?.length || 0} thẻ`
      );
      appendPipelineLog(
        "Agent 5",
        `Hoàn tất ${currentAssessments.mcqQuestions.length} câu trắc nghiệm, ${currentAssessments.essayQuestions.length} tự luận và ${currentAssessments.flashcards?.length || 0} Flashcards.`,
        "done",
        1
      );

      const lockBlocksIfUploaded = (
        blocks: DigitalMaterial["templateAlignedBlocks"],
        sections: DigitalMaterial["lessonSections"]
      ) => {
        if (
          latestTemplate.source === "upload" &&
          latestTemplate.detectedHeadings &&
          latestTemplate.detectedHeadings.length > 0
        ) {
          const check = verifyTemplateStructureFidelity(
            blocks,
            latestTemplate.detectedHeadings
          );
          if (!check.passed) {
            return enforceTemplateLockOnBlocks(
              blocks,
              latestTemplate.detectedHeadings,
              sections
            );
          }
        }
        return blocks || [];
      };

      currentContent = {
        ...currentContent,
        templateAlignedBlocks: lockBlocksIfUploaded(
          currentContent.templateAlignedBlocks,
          currentContent.lessonSections
        ),
      };

      const patchAndEvaluateGate3 = (
        contentArg: typeof currentContent,
        assessArg: typeof currentAssessments
      ) => {
        const patched = autoPatchLessonDeterministic({
          lessonObjectives: contentArg.lessonObjectives,
          lessonSections: contentArg.lessonSections,
          templateAlignedBlocks: contentArg.templateAlignedBlocks,
          references: contentArg.references,
          assessments: assessArg,
          mappings: pendingGate.mappings,
          usedUploadedTemplate: latestTemplate.source === "upload",
          expectedTemplateHeadings: latestTemplate.detectedHeadings,
        });
        const nextContent: typeof currentContent = {
          lessonObjectives: patched.lessonObjectives,
          lessonSections: patched.lessonSections,
          templateAlignedBlocks: lockBlocksIfUploaded(
            patched.templateAlignedBlocks,
            patched.lessonSections
          ),
          templatePlaceholderFills: contentArg.templatePlaceholderFills,
          references: patched.references,
        };
        const nextAssessments = patched.assessments;
        const gate3 = evaluateGate3Rules(
          {
            lessonTitle: pendingGate.lessonTitle,
            mappings: pendingGate.mappings,
            pacing: pendingGate.pacing,
            grounding: pendingGate.grounding,
            lessonObjectives: nextContent.lessonObjectives,
            lessonSections: nextContent.lessonSections,
            templateAlignedBlocks: nextContent.templateAlignedBlocks,
            usedUploadedTemplate: latestTemplate.source === "upload",
            references: nextContent.references,
            assessments: nextAssessments,
            expectedDurationMinutes: pendingGate.scheduleMeta?.expectedDurationMinutes,
          },
          latestTemplate.detectedHeadings
        );
        return { content: nextContent, assessments: nextAssessments, gate3 };
      };

      const targetRubricScore = qualityLoopConfig.targetRubricScore;
      const maxAutoLoops = qualityLoopConfig.maxAutoLoops;
      const auditRuns: QualityLoopRunLog[] = [];

      // Bước 1 (0 lượt AI): Tự vá lỗi hình thức + Chạy Cổng 3 (12 luật bằng code) TRƯỚC khi gọi Agent 6 AI
      updateStepStatus(
        "quality_gate",
        "running",
        "Đang kiểm định cứng 12 luật Cổng 3 (0 API)..."
      );
      appendPipelineLog(
        "Cổng 3 · 0 API",
        "Đang tự vá lỗi hình thức và kiểm định cứng 12 quy tắc Cổng 3 (không tốn lượt API)...",
        "running"
      );
      const initialEval = patchAndEvaluateGate3(currentContent, currentAssessments);
      let bestContent = initialEval.content;
      let bestAssessments = initialEval.assessments;
      let bestGate3 = initialEval.gate3;
      appendPipelineLog(
        "Cổng 3 · 0 API",
        bestGate3.blockingFailCount === 0
          ? `Đạt ${bestGate3.passedCount}/${bestGate3.totalRules} luật cứng (0 lỗi chặn).`
          : `Phát hiện ${bestGate3.blockingFailCount} lỗi chặn (${bestGate3.passedCount}/${bestGate3.totalRules} luật) — ${maxAutoLoops > 0 ? "chuyển sang tự sửa trúng đích." : "ghi nhận vào báo cáo."}`,
        bestGate3.blockingFailCount === 0 ? "done" : "warning"
      );

      let remainingLoops = maxAutoLoops;
      let runCounter = 1;

      // Nếu Cổng 3 có lỗi chặn cứng -> Sửa trúng đích NGAY bằng Code Router (tiết kiệm 1–2 lượt gọi Agent 6!)
      while (bestGate3.blockingFailCount > 0 && remainingLoops > 0) {
        const failedBlocking = bestGate3.rules.filter(
          (r) => !r.passed && r.severity === "blocking"
        );
        const repairAgent4 = failedBlocking.some(
          (r) => r.ownerAgent === "agent4" || r.ownerAgent === "both"
        );
        const repairAgent5 = failedBlocking.some(
          (r) => r.ownerAgent === "agent5" || r.ownerAgent === "both"
        );
        const repairNotes = failedBlocking
          .map(
            (r) =>
              `- [Luật ${r.order}: ${r.title}] ${r.detail}${r.recommendation ? ` -> Khắc phục: ${r.recommendation}` : ""}`
          )
          .join("\n");

        auditRuns.push({
          runIndex: runCounter,
          gate3PassedCount: bestGate3.passedCount,
          gate3TotalRules: bestGate3.totalRules,
          rubricScore: 0,
          rubricMax: 28,
          minCriterionScore: 0,
          passed: false,
          repairedTargets: [],
          summary: `Cổng 3 sơ kiểm: ${bestGate3.passedCount}/12 luật — kích hoạt sửa trúng đích trước khi chấm Rubric (tiết kiệm quota API).`,
          createdAt: Date.now(),
        });

        const repairedTargets: Array<"agent4" | "agent5"> = [];
        let candidateContent = bestContent;
        let candidateAssessments = bestAssessments;
        runCounter++;
        remainingLoops--;

        if (repairAgent4) {
          repairedTargets.push("agent4");
          updateStepStatus(
            "content_builder",
            "running",
            `Tự sửa Vòng ${runCounter}: vá lỗi Cổng 3 phần nội dung...`
          );
          appendPipelineLog(
            "Tự sửa · Agent 4",
            `Vòng ${runCounter}: đang sửa trúng đích các mục nội dung chưa đạt Cổng 3...`,
            "running"
          );
          candidateContent = await runTargetedAgent4ContentRepair({
            templateData: latestTemplate,
            gateData: pendingGate,
            currentContent: bestContent,
            repairInstructions: repairNotes,
          });
          updateStepStatus(
            "content_builder",
            "done",
            `Đã sửa Vòng ${runCounter} (${candidateContent.lessonSections.length} mục)`
          );
          appendPipelineLog(
            "Tự sửa · Agent 4",
            `Đã hoàn tất bản sửa nội dung Vòng ${runCounter}.`,
            "done",
            1
          );
        }

        if (repairAgent5) {
          repairedTargets.push("agent5");
          updateStepStatus(
            "assessment_builder",
            "running",
            `Tự sửa Vòng ${runCounter}: vá lỗi Cổng 3 Quiz & Flashcards...`
          );
          appendPipelineLog(
            "Tự sửa · Agent 5",
            `Vòng ${runCounter}: đang nâng cấp bộ Quiz Bloom & Flashcards cho đạt Cổng 3...`,
            "running"
          );
          candidateAssessments = await runAgent5AssessmentBuilder({
            gateData: pendingGate,
            lessonSections: candidateContent.lessonSections,
            repairInstructions: repairNotes,
            existingAssessments: bestAssessments,
          });
          updateStepStatus(
            "assessment_builder",
            "done",
            `Đã sửa Vòng ${runCounter} (${candidateAssessments.mcqQuestions.length} TN · ${candidateAssessments.flashcards?.length || 0} thẻ)`
          );
          appendPipelineLog(
            "Tự sửa · Agent 5",
            `Đã hoàn tất bản sửa Quiz & Flashcards Vòng ${runCounter}.`,
            "done",
            1
          );
        }

        const nextEval = patchAndEvaluateGate3(candidateContent, candidateAssessments);
        const improvedGate3 =
          nextEval.gate3.blockingFailCount < bestGate3.blockingFailCount ||
          (nextEval.gate3.blockingFailCount === bestGate3.blockingFailCount &&
            nextEval.gate3.passedCount >= bestGate3.passedCount);

        if (improvedGate3) {
          bestContent = nextEval.content;
          bestAssessments = nextEval.assessments;
          bestGate3 = nextEval.gate3;
        }
        appendPipelineLog(
          "Cổng 3 · 0 API",
          improvedGate3
            ? `Sau Vòng ${runCounter}: Cổng 3 nâng lên ${nextEval.gate3.passedCount}/12 luật (${nextEval.gate3.blockingFailCount} lỗi chặn).`
            : `Vòng ${runCounter} không vượt trội — Monotonic Guard giữ nguyên bản tốt hơn (${bestGate3.passedCount}/12 luật).`,
          nextEval.gate3.blockingFailCount === 0 ? "done" : "warning"
        );

        auditRuns.push({
          runIndex: runCounter,
          gate3PassedCount: nextEval.gate3.passedCount,
          gate3TotalRules: nextEval.gate3.totalRules,
          rubricScore: 0,
          rubricMax: 28,
          minCriterionScore: 0,
          passed: nextEval.gate3.blockingFailCount === 0,
          repairedTargets,
          summary: improvedGate3
            ? `Sửa (${repairedTargets.join("+")}) nâng Cổng 3 lên ${nextEval.gate3.passedCount}/12 luật.`
            : `Vòng ${runCounter} không tăng thêm luật đạt — giữ bản tốt hơn (${bestGate3.passedCount}/12 luật).`,
          createdAt: Date.now(),
        });
      }

      // Bước 2: Gọi Agent 6 kiểm định Rubric chốt sau khi đã qua Cổng 3
      updateStepStatus(
        "quality_gate",
        "running",
        "Đang kiểm định đảm bảo Rubric cao..."
      );
      appendPipelineLog(
        "Agent 6 · AI Check",
        "Đang thẩm định chất lượng đảm bảo Rubric cao và lập Báo cáo Check...",
        "running"
      );
      let bestRubric = await runAgent6QualityGateReviewer({
        lessonTitle: pendingGate.lessonTitle,
        mappings: pendingGate.mappings,
        pacing: pendingGate.pacing,
        lessonObjectives: bestContent.lessonObjectives,
        lessonSections: bestContent.lessonSections,
        assessments: bestAssessments,
        gate3Report: bestGate3,
        targetScore: targetRubricScore,
      });
      appendPipelineLog(
        "Agent 6 · AI Check",
        `Kết quả AI Check: Rubric ${bestRubric.totalScore}/${bestRubric.maxScore}đ · Cổng 3 ${bestGate3.passedCount}/12 luật — ${bestRubric.passed && bestGate3.blockingFailCount === 0 ? "Đạt chuẩn xuất bản!" : "Cần rà soát theo đề xuất."}`,
        bestRubric.passed && bestGate3.blockingFailCount === 0 ? "done" : "warning",
        1
      );

      const finalMinCrit =
        bestRubric.criteria.length > 0
          ? Math.min(...bestRubric.criteria.map((c) => c.score))
          : 0;
      const finalRoute = routeQualityRepairTargets(
        bestGate3,
        bestRubric,
        targetRubricScore
      );

      // Nếu vẫn còn lượt sửa dư và Rubric chưa đạt ngưỡng mục tiêu -> chạy thêm 1 lượt tinh chỉnh chuyên sâu
      if (finalRoute.needsRepair && remainingLoops > 0) {
        const repairNotes = [
          ...finalRoute.failedRulesSummary,
          ...finalRoute.weakCriteriaSummary,
        ].join("\n");
        const repairedTargets: Array<"agent4" | "agent5"> = [];
        let candidateContent = bestContent;
        let candidateAssessments = bestAssessments;
        runCounter++;

        if (finalRoute.repairAgent4) {
          repairedTargets.push("agent4");
          appendPipelineLog(
            "Tự sửa · Agent 4",
            `Đang tinh chỉnh sâu nội dung theo đề xuất AI Rubric (Vòng ${runCounter})...`,
            "running"
          );
          candidateContent = await runTargetedAgent4ContentRepair({
            templateData: latestTemplate,
            gateData: pendingGate,
            currentContent: bestContent,
            repairInstructions: repairNotes,
          });
          appendPipelineLog(
            "Tự sửa · Agent 4",
            `Đã hoàn tất bản nâng cấp nội dung Vòng ${runCounter}.`,
            "done",
            1
          );
        }
        if (finalRoute.repairAgent5) {
          repairedTargets.push("agent5");
          appendPipelineLog(
            "Tự sửa · Agent 5",
            `Đang nâng cấp câu hỏi lượng giá theo đề xuất AI Rubric (Vòng ${runCounter})...`,
            "running"
          );
          candidateAssessments = await runAgent5AssessmentBuilder({
            gateData: pendingGate,
            lessonSections: candidateContent.lessonSections,
            repairInstructions: repairNotes,
            existingAssessments: bestAssessments,
          });
          appendPipelineLog(
            "Tự sửa · Agent 5",
            `Đã hoàn tất bản nâng cấp lượng giá Vòng ${runCounter}.`,
            "done",
            1
          );
        }

        const reEval = patchAndEvaluateGate3(candidateContent, candidateAssessments);
        appendPipelineLog(
          "Agent 6 · AI Check",
          `Đang chấm lại Rubric chốt sau Vòng sửa ${runCounter}...`,
          "running"
        );
        const reRubric = await runAgent6QualityGateReviewer({
          lessonTitle: pendingGate.lessonTitle,
          mappings: pendingGate.mappings,
          pacing: pendingGate.pacing,
          lessonObjectives: reEval.content.lessonObjectives,
          lessonSections: reEval.content.lessonSections,
          assessments: reEval.assessments,
          gate3Report: reEval.gate3,
          targetScore: targetRubricScore,
        });

        const improved = isCandidateQualityBetter(
          reEval.gate3,
          reRubric,
          bestGate3,
          bestRubric
        );
        if (improved) {
          bestContent = reEval.content;
          bestAssessments = reEval.assessments;
          bestGate3 = reEval.gate3;
          bestRubric = reRubric;
        }
        appendPipelineLog(
          "Agent 6 · AI Check",
          `Chốt thẩm định Vòng ${runCounter}: ${bestGate3.passedCount}/12 luật · Rubric ${bestRubric.totalScore}/${bestRubric.maxScore}đ.`,
          bestRubric.passed && bestGate3.blockingFailCount === 0 ? "done" : "warning",
          1
        );
        const reMin =
          bestRubric.criteria.length > 0
            ? Math.min(...bestRubric.criteria.map((c) => c.score))
            : 0;
        auditRuns.push({
          runIndex: runCounter,
          gate3PassedCount: bestGate3.passedCount,
          gate3TotalRules: bestGate3.totalRules,
          rubricScore: bestRubric.totalScore,
          rubricMax: bestRubric.maxScore,
          minCriterionScore: reMin,
          passed: bestRubric.passed && bestGate3.blockingFailCount === 0,
          repairedTargets,
          summary: `Thẩm định chốt: ${bestGate3.passedCount}/12 luật · Rubric ${bestRubric.totalScore}/${bestRubric.maxScore}đ.`,
          createdAt: Date.now(),
        });
      } else {
        auditRuns.push({
          runIndex: auditRuns.length === 0 ? 1 : runCounter + 1,
          gate3PassedCount: bestGate3.passedCount,
          gate3TotalRules: bestGate3.totalRules,
          rubricScore: bestRubric.totalScore,
          rubricMax: bestRubric.maxScore,
          minCriterionScore: finalMinCrit,
          passed: bestRubric.passed && bestGate3.blockingFailCount === 0,
          repairedTargets: [],
          summary: bestRubric.passed
            ? `Đạt chuẩn xuất bản (${bestGate3.passedCount}/12 luật · Rubric ${bestRubric.totalScore}/${bestRubric.maxScore}đ).`
            : `Chốt thẩm định: ${bestGate3.passedCount}/12 luật · Rubric ${bestRubric.totalScore}/${bestRubric.maxScore}đ.`,
          createdAt: Date.now(),
        });
      }

      const finalBlocks = bestContent.templateAlignedBlocks;
      const rubric = bestRubric;
      const qaAuditNote = `${bestGate3.passedCount}/12 luật · ${bestRubric.totalScore}/${bestRubric.maxScore}đ`;

      const now = Date.now();
      const baseMaterialDraft: DigitalMaterial = {
        id: `mat_${now}`,
        courseId: pendingGate.course.id,
        courseCode: pendingGate.course.code,
        courseName: pendingGate.course.name,
        faculty: pendingGate.course.faculty,
        credits: pendingGate.course.credits,
        lessonTitle: pendingGate.lessonTitle,
        sourceFileName: pendingGate.sourceFileName,
        sourceText: pendingGate.sourceText,
        version: 1,
        versionLabel: "v1.0",
        status: "Draft",
        createdAt: now,
        updatedAt: now,
        orchestratorSummary: pendingGate.orchestratorSummary,
        mappings: pendingGate.mappings,
        pacing: pendingGate.pacing,
        grounding: pendingGate.grounding,
        lessonObjectives: bestContent.lessonObjectives,
        lessonSections: bestContent.lessonSections,
        templateAlignedBlocks: finalBlocks,
        templatePlaceholderFills: bestContent.templatePlaceholderFills,
        usedUploadedTemplate: latestTemplate.source === "upload",
        templateFileName: latestTemplateName,
        references: bestContent.references,
        assessments: bestAssessments,
        rubric,
        gate3Report: bestGate3,
        qualityAuditRuns: auditRuns,
        slideTheme: "vutech_navy",
        generatedFormats: ["docx"],
        sessionNumber: pendingGate.scheduleMeta?.sessionNumber,
        scheduleDate: pendingGate.scheduleMeta?.date,
        scheduleDayLabel: pendingGate.scheduleMeta?.dayLabel,
        periods: pendingGate.scheduleMeta?.periods,
        periodCount: pendingGate.scheduleMeta?.periodCount,
        expectedDurationMinutes: pendingGate.scheduleMeta?.expectedDurationMinutes,
        room: pendingGate.scheduleMeta?.room,
        lecturer: pendingGate.scheduleMeta?.lecturer,
        usedPrimaryDocs: pendingGate.primaryDocNames,
        usedReferenceDocs: pendingGate.referenceDocNames,
        usedLecturerPrompt: Boolean(pendingGate.lecturerIdeas?.trim()),
        allowStandardKnowledgeFallback: pendingGate.allowStandardKnowledgeFallback,
      };
      const baseMaterial: DigitalMaterial = {
        ...baseMaterialDraft,
        templateAlignedBlocks: fillPlaceholdersInBlocks(
          baseMaterialDraft.templateAlignedBlocks || [],
          baseMaterialDraft,
          bestContent.templatePlaceholderFills
        ),
      };

      if (selectedOutputs.pptx || selectedOutputs.mp3 || selectedOutputs.mp4) {
        const extraFmts = [
          selectedOutputs.pptx ? ".pptx" : null,
          selectedOutputs.mp3 ? ".mp3" : null,
          selectedOutputs.mp4 ? ".mp4" : null,
        ]
          .filter(Boolean)
          .join(", ");
        appendPipelineLog(
          "Xuất đa định dạng",
          `Đang đóng gói các định dạng bổ sung (${extraFmts})...`,
          "running"
        );
      }

      const finalMaterial = await buildMaterialOutputs(baseMaterial, selectedOutputs);

      updateStepStatus(
        "quality_gate",
        "done",
        `${qaAuditNote}`
      );
      appendPipelineLog(
        "Hoàn tất",
        `Đã hoàn tất bài "${finalMaterial.lessonTitle}" (${bestGate3.passedCount}/12 luật · AI Rubric ${rubric.totalScore}/${rubric.maxScore}đ) & tự động lưu CSDL.`,
        rubric.passed && bestGate3.blockingFailCount === 0 ? "done" : "warning"
      );

      setWorkspace((prev) => ({
        ...prev,
        materials: [finalMaterial, ...prev.materials],
      }));
      setSelectedMaterialId(finalMaterial.id);
      setCheckedMaterialIds([finalMaterial.id]);
      setActivePreviewTab("docx");
      setPendingGate(null);
      setAiCheckAutoExpandSeq((s) => s + 1);
    } catch (err) {
      if (!isAiOperationCancelledError(err)) {
        appendPipelineLog(
          "Lỗi tiến trình",
          err instanceof Error ? err.message : String(err),
          "error"
        );
        handleAiError(err);
        setAgentSteps((prev) =>
          prev.map((s) => (s.status === "running" ? { ...s, status: "error" } : s))
        );
      }
    } finally {
      setIsPipelineRunning(false);
      finishActivityTracking();
    }
  };

  const selectedMaterial =
    workspace.materials.find((m) => m.id === selectedMaterialId) || null;

  const updateMaterialInWorkspace = (updatedMat: DigitalMaterial) => {
    setWorkspace((prev) => ({
      ...prev,
      materials: prev.materials.map((m) => (m.id === updatedMat.id ? updatedMat : m)),
    }));
  };

  const ensureFormatFlag = (
    existing: OutputFormatKey[] | undefined,
    fmt: OutputFormatKey
  ): OutputFormatKey[] => {
    const set = new Set<OutputFormatKey>(existing || ["docx"]);
    set.add(fmt);
    return Array.from(set);
  };

  const handleRefineAndRegrade = async () => {
    if (!selectedMaterial || !refinementPrompt.trim() || isRefining) return;
    if (!ensureAuthenticated()) return;

    setErrorMessage(null);
    setIsRefining(true);
    startActivityTracking(
      `Tinh chỉnh & AI Check lại: Đang cập nhật "${selectedMaterial.lessonTitle}"...`,
      false
    );
    appendPipelineLog(
      "Tinh chỉnh AI",
      `Đang cập nhật nội dung theo yêu cầu giảng viên & chấm lại Rubric cho "${selectedMaterial.lessonTitle}"...`,
      "running"
    );
    try {
      const updated = await refineMaterialAndRegradeWithAI({
        material: selectedMaterial,
        refinementPrompt: refinementPrompt.trim(),
      });

      const candidateMat: DigitalMaterial = {
        ...selectedMaterial,
        lessonObjectives: updated.lessonObjectives,
        lessonSections: updated.lessonSections,
        assessments: updated.assessments,
        references: updated.references,
        templateAlignedBlocks: updated.templateAlignedBlocks,
        rubric: updated.rubric,
        version: selectedMaterial.version + 1,
        updatedAt: Date.now(),
      };
      const nextGate3 = evaluateGate3Rules(
        candidateMat,
        workspace.templateData?.detectedHeadings
      );
      const prevRuns = selectedMaterial.qualityAuditRuns || [];
      const minCrit =
        updated.rubric.criteria.length > 0
          ? Math.min(...updated.rubric.criteria.map((c) => c.score))
          : 0;
      const newRun: QualityLoopRunLog = {
        runIndex: prevRuns.length + 1,
        gate3PassedCount: nextGate3.passedCount,
        gate3TotalRules: nextGate3.totalRules,
        rubricScore: updated.rubric.totalScore,
        rubricMax: updated.rubric.maxScore,
        minCriterionScore: minCrit,
        passed: updated.rubric.passed && nextGate3.blockingFailCount === 0,
        repairedTargets: ["agent4"],
        summary: `Tinh chỉnh theo yêu cầu GV (v${candidateMat.version}): ${nextGate3.passedCount}/12 luật · Rubric ${updated.rubric.totalScore}/${updated.rubric.maxScore}đ.`,
        createdAt: Date.now(),
      };
      const upgraded: DigitalMaterial = {
        ...candidateMat,
        gate3Report: nextGate3,
        qualityAuditRuns: [...prevRuns, newRun],
      };

      const refreshed = await buildMaterialOutputs(upgraded, selectedOutputs);
      updateMaterialInWorkspace(refreshed);
      setRefinementPrompt("");
      setAiCheckAutoExpandSeq((s) => s + 1);
      appendPipelineLog(
        "Tinh chỉnh AI",
        `Đã nâng lên v${refreshed.version}: Cổng 3 ${nextGate3.passedCount}/12 luật · Rubric ${updated.rubric.totalScore}/${updated.rubric.maxScore}đ.`,
        newRun.passed ? "done" : "warning",
        1
      );
    } catch (err) {
      appendPipelineLog(
        "Lỗi tinh chỉnh",
        err instanceof Error ? err.message : String(err),
        "error"
      );
      handleAiError(err);
    } finally {
      setIsRefining(false);
      finishActivityTracking();
    }
  };

  const handleRunAiQualityCheck = async () => {
    if (!selectedMaterial || isCheckingQuality || isRepairingQuality || isRefining) return;
    if (!ensureAuthenticated()) return;

    setErrorMessage(null);
    setIsCheckingQuality(true);
    startActivityTracking(
      `Agent 6 (AI Check): Đang kiểm định toàn diện "${selectedMaterial.lessonTitle}"...`,
      false
    );
    appendPipelineLog(
      "Cổng 3 · 0 API",
      `Đang đối soát 12 quy tắc cứng cho "${selectedMaterial.lessonTitle}"...`,
      "running"
    );

    try {
      const freshGate3 = evaluateGate3Rules(
        selectedMaterial,
        workspace.templateData?.detectedHeadings
      );
      appendPipelineLog(
        "Cổng 3 · 0 API",
        `Kết quả đối soát cứng: ${freshGate3.passedCount}/${freshGate3.totalRules} luật đạt (${freshGate3.blockingFailCount} lỗi chặn).`,
        freshGate3.blockingFailCount === 0 ? "done" : "warning"
      );

      appendPipelineLog(
        "Agent 6 · AI Check",
        "Đang gọi AI kiểm định đảm bảo Rubric cao và lập Báo cáo Check...",
        "running"
      );
      const freshRubric = await runAgent6QualityGateReviewer({
        lessonTitle: selectedMaterial.lessonTitle,
        mappings: selectedMaterial.mappings,
        pacing: selectedMaterial.pacing,
        lessonObjectives: selectedMaterial.lessonObjectives,
        lessonSections: selectedMaterial.lessonSections,
        assessments: selectedMaterial.assessments,
        gate3Report: freshGate3,
        targetScore: qualityLoopConfig.targetRubricScore,
      });

      const prevRuns = selectedMaterial.qualityAuditRuns || [];
      const minCrit =
        freshRubric.criteria.length > 0
          ? Math.min(...freshRubric.criteria.map((c) => c.score))
          : 0;
      const isPass = freshRubric.passed && freshGate3.blockingFailCount === 0;
      const checkLog: QualityLoopRunLog = {
        runIndex: prevRuns.length + 1,
        gate3PassedCount: freshGate3.passedCount,
        gate3TotalRules: freshGate3.totalRules,
        rubricScore: freshRubric.totalScore,
        rubricMax: freshRubric.maxScore,
        minCriterionScore: minCrit,
        passed: isPass,
        repairedTargets: [],
        summary: isPass
          ? `AI Check độc lập (Agent 6): Đạt chuẩn (${freshGate3.passedCount}/12 luật · Rubric ${freshRubric.totalScore}/${freshRubric.maxScore}đ).`
          : `AI Check độc lập (Agent 6): Chưa đạt chuẩn (${freshGate3.passedCount}/12 luật · Rubric ${freshRubric.totalScore}/${freshRubric.maxScore}đ — xem đề xuất khắc phục).`,
        createdAt: Date.now(),
      };

      updateMaterialInWorkspace({
        ...selectedMaterial,
        gate3Report: freshGate3,
        rubric: freshRubric,
        qualityAuditRuns: [...prevRuns, checkLog],
        updatedAt: Date.now(),
      });
      setAiCheckAutoExpandSeq((s) => s + 1);
      appendPipelineLog(
        "Agent 6 · AI Check",
        `Hoàn tất Báo cáo Check: ${freshGate3.passedCount}/12 luật · Rubric ${freshRubric.totalScore}/${freshRubric.maxScore}đ — ${isPass ? "Kết quả ổn, đạt chuẩn!" : "Cần khắc phục theo đề xuất."}`,
        isPass ? "done" : "warning",
        1
      );
      pushToast(
        isPass ? "success" : "warning",
        `${freshGate3.passedCount}/12 luật Cổng 3 · AI Rubric ${freshRubric.totalScore}/${freshRubric.maxScore}đ. ${freshRubric.overallVerdict}`,
        isPass ? "AI Check: Kết quả đạt chuẩn" : "AI Check: Cần khắc phục thêm"
      );
    } catch (err) {
      appendPipelineLog(
        "Lỗi AI Check",
        err instanceof Error ? err.message : String(err),
        "error"
      );
      handleAiError(err);
    } finally {
      setIsCheckingQuality(false);
      finishActivityTracking();
    }
  };

  const handleRunQualityRepairLoop = async () => {
    if (!selectedMaterial || isRepairingQuality || !workspace.templateData) return;
    if (!ensureAuthenticated()) return;

    setErrorMessage(null);
    setIsRepairingQuality(true);
    startActivityTracking(
      `Vòng lặp tự sửa chất lượng: Đang phân tích lỗi cho "${selectedMaterial.lessonTitle}"...`,
      false
    );
    appendPipelineLog(
      "Cổng 3 · 0 API",
      `Đang định tuyến lỗi cần sửa cho "${selectedMaterial.lessonTitle}"...`,
      "running"
    );
    try {
      const latestTemplate = workspace.templateData;
      const currentGate3 = evaluateGate3Rules(
        selectedMaterial,
        latestTemplate.detectedHeadings
      );
      const route = routeQualityRepairTargets(
        currentGate3,
        selectedMaterial.rubric,
        qualityLoopConfig.targetRubricScore
      );
      if (!route.needsRepair) {
        appendPipelineLog(
          "Cổng 3 · 0 API",
          `Bài giảng đã đạt chuẩn (${currentGate3.passedCount}/12 luật · ${selectedMaterial.rubric.totalScore}/28đ) — không cần chạy sửa thêm.`,
          "done"
        );
        pushToast(
          "success",
          `Học liệu đã đạt chuẩn (${currentGate3.passedCount}/12 luật · ${selectedMaterial.rubric.totalScore}/28đ).`
        );
        return;
      }

      const syntheticCourse =
        workspace.courses.find((c) => c.id === selectedMaterial.courseId) || {
          id: selectedMaterial.courseId,
          code: selectedMaterial.courseCode,
          name: selectedMaterial.courseName,
          credits: selectedMaterial.credits,
          faculty: selectedMaterial.faculty,
          syllabusText: "",
          clos: [],
          chapters: [],
          createdAt: selectedMaterial.createdAt,
        };

      const syntheticGate: PendingPipelineGate = {
        course: syntheticCourse,
        lessonTitle: selectedMaterial.lessonTitle,
        sourceFileName: selectedMaterial.sourceFileName,
        sourceText: selectedMaterial.sourceText,
        orchestratorSummary: selectedMaterial.orchestratorSummary,
        mappings: selectedMaterial.mappings,
        pacing: selectedMaterial.pacing,
        grounding: selectedMaterial.grounding,
        selectedOutputs,
      };

      const repairNotes = [
        ...route.failedRulesSummary,
        ...route.weakCriteriaSummary,
      ].join("\n");
      const repairedTargets: Array<"agent4" | "agent5"> = [];

      let nextObjectives = selectedMaterial.lessonObjectives;
      let nextSections = selectedMaterial.lessonSections;
      let nextBlocks = selectedMaterial.templateAlignedBlocks || [];
      let nextPlaceholderFills = selectedMaterial.templatePlaceholderFills;
      let nextRefs = selectedMaterial.references;
      let nextAssessments = selectedMaterial.assessments;

      if (route.repairAgent4) {
        repairedTargets.push("agent4");
        appendPipelineLog(
          "Tự sửa · Agent 4",
          "Đang nâng cấp các khối nội dung bài giảng chưa đạt chuẩn...",
          "running"
        );
        const rep = await runTargetedAgent4ContentRepair({
          templateData: latestTemplate,
          gateData: syntheticGate,
          currentContent: {
            lessonObjectives: nextObjectives,
            lessonSections: nextSections,
            templateAlignedBlocks: nextBlocks,
            templatePlaceholderFills: nextPlaceholderFills,
            references: nextRefs,
          },
          repairInstructions: repairNotes,
        });
        nextObjectives = rep.lessonObjectives;
        nextSections = rep.lessonSections;
        nextBlocks = rep.templateAlignedBlocks;
        nextPlaceholderFills = rep.templatePlaceholderFills || nextPlaceholderFills;
        nextRefs = rep.references;
        appendPipelineLog(
          "Tự sửa · Agent 4",
          "Hoàn tất nâng cấp nội dung 3C.",
          "done",
          1
        );
      }

      if (route.repairAgent5) {
        repairedTargets.push("agent5");
        appendPipelineLog(
          "Tự sửa · Agent 5",
          "Đang bổ sung câu hỏi Bloom, phản hồi đáp án & Flashcards...",
          "running"
        );
        nextAssessments = await runAgent5AssessmentBuilder({
          gateData: syntheticGate,
          lessonSections: nextSections,
          repairInstructions: repairNotes,
          existingAssessments: nextAssessments,
        });
        appendPipelineLog(
          "Tự sửa · Agent 5",
          `Hoàn tất nâng cấp ${nextAssessments.mcqQuestions.length} TN & ${nextAssessments.flashcards?.length || 0} Flashcards.`,
          "done",
          1
        );
      }

      const nextGate3 = evaluateGate3Rules(
        {
          ...selectedMaterial,
          lessonObjectives: nextObjectives,
          lessonSections: nextSections,
          templateAlignedBlocks: nextBlocks,
          references: nextRefs,
          assessments: nextAssessments,
        },
        latestTemplate.detectedHeadings
      );
      appendPipelineLog(
        "Agent 6 · AI Check",
        "Đang thẩm định lại để đảm bảo Rubric cao...",
        "running"
      );
      const nextRubric = await runAgent6QualityGateReviewer({
        lessonTitle: selectedMaterial.lessonTitle,
        mappings: selectedMaterial.mappings,
        pacing: selectedMaterial.pacing,
        lessonObjectives: nextObjectives,
        lessonSections: nextSections,
        assessments: nextAssessments,
        gate3Report: nextGate3,
        targetScore: qualityLoopConfig.targetRubricScore,
      });

      const prevRuns = selectedMaterial.qualityAuditRuns || [];
      const nextRunIdx = prevRuns.length + 1;
      const improved = isCandidateQualityBetter(
        nextGate3,
        nextRubric,
        currentGate3,
        selectedMaterial.rubric
      );

      const newRunLog: QualityLoopRunLog = {
        runIndex: nextRunIdx,
        gate3PassedCount: nextGate3.passedCount,
        gate3TotalRules: nextGate3.totalRules,
        rubricScore: nextRubric.totalScore,
        rubricMax: nextRubric.maxScore,
        minCriterionScore:
          nextRubric.criteria.length > 0
            ? Math.min(...nextRubric.criteria.map((c) => c.score))
            : 0,
        passed: nextRubric.passed && nextGate3.passed,
        repairedTargets,
        summary: improved
          ? `Vòng sửa thủ công (${repairedTargets.join("+")}): nâng lên ${nextGate3.passedCount}/12 luật · ${nextRubric.totalScore}/28đ.`
          : `Vòng sửa không vượt trội bản hiện tại — giữ nguyên bản tốt hơn.`,
        createdAt: Date.now(),
      };

      if (improved) {
        const draftUpgraded: DigitalMaterial = {
          ...selectedMaterial,
          lessonObjectives: nextObjectives,
          lessonSections: nextSections,
          templateAlignedBlocks: nextBlocks,
          templatePlaceholderFills: nextPlaceholderFills,
          references: nextRefs,
          assessments: nextAssessments,
          rubric: nextRubric,
          gate3Report: nextGate3,
          qualityAuditRuns: [...prevRuns, newRunLog],
          version: selectedMaterial.version + 1,
          updatedAt: Date.now(),
        };
        updateMaterialInWorkspace({
          ...draftUpgraded,
          templateAlignedBlocks: fillPlaceholdersInBlocks(
            draftUpgraded.templateAlignedBlocks || [],
            draftUpgraded,
            nextPlaceholderFills
          ),
        });
        setAiCheckAutoExpandSeq((s) => s + 1);
        appendPipelineLog(
          "Agent 6 · AI Check",
          `Vòng sửa thành công: ${nextGate3.passedCount}/12 luật · Rubric ${nextRubric.totalScore}/28đ!`,
          "done",
          1
        );
        pushToast(
          "success",
          `Đã nâng chất lượng lên ${nextGate3.passedCount}/12 luật · Rubric ${nextRubric.totalScore}/28đ!`,
          "Hoàn tất vòng lặp tự sửa"
        );
      } else {
        updateMaterialInWorkspace({
          ...selectedMaterial,
          gate3Report: currentGate3,
          qualityAuditRuns: [...prevRuns, newRunLog],
        });
        setAiCheckAutoExpandSeq((s) => s + 1);
        appendPipelineLog(
          "Agent 6 · AI Check",
          "Bản mới không cao hơn bản hiện tại — Monotonic Guard giữ nguyên bản tốt nhất.",
          "warning",
          1
        );
        pushToast(
          "warning",
          "Bản sửa mới không vượt trội bản cũ — hệ thống giữ nguyên bản tốt nhất. Thầy/Cô có thể nhập ghi chú cụ thể ở ô Tinh chỉnh.",
          "Bảo vệ chất lượng (Monotonic Guard)"
        );
      }
    } catch (err) {
      appendPipelineLog(
        "Lỗi tự sửa",
        err instanceof Error ? err.message : String(err),
        "error"
      );
      handleAiError(err);
    } finally {
      setIsRepairingQuality(false);
      finishActivityTracking();
    }
  };

  const handleChangeSlideTheme = (theme: SlideThemeKey) => {
    if (!selectedMaterial) return;
    updateMaterialInWorkspace({
      ...selectedMaterial,
      slideTheme: theme,
      updatedAt: Date.now(),
    });
  };

  const handleUpdateSlide = (slideIndex: number, updatedSlide: SlideItem) => {
    if (!selectedMaterial || !selectedMaterial.slides) return;
    const nextSlides = selectedMaterial.slides.map((s, idx) =>
      idx === slideIndex ? { ...updatedSlide, slideNumber: idx + 1 } : s
    );
    updateMaterialInWorkspace({
      ...selectedMaterial,
      slides: nextSlides,
      updatedAt: Date.now(),
    });
    appendPipelineLog(
      "Sửa Slide · 0 API",
      `Đã lưu chỉnh sửa trực tiếp Slide ${slideIndex + 1} ("${updatedSlide.title}").`,
      "done"
    );
    pushToast(
      "success",
      `Đã lưu thay đổi Slide ${slideIndex + 1} — sẵn sàng tải .pptx hoặc trọn bộ .zip.`,
      "Cập nhật Slide thành công"
    );
  };

  const handleInsertManualSlide = (
    insertAfterIndex: number,
    newSlide: SlideItem
  ): number => {
    if (!selectedMaterial) return 0;
    const baseSlides = [...(selectedMaterial.slides || [])];
    const targetIdx = Math.max(0, Math.min(baseSlides.length, insertAfterIndex + 1));
    baseSlides.splice(targetIdx, 0, newSlide);
    const renumbered = baseSlides.map((s, idx) => ({ ...s, slideNumber: idx + 1 }));
    updateMaterialInWorkspace({
      ...selectedMaterial,
      slides: renumbered,
      generatedFormats: Array.from(
        new Set([...(selectedMaterial.generatedFormats || ["docx"]), "pptx" as const])
      ),
      updatedAt: Date.now(),
    });
    appendPipelineLog(
      "Thêm Slide · 0 API",
      `Đã chèn Slide mới #${targetIdx + 1} ("${newSlide.title}") vào bộ Slide.`,
      "done"
    );
    pushToast(
      "success",
      `Đã chèn Slide #${targetIdx + 1} ("${newSlide.title}") — Thầy/Cô có thể sửa trực tiếp và tải ảnh minh họa ngay.`,
      "Đã thêm Slide mới"
    );
    return targetIdx;
  };

  const handleAddCustomSlideWithPrompt = async ({
    prompt,
    insertAfterIndex,
    attachedImageDataUrl,
    attachedImageCaption,
  }: {
    prompt: string;
    insertAfterIndex: number;
    attachedImageDataUrl?: string;
    attachedImageCaption?: string;
  }): Promise<number | null> => {
    if (!selectedMaterial) return null;
    if (!ensureAuthenticated()) return null;
    setErrorMessage(null);
    setIsAddingCustomSlide(true);
    startActivityTracking("AI đang thiết kế Slide mới theo prompt yêu cầu...", false);
    appendPipelineLog(
      "Thêm Slide · Prompt AI",
      `Đang thiết kế slide mới theo yêu cầu: "${prompt.slice(0, 90)}${prompt.length > 90 ? "…" : ""}"`,
      "running"
    );
    try {
      const baseSlides = [...(selectedMaterial.slides || [])];
      const anchorSlide =
        insertAfterIndex >= 0 && insertAfterIndex < baseSlides.length
          ? baseSlides[insertAfterIndex]
          : undefined;
      const generated = await generateCustomSlideWithAI({
        material: selectedMaterial,
        userPrompt: prompt,
        insertAfterTitle: anchorSlide?.title,
        hasAttachedImage: Boolean(attachedImageDataUrl),
      });
      if (attachedImageDataUrl) {
        generated.imageDataUrl = attachedImageDataUrl;
        generated.layout = "diagram_showcase";
        if (attachedImageCaption) generated.imageCaption = attachedImageCaption;
      }
      const targetIdx = Math.max(0, Math.min(baseSlides.length, insertAfterIndex + 1));
      baseSlides.splice(targetIdx, 0, generated);
      const renumbered = baseSlides.map((s, idx) => ({ ...s, slideNumber: idx + 1 }));
      updateMaterialInWorkspace({
        ...selectedMaterial,
        slides: renumbered,
        generatedFormats: Array.from(
          new Set([...(selectedMaterial.generatedFormats || ["docx"]), "pptx" as const])
        ),
        updatedAt: Date.now(),
      });
      appendPipelineLog(
        "Thêm Slide · Prompt AI",
        `Đã tạo xong Slide #${targetIdx + 1}: "${generated.title}" (${generated.layout || "split_cards"}).`,
        "done",
        1
      );
      pushToast(
        "success",
        `Đã tạo Slide #${targetIdx + 1} ("${generated.title}") theo đúng yêu cầu — sẵn sàng trình chiếu & tải .pptx!`,
        "Tạo Slide mới thành công"
      );
      return targetIdx;
    } catch (err) {
      appendPipelineLog(
        "Lỗi tạo Slide",
        err instanceof Error ? err.message : String(err),
        "error"
      );
      handleAiError(err);
      return null;
    } finally {
      setIsAddingCustomSlide(false);
      finishActivityTracking();
    }
  };

  const handleDeleteSlide = (slideIndex: number) => {
    if (!selectedMaterial || !selectedMaterial.slides || selectedMaterial.slides.length <= 1) return;
    const removed = selectedMaterial.slides[slideIndex];
    const nextSlides = selectedMaterial.slides
      .filter((_, idx) => idx !== slideIndex)
      .map((s, idx) => ({ ...s, slideNumber: idx + 1 }));
    updateMaterialInWorkspace({
      ...selectedMaterial,
      slides: nextSlides,
      updatedAt: Date.now(),
    });
    pushToast(
      "info",
      `Đã xóa Slide ${slideIndex + 1}${removed ? ` ("${removed.title}")` : ""} — còn ${nextSlides.length} slide.`,
      "Đã xóa Slide"
    );
  };

  const handleMoveSlide = (fromIndex: number, toIndex: number) => {
    if (!selectedMaterial || !selectedMaterial.slides) return;
    const list = [...selectedMaterial.slides];
    if (
      fromIndex < 0 ||
      fromIndex >= list.length ||
      toIndex < 0 ||
      toIndex >= list.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const [moved] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, moved);
    const renumbered = list.map((s, idx) => ({ ...s, slideNumber: idx + 1 }));
    updateMaterialInWorkspace({
      ...selectedMaterial,
      slides: renumbered,
      updatedAt: Date.now(),
    });
  };

  const handleRefineSingleSlideWithPrompt = async (
    slideIndex: number,
    editPrompt: string
  ): Promise<boolean> => {
    if (!selectedMaterial || !selectedMaterial.slides || !selectedMaterial.slides[slideIndex]) {
      return false;
    }
    if (!ensureAuthenticated()) return false;
    const targetSlide = selectedMaterial.slides[slideIndex];
    setErrorMessage(null);
    setIsRefiningSingleSlide(true);
    startActivityTracking(
      `AI đang chỉnh sửa riêng Slide ${slideIndex + 1} theo yêu cầu...`,
      false
    );
    try {
      const upgraded = await refineSingleSlideWithAI({
        material: selectedMaterial,
        currentSlide: targetSlide,
        editPrompt,
      });
      const nextSlides = selectedMaterial.slides.map((s, idx) =>
        idx === slideIndex ? { ...upgraded, slideNumber: idx + 1 } : s
      );
      updateMaterialInWorkspace({
        ...selectedMaterial,
        slides: nextSlides,
        updatedAt: Date.now(),
      });
      pushToast(
        "success",
        `Đã chỉnh sửa Slide ${slideIndex + 1} ("${upgraded.title}") theo đúng mô tả — sẵn sàng tải .pptx!`,
        "Cập nhật Slide bằng AI thành công"
      );
      return true;
    } catch (err) {
      handleAiError(err);
      return false;
    } finally {
      setIsRefiningSingleSlide(false);
      finishActivityTracking();
    }
  };

  const handleBuildInstantSlides = () => {
    if (!selectedMaterial) return;
    const instantSlides = buildInstantSlideDeckNoApi(selectedMaterial);
    updateMaterialInWorkspace({
      ...selectedMaterial,
      slides: instantSlides,
      generatedFormats: ensureFormatFlag(selectedMaterial.generatedFormats, "pptx"),
      updatedAt: Date.now(),
    });
    setActivePreviewTab("slides");
    appendPipelineLog(
      "Slide tức thì · 0 API",
      `Đã dựng nhanh ${instantSlides.length} Slide đồ họa 16:9 cho "${selectedMaterial.lessonTitle}" (0 tốn lượt API).`,
      "done"
    );
    pushToast(
      "success",
      `Đã dựng ngay ${instantSlides.length} trang Slide đồ họa 16:9 (0 tốn lượt API).`,
      "Tạo Slide tức thì thành công"
    );
  };

  const handleGenerateCustomDossier = async (requestPrompt: string) => {
    if (!selectedMaterial || isGeneratingDossier) return;
    if (!ensureAuthenticated()) return;

    setErrorMessage(null);
    setIsGeneratingDossier(true);
    startActivityTracking(`Hồ sơ tùy chọn: Đang biên soạn "${requestPrompt.slice(0, 50)}"...`, false);
    appendPipelineLog("Hồ sơ AI", `Đang biên soạn hồ sơ "${requestPrompt}" (.docx)...`, "running");
    try {
      const dossier = await generateCustomDossierWithAI({
        material: selectedMaterial,
        requestPrompt,
      });
      const { exportCustomDossierDocx } = await import("./utils/dossierExporters");
      await exportCustomDossierDocx(selectedMaterial, dossier);
      appendPipelineLog("Hồ sơ AI", `Đã xuất & tải xong "${dossier.documentTitle}" (.docx).`, "done", 1);
      pushToast(
        "success",
        `Đã biên soạn và tải xuống hồ sơ "${dossier.documentTitle}" (.docx).`,
        "Xuất hồ sơ theo yêu cầu"
      );
    } catch (err) {
      appendPipelineLog("Lỗi hồ sơ", err instanceof Error ? err.message : String(err), "error");
      handleAiError(err);
    } finally {
      setIsGeneratingDossier(false);
      finishActivityTracking();
    }
  };

  const handleGenerateSlidesFor = async (target: DigitalMaterial) => {
    if (isGeneratingSlides) return;
    if (!ensureAuthenticated()) return;

    setErrorMessage(null);
    setIsGeneratingSlides(true);
    startActivityTracking(`Slide AI: Đang thiết kế bộ Slide đồ họa 16:9 cho "${target.lessonTitle}"...`, false);
    appendPipelineLog("Slide AI", `Đang thiết kế bộ Slide đồ họa 16:9 cho "${target.lessonTitle}"...`, "running");
    try {
      const slides = await generateSlidesWithAI(target);
      updateMaterialInWorkspace({
        ...target,
        slides,
        generatedFormats: ensureFormatFlag(target.generatedFormats, "pptx"),
        updatedAt: Date.now(),
      });
      setSelectedMaterialId(target.id);
      setActivePreviewTab("slides");
      appendPipelineLog("Slide AI", `Hoàn tất bộ ${slides.length} Slide đồ họa 16:9 & kiểm định Slide QA.`, "done", 1);
    } catch (err) {
      appendPipelineLog("Lỗi Slide AI", err instanceof Error ? err.message : String(err), "error");
      handleAiError(err);
    } finally {
      setIsGeneratingSlides(false);
      finishActivityTracking();
    }
  };

  const handleGenerateSlides = async () => {
    if (!selectedMaterial) return;
    await handleGenerateSlidesFor(selectedMaterial);
  };

  const handleGenerateSlidesWithClaude = async () => {
    if (!selectedMaterial || isGeneratingClaudeSlides || isGeneratingSlides) return;
    if (!checkClaudeConnected()) {
      setIsClaudeKeyModalOpen(true);
      return;
    }

    setErrorMessage(null);
    setIsGeneratingClaudeSlides(true);
    startActivityTracking(
      `Claude AI (${claudeModel}): Đang thiết kế bộ Slide đồ họa + Bảng + Sơ đồ SVG...`,
      false
    );
    appendPipelineLog(
      "Claude Slide",
      `Đang gửi bản nén tiết kiệm token tới ${claudeModel} để thiết kế lại bộ Slide...`,
      "running"
    );
    try {
      const result = await generateSlideDeckWithClaude(selectedMaterial);
      updateMaterialInWorkspace({
        ...selectedMaterial,
        slides: result.slides,
        generatedFormats: ensureFormatFlag(selectedMaterial.generatedFormats, "pptx"),
        updatedAt: Date.now(),
      });
      setActivePreviewTab("slides");
      const tokenNote =
        result.usage?.input_tokens || result.usage?.output_tokens
          ? ` (${result.usage.input_tokens || 0} in / ${result.usage.output_tokens || 0} out tokens)`
          : "";
      appendPipelineLog(
        "Claude Slide",
        `Claude (${result.usedModel}) đã tạo ${result.slides.length} Slide đẹp kèm bảng/biểu đồ/SVG${tokenNote}.`,
        "done",
        1
      );
      pushToast(
        "success",
        `Claude đã thiết kế ${result.slides.length} trang Slide đồ họa${tokenNote}.`,
        "Hoàn tất thiết kế Slide bằng Claude"
      );
    } catch (err) {
      appendPipelineLog(
        "Lỗi Claude Slide",
        err instanceof Error ? err.message : String(err),
        "error"
      );
      handleAiError(err);
    } finally {
      setIsGeneratingClaudeSlides(false);
      finishActivityTracking();
    }
  };

  const handleEnhanceSingleSlideWithClaude = async (
    slideIndex: number,
    mode: "auto" | "diagram_showcase" | "table_matrix" | "chart_visual"
  ) => {
    if (
      !selectedMaterial ||
      !selectedMaterial.slides ||
      !selectedMaterial.slides[slideIndex] ||
      isGeneratingClaudeSlides ||
      isGeneratingSlides
    ) {
      return;
    }
    if (!checkClaudeConnected()) {
      setIsClaudeKeyModalOpen(true);
      return;
    }

    const targetSlide = selectedMaterial.slides[slideIndex];
    const modeLabel =
      mode === "diagram_showcase"
        ? "vẽ Sơ đồ SVG"
        : mode === "table_matrix"
          ? "tạo Bảng biểu"
          : mode === "chart_visual"
            ? "tạo Biểu đồ"
            : "làm đẹp đồ họa";

    setErrorMessage(null);
    setIsGeneratingClaudeSlides(true);
    startActivityTracking(
      `Claude AI · Slide ${slideIndex + 1}: Đang ${modeLabel} (chế độ tiết kiệm token)...`,
      false
    );
    appendPipelineLog(
      "Claude 1 Slide",
      `Đang ${modeLabel} cho riêng Slide ${slideIndex + 1} ("${targetSlide.title}")...`,
      "running"
    );
    try {
      const result = await enhanceSingleSlideWithClaude(
        selectedMaterial,
        targetSlide,
        mode
      );
      const nextSlides = selectedMaterial.slides.map((s, idx) =>
        idx === slideIndex ? { ...result.slide, slideNumber: idx + 1 } : s
      );
      updateMaterialInWorkspace({
        ...selectedMaterial,
        slides: nextSlides,
        generatedFormats: ensureFormatFlag(selectedMaterial.generatedFormats, "pptx"),
        updatedAt: Date.now(),
      });
      const tokenNote =
        result.usage?.input_tokens || result.usage?.output_tokens
          ? ` (${result.usage.input_tokens || 0} in / ${result.usage.output_tokens || 0} out tokens)`
          : "";
      appendPipelineLog(
        "Claude 1 Slide",
        `Đã ${modeLabel} xong cho Slide ${slideIndex + 1}${tokenNote}.`,
        "done",
        1
      );
      pushToast(
        "success",
        `Đã ${modeLabel} thành công cho Slide ${slideIndex + 1}${tokenNote} — sẵn sàng tải .pptx!`,
        "Claude nâng cấp Slide thành công"
      );
    } catch (err) {
      appendPipelineLog(
        "Lỗi Claude Slide",
        err instanceof Error ? err.message : String(err),
        "error"
      );
      handleAiError(err);
    } finally {
      setIsGeneratingClaudeSlides(false);
      finishActivityTracking();
    }
  };

  const handleGeneratePdfJpg = () => {
    if (!selectedMaterial || isGeneratingPdfJpg) return;
    setErrorMessage(null);
    setIsGeneratingPdfJpg(true);
    try {
      const pdfJpgPages = renderMaterialToJpgPages(selectedMaterial);
      updateMaterialInWorkspace({
        ...selectedMaterial,
        pdfJpgPages,
        generatedFormats: ensureFormatFlag(selectedMaterial.generatedFormats, "pdf"),
        updatedAt: Date.now(),
      });
      setActivePreviewTab("pdf");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGeneratingPdfJpg(false);
    }
  };

  const handleDownloadPdf = (mat: DigitalMaterial) => {
    const pages =
      mat.pdfJpgPages && mat.pdfJpgPages.length > 0
        ? mat.pdfJpgPages
        : renderMaterialToJpgPages(mat);
    if (!mat.pdfJpgPages?.length) {
      updateMaterialInWorkspace({
        ...mat,
        pdfJpgPages: pages,
        generatedFormats: ensureFormatFlag(mat.generatedFormats, "pdf"),
        updatedAt: Date.now(),
      });
    }
    void exportJpgPagesToPdf(mat, pages).catch((err) =>
      setErrorMessage(err instanceof Error ? err.message : String(err))
    );
  };

  const handleGenerateAudioFor = async (target: DigitalMaterial) => {
    if (isGeneratingAudio) return;
    setErrorMessage(null);
    setIsGeneratingAudio(true);
    startActivityTracking(`Audio (.mp3): Đang tổng hợp lời giảng cho "${target.lessonTitle}"...`, false);
    appendPipelineLog("Audio .mp3", `Đang tổng hợp kịch bản & âm thanh lời giảng "${target.lessonTitle}"...`, "running");
    try {
      const audio = await synthesizeLessonAudio(target, getStoredPersonalApiKey());
      updateMaterialInWorkspace({
        ...target,
        audioScript: audio.audioScript,
        audioDataUrl: audio.audioDataUrl,
        audioMimeType: audio.audioMimeType,
        generatedFormats: ensureFormatFlag(target.generatedFormats, "mp3"),
        updatedAt: Date.now(),
      });
      setSelectedMaterialId(target.id);
      setActivePreviewTab("audio");
      appendPipelineLog("Audio .mp3", `Đã tạo xong Audio lời giảng cho "${target.lessonTitle}".`, "done");
    } catch (err) {
      appendPipelineLog("Lỗi Audio", err instanceof Error ? err.message : String(err), "error");
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGeneratingAudio(false);
      finishActivityTracking();
    }
  };

  const handleGenerateAudio = async () => {
    if (!selectedMaterial) return;
    await handleGenerateAudioFor(selectedMaterial);
  };

  const handleGenerateVideoFor = async (target: DigitalMaterial) => {
    if (isGeneratingVideo) return;
    if (!ensureAuthenticated()) return;

    setErrorMessage(null);
    setIsGeneratingVideo(true);
    startActivityTracking(`Video 3C: Đang dựng kịch bản phân cảnh cho "${target.lessonTitle}"...`, false);
    appendPipelineLog("Video 3C", `Đang soạn kịch bản phân cảnh 3C cho "${target.lessonTitle}"...`, "running");
    try {
      const videoScenes = await generateVideoScenesWithAI(target);
      updateMaterialInWorkspace({
        ...target,
        videoScenes,
        generatedFormats: ensureFormatFlag(target.generatedFormats, "mp4"),
        updatedAt: Date.now(),
      });
      setSelectedMaterialId(target.id);
      setActivePreviewTab("video");
      appendPipelineLog("Video 3C", `Đã tạo ${videoScenes.length} phân cảnh Video 3C.`, "done", 1);
    } catch (err) {
      appendPipelineLog("Lỗi Video 3C", err instanceof Error ? err.message : String(err), "error");
      handleAiError(err);
    } finally {
      setIsGeneratingVideo(false);
      finishActivityTracking();
    }
  };

  const handleGenerateVideo = async () => {
    if (!selectedMaterial) return;
    await handleGenerateVideoFor(selectedMaterial);
  };

  const handleRenderMp4 = async () => {
    if (!selectedMaterial || isRenderingMp4) return;
    setErrorMessage(null);
    setIsRenderingMp4(true);
    startActivityTracking(`Video (.mp4): Đang kết xuất video cho "${selectedMaterial.lessonTitle}"...`, false);
    appendPipelineLog("Kết xuất .mp4", `Đang dựng tệp video cho "${selectedMaterial.lessonTitle}"...`, "running");
    try {
      let target = selectedMaterial;
      if (!target.videoScenes?.length && isGeminiConnected) {
        const scenes = await generateVideoScenesWithAI(target);
        target = { ...target, videoScenes: scenes };
      }
      const rendered = await renderLessonVideo(target);
      updateMaterialInWorkspace({
        ...target,
        videoDataUrl: rendered.videoDataUrl,
        videoMimeType: rendered.videoMimeType,
        generatedFormats: ensureFormatFlag(target.generatedFormats, "mp4"),
        updatedAt: Date.now(),
      });
      setActivePreviewTab("video");
      appendPipelineLog("Kết xuất .mp4", `Đã kết xuất xong tệp video cho "${target.lessonTitle}".`, "done");
    } catch (err) {
      appendPipelineLog("Lỗi kết xuất .mp4", err instanceof Error ? err.message : String(err), "error");
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRenderingMp4(false);
      finishActivityTracking();
    }
  };

  const handleDownloadArtifact = async (
    mat: DigitalMaterial,
    format: ArtifactFormatKey,
    approvedItem?: ApprovedArtifactItem
  ) => {
    const sourceMat = approvedItem
      ? hydrateMaterialFromApprovedSnapshot(mat, approvedItem)
      : mat;
    const versionNum = approvedItem
      ? approvedItem.versionNumber
      : getFormatDraftVersion(mat, format);
    const targetName =
      approvedItem?.fileName ||
      buildApprovedFileName(sourceMat.lessonTitle, format, versionNum);

    if (format === "docx") {
      await exportLessonToDocx(sourceMat, workspace.templateData, targetName);
    } else if (format === "pptx") {
      if (sourceMat.slides && sourceMat.slides.length > 0) {
        await exportSlidesToPptx(sourceMat, sourceMat.slides, targetName);
      } else {
        setErrorMessage("Chưa có dữ liệu Slide (.pptx) để tải xuống.");
      }
    } else if (format === "mp3") {
      if (sourceMat.audioDataUrl) {
        downloadAudioFile(sourceMat, targetName);
      } else if (sourceMat.audioScript?.trim()) {
        exportAudioScriptToText(
          sourceMat,
          sourceMat.audioScript,
          targetName.replace(/\.mp3$/i, ".txt")
        );
      } else {
        setErrorMessage("Chưa có tệp Audio hoặc kịch bản lời thoại để tải.");
      }
    } else if (format === "mp4") {
      if (sourceMat.videoDataUrl) {
        downloadVideoFile(sourceMat, targetName);
      } else if (sourceMat.videoScenes && sourceMat.videoScenes.length > 0) {
        exportVideoScriptToText(sourceMat, sourceMat.videoScenes);
      } else {
        setErrorMessage("Chưa có Video hoặc phân cảnh 3C để tải xuống.");
      }
    }
  };

  const handleSaveDraftArtifact = (
    updated: DigitalMaterial,
    format: ArtifactFormatKey
  ) => {
    const next: DigitalMaterial = {
      ...updated,
      formatStatuses: {
        ...(updated.formatStatuses || {}),
        [format]: "Đang sửa",
      },
      updatedAt: Date.now(),
    };
    updateMaterialInWorkspace(next);
    setSelectedMaterialId(next.id);
    pushToast("success", `Đã lưu bản nháp (.${format}) cho "${next.lessonTitle}".`);
  };

  const handleApproveArtifact = (
    updated: DigitalMaterial,
    format: ArtifactFormatKey,
    summary: string
  ) => {
    const snapshot = {
      ...createApprovedArtifactSnapshot(updated, format, summary),
      appliedTemplateName:
        updated.templateFileName?.trim() ||
        getActiveTemplateDisplayName(workspace.templateData) ||
        undefined,
      appliedTemplateId: workspace.templateData?.templateId,
    };
    const nextApproved = [snapshot, ...(updated.approvedArtifacts || [])];
    const next: DigitalMaterial = {
      ...updated,
      approvedArtifacts: nextApproved,
      formatVersions: {
        ...(updated.formatVersions || {}),
        [format]: snapshot.versionNumber + 1,
      },
      formatStatuses: {
        ...(updated.formatStatuses || {}),
        [format]: "Bản nháp",
      },
      status: "Approved",
      updatedAt: Date.now(),
    };
    updateMaterialInWorkspace(next);
    setSelectedMaterialId(next.id);
    pushToast(
      "success",
      `Đã đóng băng bản xuất bản ${snapshot.fileName} trong Khu vực B.`,
      `Duyệt thành công V.${snapshot.versionNumber}`
    );
  };

  const handleToggleCheckedMaterial = (id: string) => {
    setCheckedMaterialIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleCheckAll = () => {
    if (checkedMaterialIds.length === workspace.materials.length) {
      setCheckedMaterialIds([]);
    } else {
      setCheckedMaterialIds(workspace.materials.map((m) => m.id));
    }
  };

  const handleRunMaterialAction = async (
    mode: MaterialActionMode,
    prompt: string
  ) => {
    const checkedMaterials = workspace.materials.filter((m) =>
      checkedMaterialIds.includes(m.id)
    );
    if (checkedMaterials.length === 0) {
      setErrorMessage(
        "Thầy/Cô vui lòng tích chọn ít nhất 1 học liệu ở cột phải để thực hiện Hỏi · Đọc · Kiểm · Sửa."
      );
      return;
    }
    if (!ensureAuthenticated()) return;

    setErrorMessage(null);
    setIsRunningMaterialAction(true);
    const modeLabelMap: Record<MaterialActionMode, string> = {
      ask: "Hỏi AI",
      read: "Đọc & Tóm tắt",
      check: "Kiểm định AI",
      edit: "Sửa & Thẩm định lại",
    };
    startActivityTracking(
      `${modeLabelMap[mode]}: Đang xử lý ${checkedMaterials.length} học liệu đã chọn...`,
      false
    );
    appendPipelineLog(
      modeLabelMap[mode],
      `Đang thực hiện tác vụ "${modeLabelMap[mode]}" cho ${checkedMaterials.length} học liệu đã chọn...`,
      "running"
    );

    try {
      if (mode === "ask") {
        const answer = await askMaterialsWithAI(checkedMaterials, prompt.trim());
        setMaterialActionResult({
          mode: "ask",
          materialIds: checkedMaterials.map((m) => m.id),
          prompt: prompt.trim(),
          responseText: answer,
          timestamp: Date.now(),
        });
        appendPipelineLog("Hỏi AI", "Đã trả lời câu hỏi chuyên môn trên học liệu đã chọn.", "done", 1);
      } else if (mode === "read") {
        const summary = await readSummarizeMaterialsWithAI(checkedMaterials);
        setMaterialActionResult({
          mode: "read",
          materialIds: checkedMaterials.map((m) => m.id),
          prompt: "Tóm tắt nội dung cốt lõi & kịch bản đọc giảng",
          responseText: summary,
          timestamp: Date.now(),
        });
        appendPipelineLog("Đọc & Tóm tắt", "Đã lập bản tóm tắt & kịch bản đọc giảng.", "done", 1);
      } else if (mode === "check") {
        const auditReport = await auditMaterialsWithAI(checkedMaterials);
        setMaterialActionResult({
          mode: "check",
          materialIds: checkedMaterials.map((m) => m.id),
          prompt: "Kiểm định chuẩn PLO/CLO, chính tả, công thức và Rubric",
          responseText: auditReport,
          timestamp: Date.now(),
        });
        appendPipelineLog("Kiểm định AI", "Đã hoàn tất báo cáo kiểm định cho các học liệu đã chọn.", "done", 1);
      } else if (mode === "edit") {
        const logs: string[] = [];
        const updatedMap = new Map<string, DigitalMaterial>();

        for (const mat of checkedMaterials) {
          const updated = await refineMaterialAndRegradeWithAI({
            material: mat,
            refinementPrompt: prompt.trim(),
          });
          const upgraded: DigitalMaterial = {
            ...mat,
            lessonObjectives: updated.lessonObjectives,
            lessonSections: updated.lessonSections,
            assessments: updated.assessments,
            references: updated.references,
            templateAlignedBlocks: updated.templateAlignedBlocks,
            rubric: updated.rubric,
            version: mat.version + 1,
            updatedAt: Date.now(),
          };
          const rebuilt = await buildMaterialOutputs(upgraded, selectedOutputs);
          updatedMap.set(mat.id, rebuilt);
          logs.push(
            `• ${mat.lessonTitle}: nâng lên v${rebuilt.version} — Rubric ${rebuilt.rubric.totalScore}/${rebuilt.rubric.maxScore} (${rebuilt.rubric.passed ? "Đạt chuẩn" : "Cần bổ sung"}) — Đã cập nhật định dạng: ${rebuilt.generatedFormats.join(", ")}.`
          );
        }

        setWorkspace((prev) => ({
          ...prev,
          materials: prev.materials.map((m) => updatedMap.get(m.id) || m),
        }));

        if (checkedMaterials[0]) {
          setSelectedMaterialId(checkedMaterials[0].id);
        }

        setMaterialActionResult({
          mode: "edit",
          materialIds: checkedMaterials.map((m) => m.id),
          prompt: prompt.trim(),
          responseText: `Đã hoàn tất Sửa & Thẩm định lại ${checkedMaterials.length} học liệu:\n\n${logs.join("\n")}`,
          timestamp: Date.now(),
        });
        appendPipelineLog(
          "Sửa & Thẩm định lại",
          `Đã cập nhật & thẩm định lại ${checkedMaterials.length} học liệu.`,
          "done",
          checkedMaterials.length
        );
      }
    } catch (err) {
      appendPipelineLog("Lỗi tác vụ", err instanceof Error ? err.message : String(err), "error");
      handleAiError(err);
    } finally {
      setIsRunningMaterialAction(false);
      finishActivityTracking();
    }
  };

  const handleImportBackup = async (file: File) => {
    setErrorMessage(null);
    try {
      const imported = await parseWorkspaceBackupFile(file);
      const cleaned = cleanLoadedWorkspace(imported);
      const nextTemplate = cleaned.templateData;
      setWorkspace(cleaned);
      setSelectedCourseId(cleaned.courses[0]?.id || "");
      setSelectedMaterialId(cleaned.materials[0]?.id || null);
      setCheckedMaterialIds([]);
      setPendingGate(null);
      const tplName = getActiveTemplateDisplayName(nextTemplate);
      setAgentSteps(buildFreshAgentSteps(tplName || undefined));
      setLastSyncNotice(
        tplName
          ? `Đã nhập bản sao lưu & đồng bộ file mẫu ${tplName}.`
          : "Đã nhập bản sao lưu."
      );
      pushToast(
        "success",
        `Đã khôi phục ${imported.courses.length} học phần và ${imported.materials.length} bài giảng.`,
        "Khôi phục sao lưu thành công"
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  if (!currentUser) {
    return (
      <>
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
        <AuthGateScreen
          authMode={authMode}
          isCheckingSession={isCheckingAuth}
          isGeminiConnected={isGeminiConnected}
          activeModel={activeModel}
          onServerAuthenticated={handleServerAuthenticated}
          onLocalSignIn={handleLocalSignIn}
          onOpenGeminiKeyModal={() => setIsApiKeyModalOpen(true)}
        />
        <ApiKeyModal
          isOpen={isApiKeyModalOpen}
          onClose={() => setIsApiKeyModalOpen(false)}
          onConnected={(model, models) => {
            setIsGeminiConnected(true);
            setActiveModel(model);
            setAvailableModels(models);
            setErrorMessage(null);
          }}
          onDisconnected={() => {
            setIsGeminiConnected(false);
            setActiveModel("");
            setAvailableModels([]);
          }}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-slate-100/70 text-slate-900 lg:overflow-hidden">
      <TopBar
        currentUser={currentUser}
        dbSyncState={dbSyncState}
        isGeminiConnected={isGeminiConnected}
        activeModel={activeModel}
        availableModels={availableModels}
        isLeftPanelOpen={isLeftPanelOpen}
        isRightPanelOpen={isRightPanelOpen}
        onToggleLeftPanel={() => setIsLeftPanelOpen((v) => !v)}
        onToggleRightPanel={() => setIsRightPanelOpen((v) => !v)}
        onSyncDbNow={() => void handleSyncDbNow()}
        onSignOut={handleSignOut}
        canChangePassword={authMode === "postgresql"}
        onOpenChangePassword={() => setIsChangePasswordOpen(true)}
        onOpenAuthModal={() => setIsApiKeyModalOpen(true)}
        onSelectModel={(model) => {
          setStoredActiveModel(model);
          setActiveModel(model);
          pushToast("info", `Đã chuyển mô hình AI sang ${model}.`);
        }}
        onExportBackup={() => {
          downloadWorkspaceBackup(workspace);
          pushToast("success", "Đã tải xuống tệp sao lưu dữ liệu (.json).");
        }}
        onImportBackup={(f) => void handleImportBackup(f)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Thanh chuyển 3 khu vực gọn mượt cho Tablet & Mobile (< lg) */}
      <nav
        aria-label="Điều hướng khu vực làm việc"
        className="lg:hidden shrink-0 bg-white border-b border-slate-200 px-2 py-1.5 grid grid-cols-3 gap-1.5 sticky top-0 z-30 shadow-2xs"
      >
        <button
          type="button"
          onClick={() => setMobilePanelTab("resources")}
          className={`h-9 inline-flex items-center justify-center gap-1.5 px-2 rounded-lg text-xs font-semibold transition-colors ${
            mobilePanelTab === "resources"
              ? "bg-[#1E3A8A] text-white shadow-xs"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">1. Tài nguyên</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePanelTab("workbench")}
          className={`h-9 inline-flex items-center justify-center gap-1.5 px-2 rounded-lg text-xs font-semibold transition-colors ${
            mobilePanelTab === "workbench"
              ? "bg-[#1E3A8A] text-white shadow-xs"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            2. AI &amp; Xem{pendingGate ? " ●" : ""}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePanelTab("materials")}
          className={`h-9 inline-flex items-center justify-center gap-1.5 px-2 rounded-lg text-xs font-semibold transition-colors ${
            mobilePanelTab === "materials"
              ? "bg-[#1E3A8A] text-white shadow-xs"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          <FolderArchive className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            3. Phiên bản ({workspace.materials.length})
          </span>
        </button>
      </nav>

      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
            Đang tải không gian làm việc VUTECH...
          </div>
        }
      >
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <div
            className={`${
              mobilePanelTab === "resources" ? "flex" : "hidden"
            } ${isLeftPanelOpen ? "lg:flex" : "lg:hidden"} flex-col shrink-0 min-h-0 lg:h-full`}
          >
          <LeftResourcePanel
          desktopWidthPx={leftPanelWidth}
          activeTierSignal={activeTierSignal}
          ploData={workspace.ploData}
          ploSets={workspace.ploSets || []}
          templateData={workspace.templateData}
          templateLibrary={workspace.templateLibrary || []}
          courses={workspace.courses}
          materials={workspace.materials}
          selectedCourseId={selectedCourseId}
          selectedScheduleSessionNumber={selectedScheduleSessionNumber}
          lessonTitle={lessonTitle}
          mainTextbookText={activeMainTextbookText}
          mainTextbookFileName={activeMainTextbookFileName}
          supplementaryDocs={supplementaryDocs}
          lecturerIdeas={lecturerIdeas}
          allowStandardKnowledgeFallback={allowStandardKnowledgeFallback}
          qualityLoopConfig={qualityLoopConfig}
          isDesigningTemplate={isDesigningTemplate}
          isAddingCourse={isAddingCourse}
          isPipelineRunning={isPipelineRunning}
          errorMessage={errorMessage}
          onSavePlo={handleSavePlo}
          onSelectPloSet={handleSelectPloSet}
          onDeletePloSet={handleDeletePloSet}
          onUploadTemplate={handleUploadTemplate}
          onSelectTemplate={handleSelectTemplate}
          onDesignTemplateWithAI={handleDesignTemplateWithAI}
          onUpdateTemplateText={handleUpdateTemplateText}
          onDeleteTemplate={handleDeleteTemplate}
          onAddCourse={handleAddCourse}
          onDeleteCourse={handleDeleteCourse}
          onSelectCourseId={(courseId) => {
            setSelectedCourseId(courseId);
            setSelectedScheduleSessionNumber(null);
            if (pendingGate && pendingGate.course.id !== courseId) {
              const target = workspace.courses.find((c) => c.id === courseId);
              invalidatePipelineOnResourceChange(
                `Đã đổi học phần sang ${target ? target.code : "môn mới"} — cần chạy lại 6 AI Agents.`
              );
            }
            if (draftMainText.trim() && courseId) {
              setWorkspace((prev) => ({
                ...prev,
                courses: prev.courses.map((c) =>
                  c.id === courseId && !c.mainTextbookText
                    ? {
                        ...c,
                        mainTextbookText: draftMainText,
                        mainTextbookFileName: draftMainFileName,
                        mainTextbookSavedAt: Date.now(),
                      }
                    : c
                ),
              }));
            }
          }}
          onOpenScheduleBuilder={() => setIsScheduleModalOpen(true)}
          onExportCourseSchedule={(course, schedule) => {
            void exportScheduleToTemplateFile(course, schedule).catch((err) =>
              setErrorMessage(err instanceof Error ? err.message : String(err))
            );
          }}
          onSelectScheduleRow={(row: ScheduleRow | null) => {
            setSelectedScheduleSessionNumber(row ? row.sessionNumber : null);
            if (row) {
              setLessonTitle(row.lessonContent);
              if (pendingGate && pendingGate.lessonTitle !== row.lessonContent.trim()) {
                invalidatePipelineOnResourceChange(
                  `Đã đổi bài giảng sang "${row.lessonContent}" — cần chạy lại 6 AI Agents.`
                );
              }
            }
          }}
          onLessonTitleChange={(val) => {
            setLessonTitle(val);
            if (pendingGate && pendingGate.lessonTitle !== val.trim()) {
              setPendingGate(null);
              setAgentSteps(
                buildFreshAgentSteps(getActiveTemplateDisplayName(workspace.templateData))
              );
            }
          }}
          onSaveMainTextbook={handleSaveMainTextbook}
          onAddSupplementaryDocs={(docs) => {
            const nextDocs = [...supplementaryDocs, ...docs];
            setSupplementaryDocs(nextDocs);
            persistCurrentLessonInput({ supplementaryDocs: nextDocs });
            if (pendingGate) {
              invalidatePipelineOnResourceChange(
                `Đã bổ sung ${docs.length} tài liệu tham khảo — cần chạy lại 6 AI Agents.`
              );
            }
          }}
          onRemoveSupplementaryDoc={(id) => {
            const nextDocs = supplementaryDocs.filter((item) => item.id !== id);
            setSupplementaryDocs(nextDocs);
            persistCurrentLessonInput({ supplementaryDocs: nextDocs });
            if (pendingGate) {
              invalidatePipelineOnResourceChange(
                "Đã cập nhật danh sách tài liệu tham khảo — cần chạy lại 6 AI Agents."
              );
            }
          }}
          onLecturerIdeasChange={(val) => {
            setLecturerIdeas(val);
            persistCurrentLessonInput({ lecturerIdeas: val });
            if (pendingGate) {
              setPendingGate(null);
              setLastSyncNotice("Kịch bản giảng viên vừa thay đổi — cần chạy lại 6 AI Agents để đồng bộ.");
            }
          }}
          onToggleStandardKnowledgeFallback={(val) => {
            setAllowStandardKnowledgeFallback(val);
            persistCurrentLessonInput({ allowStandardKnowledgeFallback: val });
          }}
          onQualityLoopConfigChange={setQualityLoopConfig}
          onLaunchAgents={() => void handleLaunchAgents()}
          onOpenSavedMaterial={(materialId) => {
            setSelectedMaterialId(materialId);
            setPendingGate(null);
            setMobilePanelTab("workbench");
            setTimeout(() => {
              centerWorkbenchRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }, 60);
            pushToast(
              "info",
              "Đã mở lại bài giảng đã lưu từ CSDL (không cần chạy lại AI)."
            );
          }}
          onNotifyError={(msg) => setErrorMessage(msg)}
        />
          </div>

        {isLeftPanelOpen && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Kéo thả điều chỉnh chiều rộng Panel trái (nhấp đúp để đặt lại)"
            title="Kéo để chỉnh chiều rộng · Nhấp đúp để đặt lại mặc định"
            onMouseDown={(ev) => startPanelResize("left", ev)}
            onDoubleClick={() => setLeftPanelWidth(335)}
            className="hidden xl:flex w-1.5 shrink-0 bg-slate-200/70 hover:bg-blue-300/60 border-x border-slate-200 items-center justify-center cursor-col-resize select-none group transition-colors"
          >
            <GripVertical className="w-3 h-4 text-slate-300 group-hover:text-[#1E3A8A] transition-colors" />
          </div>
        )}

        <div
          ref={centerWorkbenchRef}
          className={`${
            mobilePanelTab === "workbench" ? "flex" : "hidden"
          } lg:flex flex-1 min-w-0 min-h-0 flex-col`}
        >
          <CenterWorkbench
          isGeminiConnected={isGeminiConnected}
          hasPlo={Boolean(workspace.ploData)}
          hasTemplate={Boolean(workspace.templateData)}
          courseCount={workspace.courses.length}
          agentSteps={agentSteps}
          isPipelineRunning={isPipelineRunning}
          activeTemplate={workspace.templateData}
          lastSyncNotice={lastSyncNotice}
          selectedOutputs={selectedOutputs}
          pendingGate={pendingGate}
          selectedMaterial={selectedMaterial}
          activePreviewTab={activePreviewTab}
          refinementPrompt={refinementPrompt}
          isRefining={isRefining}
          isPreparingAi={isSavingPlo || isDesigningTemplate || isAddingCourse}
          isCheckingQuality={isCheckingQuality}
          isRepairingQuality={isRepairingQuality}
          isGeneratingDossier={isGeneratingDossier}
          isClaudeConnected={claudeConnected}
          claudeModel={claudeModel}
          isGeneratingClaudeSlides={isGeneratingClaudeSlides}
          pipelineLogs={pipelineLogs}
          pipelineStartedAt={pipelineStartedAt}
          pipelineFinishedDurationSec={pipelineFinishedDurationSec}
          activeActivityLabel={activeActivityLabel}
          sessionApiCalls={sessionApiCalls}
          aiCheckAutoExpandSeq={aiCheckAutoExpandSeq}
          isGeneratingSlides={isGeneratingSlides}
          isAddingCustomSlide={isAddingCustomSlide}
          isRefiningSingleSlide={isRefiningSingleSlide}
          isGeneratingVideo={isGeneratingVideo}
          isGeneratingPdfJpg={isGeneratingPdfJpg}
          isGeneratingAudio={isGeneratingAudio}
          isRenderingMp4={isRenderingMp4}
          materialActionResult={materialActionResult}
          isRunningMaterialAction={isRunningMaterialAction}
          errorMessage={null}
          onToggleOutputFormat={handleToggleOutputFormat}
          onClearPipelineLogs={clearPipelineLogs}
          onStopActiveTask={handleStopActiveTask}
          onOpenAuthModal={() => setIsApiKeyModalOpen(true)}
          onFocusTier={handleFocusTier}
          onQuickOpenReadView={(mat, fmt) =>
            setReadViewTarget({ materialId: mat.id, format: fmt })
          }
          onQuickOpenRefineModal={(mat, fmt) =>
            setRefineTarget({ materialId: mat.id, format: fmt })
          }
          onQuickDownloadArtifact={(mat, fmt) => {
            void handleDownloadArtifact(mat, fmt);
          }}
          onUpdateGateMappings={(mappings) =>
            setPendingGate((prev) => (prev ? { ...prev, mappings } : null))
          }
          onUpdateGatePacing={(pacing) =>
            setPendingGate((prev) => (prev ? { ...prev, pacing } : null))
          }
          onApproveGate={() => void handleApproveGate()}
          onCancelGate={() => {
            setPendingGate(null);
            setAgentSteps(
              buildFreshAgentSteps(getActiveTemplateDisplayName(workspace.templateData))
            );
          }}
          onPreviewTabChange={setActivePreviewTab}
          onRefinementPromptChange={setRefinementPrompt}
          onRefineAndRegrade={() => void handleRefineAndRegrade()}
          onRunAiQualityCheck={() => void handleRunAiQualityCheck()}
          onRunQualityRepairLoop={() => void handleRunQualityRepairLoop()}
          onChangeSlideTheme={handleChangeSlideTheme}
          onUpdateSlide={handleUpdateSlide}
          onRefineSingleSlideWithPrompt={handleRefineSingleSlideWithPrompt}
          onAddCustomSlideWithPrompt={handleAddCustomSlideWithPrompt}
          onInsertManualSlide={handleInsertManualSlide}
          onDeleteSlide={handleDeleteSlide}
          onMoveSlide={handleMoveSlide}
          onOpenClaudeKeyModal={() => setIsClaudeKeyModalOpen(true)}
          onGenerateSlidesWithClaude={() => void handleGenerateSlidesWithClaude()}
          onEnhanceSingleSlideWithClaude={(idx, mode) =>
            void handleEnhanceSingleSlideWithClaude(idx, mode)
          }
          onBundleExported={(fileNames) => {
            appendPipelineLog(
              "Trọn bộ .zip · 0 API",
              `Đã đóng gói & tải ${fileNames.length} tệp hồ sơ buổi dạy (.zip).`,
              "done"
            );
            pushToast(
              "success",
              `Đã tải trọn bộ ${fileNames.length} tệp hồ sơ buổi dạy (.zip — Giáo án, Slide, Quiz, Phiếu SV, Biên bản Check).`,
              "Xuất trọn bộ thành công"
            );
          }}
          onGenerateCustomDossier={handleGenerateCustomDossier}
          onBuildInstantSlides={handleBuildInstantSlides}
          onGenerateSlides={() => void handleGenerateSlides()}
          onGenerateVideo={() => void handleGenerateVideo()}
          onGeneratePdfJpg={handleGeneratePdfJpg}
          onDownloadPdf={handleDownloadPdf}
          onDownloadSingleJpg={downloadJpgPage}
          onGenerateAudio={() => void handleGenerateAudio()}
          onDownloadAudio={downloadAudioFile}
          onRenderMp4={() => void handleRenderMp4()}
          onDownloadMp4={downloadVideoFile}
          onDismissActionResult={() => setMaterialActionResult(null)}
          onDismissError={() => setErrorMessage(null)}
          />
        </div>

        {isRightPanelOpen && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Kéo thả điều chỉnh chiều rộng Panel phải (nhấp đúp để đặt lại)"
            title="Kéo để chỉnh chiều rộng · Nhấp đúp để đặt lại mặc định"
            onMouseDown={(ev) => startPanelResize("right", ev)}
            onDoubleClick={() => setRightPanelWidth(355)}
            className="hidden xl:flex w-1.5 shrink-0 bg-slate-200/70 hover:bg-blue-300/60 border-x border-slate-200 items-center justify-center cursor-col-resize select-none group transition-colors"
          >
            <GripVertical className="w-3 h-4 text-slate-300 group-hover:text-[#1E3A8A] transition-colors" />
          </div>
        )}

        <div
          className={`${
            mobilePanelTab === "materials" ? "flex" : "hidden"
          } ${isRightPanelOpen ? "lg:flex" : "lg:hidden"} flex-col shrink-0 min-h-0 lg:h-full`}
        >
        <RightMaterialsPanel
          desktopWidthPx={rightPanelWidth}
          materials={workspace.materials}
          courses={workspace.courses}
          selectedMaterialId={selectedMaterialId}
          checkedMaterialIds={checkedMaterialIds}
          isRunningMaterialAction={isRunningMaterialAction}
          isGeneratingSlides={isGeneratingSlides}
          isGeneratingVideo={isGeneratingVideo}
          isGeneratingAudio={isGeneratingAudio}
          isRenderingMp4={isRenderingMp4}
          onSelectMaterial={(id) => {
            setSelectedMaterialId(id);
            setPendingGate(null);
            setMobilePanelTab("workbench");
          }}
          onToggleCheckedMaterial={handleToggleCheckedMaterial}
          onToggleCheckAll={handleToggleCheckAll}
          onRunMaterialAction={handleRunMaterialAction}
          onDeleteMaterial={(id) => {
            setWorkspace((prev) => ({
              ...prev,
              materials: prev.materials.filter((m) => m.id !== id),
            }));
            setCheckedMaterialIds((prev) => prev.filter((item) => item !== id));
            if (selectedMaterialId === id) {
              setSelectedMaterialId(null);
            }
            if (readViewTarget?.materialId === id) setReadViewTarget(null);
            if (refineTarget?.materialId === id) setRefineTarget(null);
          }}
          onOpenReadView={(mat, format, approvedItem) =>
            setReadViewTarget({ materialId: mat.id, format, approvedItem })
          }
          onOpenRefineModal={(mat, format) =>
            setRefineTarget({ materialId: mat.id, format })
          }
          onDownloadArtifact={handleDownloadArtifact}
          onGenerateSlidesFor={handleGenerateSlidesFor}
          onGenerateAudioFor={handleGenerateAudioFor}
          onGenerateVideoFor={handleGenerateVideoFor}
        />
        </div>
        </div>
      </Suspense>

      {isScheduleModalOpen && (
        <Suspense fallback={null}>
          <ScheduleBuilderModal
            isOpen={isScheduleModalOpen}
            course={activeCourse}
            defaultLecturerName={currentUser.displayName || ""}
            onClose={() => setIsScheduleModalOpen(false)}
            onReanalyzeSyllabus={async (courseToAnalyze) => {
              if (!ensureAuthenticated()) {
                throw new Error("Cần kết nối Gemini API Key cá nhân trước.");
              }
              const extracted = await extractCourseSyllabusWithAI({
                courseName: courseToAnalyze.name,
                courseCode: courseToAnalyze.code,
                syllabusText: courseToAnalyze.syllabusText,
              });
              setWorkspace((prev) => ({
                ...prev,
                courses: prev.courses.map((c) =>
                  c.id === courseToAnalyze.id
                    ? {
                        ...c,
                        clos: extracted.clos.length > 0 ? extracted.clos : c.clos,
                        chapters:
                          extracted.chapters.length > 0 ? extracted.chapters : c.chapters,
                        syllabusLessons: extracted.syllabusLessons,
                      }
                    : c
                ),
              }));
            }}
            onSaveSchedule={(courseId: string, schedule: CourseSchedule) => {
              setWorkspace((prev) => ({
                ...prev,
                courses: prev.courses.map((c) =>
                  c.id === courseId ? { ...c, schedule } : c
                ),
              }));
              pushToast(
                "success",
                `Đã lưu lịch trình ${schedule.scheduledCount} buổi (${schedule.startDate} – ${schedule.endDate}).`,
                "Lưu lịch trình thành công"
              );
              if (pendingGate && pendingGate.course.id === courseId) {
                invalidatePipelineOnResourceChange(
                  "Lịch trình giảng dạy đã cập nhật — cần chạy lại 6 AI Agents để khớp thời lượng mới."
                );
              }
            }}
            onProceedToStep3={(_courseId: string, schedule: CourseSchedule) => {
              setIsScheduleModalOpen(false);
              const firstLesson = schedule.rows.find((r) => !r.isSectionHeader);
              if (firstLesson) {
                setSelectedScheduleSessionNumber(firstLesson.sessionNumber);
                setLessonTitle(firstLesson.lessonContent);
                if (pendingGate && pendingGate.lessonTitle !== firstLesson.lessonContent.trim()) {
                  invalidatePipelineOnResourceChange(
                    `Đã chuyển sang bài giảng "${firstLesson.lessonContent}" theo lịch mới.`
                  );
                }
              }
            }}
          />
        </Suspense>
      )}

      {readViewTarget && (
        <Suspense fallback={null}>
          <LessonReadViewModal
            isOpen={Boolean(readViewTarget)}
            material={
              workspace.materials.find((m) => m.id === readViewTarget.materialId) || null
            }
            targetFormat={readViewTarget.format}
            approvedSnapshot={readViewTarget.approvedItem}
            onClose={() => setReadViewTarget(null)}
            onOpenRefine={(mat, format) =>
              setRefineTarget({ materialId: mat.id, format })
            }
            onDownloadArtifact={handleDownloadArtifact}
          />
        </Suspense>
      )}

      {refineTarget && (
        <Suspense fallback={null}>
          <LessonRefineModal
            isOpen={Boolean(refineTarget)}
            material={
              workspace.materials.find((m) => m.id === refineTarget.materialId) || null
            }
            targetFormat={refineTarget.format}
            expectedTemplateHeadings={workspace.templateData?.detectedHeadings}
            activeTemplateName={getActiveTemplateDisplayName(workspace.templateData)}
            onClose={() => setRefineTarget(null)}
            onSaveDraft={handleSaveDraftArtifact}
            onApproveArtifact={handleApproveArtifact}
            onAuthError={handleAiError}
          />
        </Suspense>
      )}

      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        userEmail={currentUser.email}
        onClose={() => setIsChangePasswordOpen(false)}
        onSuccess={(msg) => pushToast("success", msg, "Đổi mật khẩu thành công")}
      />

      <ClaudeKeyModal
        isOpen={isClaudeKeyModalOpen}
        onClose={() => setIsClaudeKeyModalOpen(false)}
        onConnected={(model) => {
          setClaudeConnected(true);
          setClaudeModel(model);
          pushToast(
            "success",
            `Đã kết nối Claude (${model}) — Thầy/Cô có thể dùng nút vẽ Sơ đồ SVG / Bảng / Biểu đồ trên tab Slide.`,
            "Kết nối Claude API thành công"
          );
        }}
        onDisconnected={() => {
          setClaudeConnected(false);
          pushToast("info", "Đã gỡ Claude API Key khỏi trình duyệt.");
        }}
      />

      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        onConnected={(model, models) => {
          setIsGeminiConnected(true);
          setActiveModel(model);
          setAvailableModels(models);
          setErrorMessage(null);
        }}
        onDisconnected={() => {
          setIsGeminiConnected(false);
          setActiveModel("");
          setAvailableModels([]);
        }}
      />
    </div>
  );
}
