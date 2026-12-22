import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  FolderArchive,
  GripVertical,
  Layers,
  Sparkles,
} from "lucide-react";
import { ApiKeyModal } from "./components/ApiKeyModal";
import { AuthGateScreen } from "./components/AuthGateScreen";
import { ToastStack, type ToastItem, type ToastTone } from "./components/ToastStack";
import { TopBar } from "./components/TopBar";
import {
  clearLocalLecturerSession,
  getStoredLocalLecturer,
  signInAsLocalLecturer,
} from "./services/authService";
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
  designVutechTemplateWithAI,
  extractCourseSyllabusWithAI,
  generateSlidesWithAI,
  generateVideoScenesWithAI,
  getStoredActiveModel,
  getStoredAvailableModels,
  getStoredPersonalApiKey,
  isValidApiKeyFormat,
  MissingPersonalApiKeyError,
  parsePloItemsWithAI,
  readSummarizeMaterialsWithAI,
  refineMaterialAndRegradeWithAI,
  runAgent1Orchestrator,
  runAgent2ObeMapper,
  runAgent3KnowledgeGrounder,
  runAgent4ContentBuilder,
  runAgent5AssessmentBuilder,
  runAgent6QualityGateReviewer,
  setOnModelAutoSwitched,
  setStoredActiveModel,
} from "./services/geminiService";
import type {
  AgentStepKey,
  AgentStepState,
  AgentStepStatus,
  ApprovedArtifactItem,
  ArtifactFormatKey,
  CourseItem,
  CourseSchedule,
  DigitalMaterial,
  GoogleLecturerUser,
  LecturerRole,
  MaterialActionMode,
  MaterialActionResult,
  OutputFormatKey,
  PendingPipelineGate,
  PreviewFormatTab,
  ScheduleRow,
  SelectedOutputsConfig,
  SupplementaryMaterialItem,
  VutechWorkspaceData,
} from "./types/vutech";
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
  stripTemplateMarkers,
} from "./utils/fileReader";
import {
  downloadWorkspaceBackup,
  loadWorkspaceData,
  parseWorkspaceBackupFile,
  saveWorkspaceData,
} from "./utils/storage";

const INITIAL_AGENT_STEPS: AgentStepState[] = [
  {
    key: "orchestrator",
    stepNumber: 1,
    title: "Sync & Parser Agent",
    subtitle: "Xác thực & khóa cấu trúc mẫu mới nhất",
    status: "idle",
  },
  {
    key: "obe_mapper",
    stepNumber: 2,
    title: "Content Drafting Agent",
    subtitle: "Tổng hợp nội dung 3 tầng",
    status: "idle",
  },
  {
    key: "knowledge_grounder",
    stepNumber: 3,
    title: "Alignment Agent",
    subtitle: "Đối soát CLO/PLO & thời lượng",
    status: "idle",
  },
  {
    key: "content_builder",
    stepNumber: 4,
    title: "Pedagogy & Interactive Agent",
    subtitle: "Câu hỏi & tương tác đúng mẫu",
    status: "idle",
  },
  {
    key: "assessment_builder",
    stepNumber: 5,
    title: "Template Mapping Agent",
    subtitle: "Đổ nội dung đúng slot mẫu",
    status: "idle",
  },
  {
    key: "quality_gate",
    stepNumber: 6,
    title: "QA Format Audit Agent",
    subtitle: "Kiểm tra chéo & khóa mẫu",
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
  const [currentUser, setCurrentUser] = useState<GoogleLecturerUser | null>(() =>
    getStoredLocalLecturer()
  );

  const [workspace, setWorkspace] = useState<VutechWorkspaceData>({
    ploData: null,
    templateData: null,
    courses: [],
    materials: [],
  });
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);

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
  const [isDesigningTemplate, setIsDesigningTemplate] = useState(false);
  const [isAddingCourse, setIsAddingCourse] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [isGeneratingSlides, setIsGeneratingSlides] = useState(false);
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
    if (isTestDeploymentSite() && !document.title.startsWith("[TEST]")) {
      document.title = `[TEST] ${document.title}`;
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceData().then((loaded) => {
      const cleanedTemplate = loaded.templateData
        ? {
            ...loaded.templateData,
            templateId:
              loaded.templateData.templateId ||
              buildTemplateId(loaded.templateData.source),
            content: stripTemplateMarkers(loaded.templateData.content || ""),
            detectedHeadings: (loaded.templateData.detectedHeadings || []).filter(
              (h) => !isInternalTemplateMarker(h)
            ),
          }
        : loaded.templateData;
      const cleanedMaterials = loaded.materials.map((m) => ({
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
            ? s.keyTakeaways.map((k) => stripTemplateMarkers(String(k || ""))).filter(Boolean)
            : undefined,
          slideContent: s.slideContent ? stripTemplateMarkers(s.slideContent) : undefined,
          speakerNotes: s.speakerNotes ? stripTemplateMarkers(s.speakerNotes) : undefined,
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
      setWorkspace({
        ...loaded,
        templateData: cleanedTemplate,
        materials: cleanedMaterials,
      });
      if (cleanedTemplate) {
        const name = getActiveTemplateDisplayName(cleanedTemplate);
        setAgentSteps(buildFreshAgentSteps(name));
      }
      if (loaded.courses.length > 0) {
        setSelectedCourseId(loaded.courses[0].id);
      }
      if (loaded.materials.length > 0) {
        setSelectedMaterialId(loaded.materials[0].id);
      }
      setWorkspaceLoaded(true);
    });
  }, []);

  useEffect(() => {
    setOnModelAutoSwitched((newModel) => {
      setActiveModel(newModel);
    });
    return () => setOnModelAutoSwitched(null);
  }, []);

  useEffect(() => {
    if (!workspaceLoaded) return;
    const timer = window.setTimeout(() => {
      void saveWorkspaceData(workspace);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [workspace, workspaceLoaded]);

  const handleLocalSignIn = (profile: {
    displayName: string;
    email?: string;
    role?: LecturerRole;
  }) => {
    const user = signInAsLocalLecturer(profile);
    setCurrentUser(user);
  };

  const handleSignOut = () => {
    clearLocalLecturerSession();
    setCurrentUser(null);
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
    if (err instanceof MissingPersonalApiKeyError) {
      setIsApiKeyModalOpen(true);
      return;
    }
    setErrorMessage(err instanceof Error ? err.message : String(err));
  };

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
      const slides = await generateSlidesWithAI(mat);
      mat = { ...mat, slides };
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

  const handleSavePlo = async (rawText: string, fileName?: string) => {
    if (!ensureAuthenticated()) return;
    setErrorMessage(null);
    try {
      const ploItems = await parsePloItemsWithAI(rawText);
      setWorkspace((prev) => ({
        ...prev,
        ploData: {
          rawText,
          ploItems,
          fileName,
          savedAt: Date.now(),
        },
      }));
      pushToast(
        "success",
        `Đã trích xuất và lưu ${ploItems.length} chuẩn đầu ra PLO.`,
        "Lưu Tầng 1 thành công"
      );
    } catch (err) {
      handleAiError(err);
    }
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
  }) => {
    const prevName = getActiveTemplateDisplayName(workspace.templateData);
    const cleanContent = stripTemplateMarkers(payload.content);
    const cleanHeadings = (
      payload.detectedHeadings || extractTemplateHeadings(cleanContent)
    ).filter((h) => !isInternalTemplateMarker(h));
    const newId = buildTemplateId("upload");
    const newName = (payload.fileName || "").trim() || "Mẫu bài giảng VUTECH hiện hành";
    setWorkspace((prev) => ({
      ...prev,
      templateData: {
        templateId: newId,
        content: cleanContent,
        source: "upload",
        fileName: payload.fileName,
        originalDocxBase64: payload.originalDocxBase64,
        detectedHeadings: cleanHeadings,
        updatedAt: Date.now(),
      },
    }));
    invalidatePipelineOnResourceChange(
      prevName && prevName !== newName
        ? `Đã xóa cache mẫu cũ (${prevName}) và nạp cấu trúc mới (${cleanHeadings.length} mục).`
        : `Đã đồng bộ mẫu mới (${cleanHeadings.length} đề mục).`,
      newName
    );
    pushToast(
      "success",
      `Đã nạp và khóa cấu trúc "${newName}" (${cleanHeadings.length} đề mục).`,
      "Tải mẫu bài giảng thành công"
    );
  };

  const handleDesignTemplateWithAI = async () => {
    if (!ensureAuthenticated()) return;
    setErrorMessage(null);
    setIsDesigningTemplate(true);
    try {
      const prevName = getActiveTemplateDisplayName(workspace.templateData);
      const content = await designVutechTemplateWithAI();
      const headings = extractTemplateHeadings(content);
      const newName = "Mẫu thiết kế AI VUTECH";
      setWorkspace((prev) => ({
        ...prev,
        templateData: {
          templateId: buildTemplateId("ai"),
          content,
          source: "ai",
          fileName: newName,
          detectedHeadings: headings,
          updatedAt: Date.now(),
        },
      }));
      invalidatePipelineOnResourceChange(
        prevName
          ? `Đã xóa cache mẫu cũ (${prevName}) và áp dụng ${newName}.`
          : `Đã đồng bộ ${newName} (${headings.length} đề mục).`,
        newName
      );
    } catch (err) {
      handleAiError(err);
    } finally {
      setIsDesigningTemplate(false);
    }
  };

  const handleUpdateTemplateText = (content: string) => {
    const cleanContent = stripTemplateMarkers(content);
    const headings = extractTemplateHeadings(cleanContent);
    const updatedName = getActiveTemplateDisplayName(workspace.templateData);
    setWorkspace((prev) => ({
      ...prev,
      templateData: prev.templateData
        ? {
            ...prev.templateData,
            templateId: buildTemplateId(prev.templateData.source),
            content: cleanContent,
            detectedHeadings: headings,
            updatedAt: Date.now(),
          }
        : {
            templateId: buildTemplateId("upload"),
            content: cleanContent,
            source: "upload",
            detectedHeadings: headings,
            updatedAt: Date.now(),
          },
    }));
    invalidatePipelineOnResourceChange(
      `Đã cập nhật & khóa lại cấu trúc mẫu (${headings.length} đề mục).`,
      updatedName
    );
  };

  const handleDeleteTemplate = () => {
    const removedName = getActiveTemplateDisplayName(workspace.templateData);
    setWorkspace((prev) => ({
      ...prev,
      templateData: null,
    }));
    setPendingGate(null);
    setAgentSteps(buildFreshAgentSteps());
    setLastSyncNotice(
      removedName
        ? `Đã xóa file mẫu "${removedName}" và dọn sạch cache/schema cũ.`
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
      pushToast(
        "success",
        `Đã thêm học phần ${newCourse.code} — ${newCourse.name} (${extracted.clos.length} CLO, ${extracted.chapters.length} chương/bài).`,
        "Thêm học phần thành công"
      );
    } catch (err) {
      handleAiError(err);
      throw err;
    } finally {
      setIsAddingCourse(false);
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

      updateStepStatus("obe_mapper", "running", "Đang ánh xạ PLO–CLO...");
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

      updateStepStatus("knowledge_grounder", "running", "Đang trích xuất giáo trình...");
      const grounding = await runAgent3KnowledgeGrounder({
        lessonTitle: lessonTitle.trim(),
        sourceText: combinedSourceText,
      });
      updateStepStatus(
        "knowledge_grounder",
        "waiting_approval",
        `${grounding.keyConcepts.length} khái niệm`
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
      handleAiError(err);
      setAgentSteps((prev) =>
        prev.map((s) => (s.status === "running" ? { ...s, status: "error" } : s))
      );
    } finally {
      setIsPipelineRunning(false);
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
        `Đang soạn theo ${latestTemplateName}...`
      );
      const builtContent = await runAgent4ContentBuilder({
        templateData: latestTemplate,
        gateData: pendingGate,
      });
      updateStepStatus(
        "content_builder",
        "done",
        `${builtContent.lessonSections.length} mục nội dung`
      );

      updateStepStatus("assessment_builder", "running", `Đang đổ vào slot ${latestTemplateName}...`);
      const assessments = await runAgent5AssessmentBuilder({
        gateData: pendingGate,
        lessonSections: builtContent.lessonSections,
      });
      updateStepStatus(
        "assessment_builder",
        "done",
        `${assessments.mcqQuestions.length} TN · ${assessments.essayQuestions.length} TL`
      );

      updateStepStatus(
        "quality_gate",
        "running",
        `Đang kiểm tra chéo với ${latestTemplateName}...`
      );
      let finalBlocks = builtContent.templateAlignedBlocks;
      let qaAuditNote = `Khớp 100% ${latestTemplateName}`;
      if (
        latestTemplate.source === "upload" &&
        latestTemplate.detectedHeadings &&
        latestTemplate.detectedHeadings.length > 0
      ) {
        const check = verifyTemplateStructureFidelity(
          finalBlocks,
          latestTemplate.detectedHeadings
        );
        if (!check.passed) {
          finalBlocks = enforceTemplateLockOnBlocks(
            finalBlocks,
            latestTemplate.detectedHeadings,
            builtContent.lessonSections
          );
          qaAuditNote = `Đã khóa lại ${latestTemplateName}`;
        }
      }

      const rubric = await runAgent6QualityGateReviewer({
        lessonTitle: pendingGate.lessonTitle,
        mappings: pendingGate.mappings,
        pacing: pendingGate.pacing,
        lessonObjectives: builtContent.lessonObjectives,
        lessonSections: builtContent.lessonSections,
        assessments,
      });

      const now = Date.now();
      const baseMaterial: DigitalMaterial = {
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
        lessonObjectives: builtContent.lessonObjectives,
        lessonSections: builtContent.lessonSections,
        templateAlignedBlocks: finalBlocks,
        usedUploadedTemplate: latestTemplate.source === "upload",
        templateFileName: latestTemplateName,
        references: builtContent.references,
        assessments,
        rubric,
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

      const finalMaterial = await buildMaterialOutputs(baseMaterial, selectedOutputs);

      updateStepStatus(
        "quality_gate",
        "done",
        `${qaAuditNote} · ${rubric.totalScore}/${rubric.maxScore}`
      );

      setWorkspace((prev) => ({
        ...prev,
        materials: [finalMaterial, ...prev.materials],
      }));
      setSelectedMaterialId(finalMaterial.id);
      setCheckedMaterialIds([finalMaterial.id]);
      setActivePreviewTab("docx");
      setPendingGate(null);
    } catch (err) {
      handleAiError(err);
      setAgentSteps((prev) =>
        prev.map((s) => (s.status === "running" ? { ...s, status: "error" } : s))
      );
    } finally {
      setIsPipelineRunning(false);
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
    try {
      const updated = await refineMaterialAndRegradeWithAI({
        material: selectedMaterial,
        refinementPrompt: refinementPrompt.trim(),
      });

      const upgraded: DigitalMaterial = {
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

      const refreshed = await buildMaterialOutputs(upgraded, selectedOutputs);
      updateMaterialInWorkspace(refreshed);
      setRefinementPrompt("");
    } catch (err) {
      handleAiError(err);
    } finally {
      setIsRefining(false);
    }
  };

  const handleGenerateSlidesFor = async (target: DigitalMaterial) => {
    if (isGeneratingSlides) return;
    if (!ensureAuthenticated()) return;

    setErrorMessage(null);
    setIsGeneratingSlides(true);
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
    } catch (err) {
      handleAiError(err);
    } finally {
      setIsGeneratingSlides(false);
    }
  };

  const handleGenerateSlides = async () => {
    if (!selectedMaterial) return;
    await handleGenerateSlidesFor(selectedMaterial);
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
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGeneratingAudio(false);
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
    } catch (err) {
      handleAiError(err);
    } finally {
      setIsGeneratingVideo(false);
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
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRenderingMp4(false);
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
      } else if (mode === "read") {
        const summary = await readSummarizeMaterialsWithAI(checkedMaterials);
        setMaterialActionResult({
          mode: "read",
          materialIds: checkedMaterials.map((m) => m.id),
          prompt: "Tóm tắt nội dung cốt lõi & kịch bản đọc giảng",
          responseText: summary,
          timestamp: Date.now(),
        });
      } else if (mode === "check") {
        const auditReport = await auditMaterialsWithAI(checkedMaterials);
        setMaterialActionResult({
          mode: "check",
          materialIds: checkedMaterials.map((m) => m.id),
          prompt: "Kiểm định chuẩn PLO/CLO, chính tả, công thức và Rubric",
          responseText: auditReport,
          timestamp: Date.now(),
        });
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
      }
    } catch (err) {
      handleAiError(err);
    } finally {
      setIsRunningMaterialAction(false);
    }
  };

  const handleImportBackup = async (file: File) => {
    setErrorMessage(null);
    try {
      const imported = await parseWorkspaceBackupFile(file);
      const nextTemplate = imported.templateData
        ? {
            ...imported.templateData,
            templateId:
              imported.templateData.templateId ||
              buildTemplateId(imported.templateData.source),
          }
        : null;
      setWorkspace({ ...imported, templateData: nextTemplate });
      setSelectedCourseId(imported.courses[0]?.id || "");
      setSelectedMaterialId(imported.materials[0]?.id || null);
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
        <AuthGateScreen
          isGeminiConnected={isGeminiConnected}
          activeModel={activeModel}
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
        isGeminiConnected={isGeminiConnected}
        activeModel={activeModel}
        availableModels={availableModels}
        isLeftPanelOpen={isLeftPanelOpen}
        isRightPanelOpen={isRightPanelOpen}
        onToggleLeftPanel={() => setIsLeftPanelOpen((v) => !v)}
        onToggleRightPanel={() => setIsRightPanelOpen((v) => !v)}
        onSignOut={handleSignOut}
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
            3. Học liệu ({workspace.materials.length})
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
          templateData={workspace.templateData}
          courses={workspace.courses}
          selectedCourseId={selectedCourseId}
          selectedScheduleSessionNumber={selectedScheduleSessionNumber}
          lessonTitle={lessonTitle}
          mainTextbookText={activeMainTextbookText}
          mainTextbookFileName={activeMainTextbookFileName}
          supplementaryDocs={supplementaryDocs}
          lecturerIdeas={lecturerIdeas}
          allowStandardKnowledgeFallback={allowStandardKnowledgeFallback}
          isDesigningTemplate={isDesigningTemplate}
          isAddingCourse={isAddingCourse}
          isPipelineRunning={isPipelineRunning}
          errorMessage={errorMessage}
          onSavePlo={handleSavePlo}
          onUploadTemplate={handleUploadTemplate}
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
            setSupplementaryDocs((prev) => [...prev, ...docs]);
            if (pendingGate) {
              invalidatePipelineOnResourceChange(
                `Đã bổ sung ${docs.length} tài liệu tham khảo — cần chạy lại 6 AI Agents.`
              );
            }
          }}
          onRemoveSupplementaryDoc={(id) => {
            setSupplementaryDocs((prev) => prev.filter((item) => item.id !== id));
            if (pendingGate) {
              invalidatePipelineOnResourceChange(
                "Đã cập nhật danh sách tài liệu tham khảo — cần chạy lại 6 AI Agents."
              );
            }
          }}
          onLecturerIdeasChange={(val) => {
            setLecturerIdeas(val);
            if (pendingGate) {
              setPendingGate(null);
              setLastSyncNotice("Kịch bản giảng viên vừa thay đổi — cần chạy lại 6 AI Agents để đồng bộ.");
            }
          }}
          onToggleStandardKnowledgeFallback={setAllowStandardKnowledgeFallback}
          onLaunchAgents={() => void handleLaunchAgents()}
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
            className="hidden xl:flex w-1.5 shrink-0 bg-transparent hover:bg-[#1E3A8A]/20 border-x border-slate-200/80 items-center justify-center cursor-col-resize select-none group transition-colors"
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
          isGeneratingSlides={isGeneratingSlides}
          isGeneratingVideo={isGeneratingVideo}
          isGeneratingPdfJpg={isGeneratingPdfJpg}
          isGeneratingAudio={isGeneratingAudio}
          isRenderingMp4={isRenderingMp4}
          materialActionResult={materialActionResult}
          isRunningMaterialAction={isRunningMaterialAction}
          errorMessage={null}
          onToggleOutputFormat={handleToggleOutputFormat}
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
            className="hidden xl:flex w-1.5 shrink-0 bg-transparent hover:bg-[#1E3A8A]/20 border-x border-slate-200/80 items-center justify-center cursor-col-resize select-none group transition-colors"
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
