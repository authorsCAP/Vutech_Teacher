import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";
import { ApiKeyModal } from "./components/ApiKeyModal";
import { AuthGateScreen } from "./components/AuthGateScreen";
import { TopBar } from "./components/TopBar";
import {
  heuristicExtractCourseFromText,
  heuristicExtractPlosFromText,
} from "./obe/fileParsers";
import { createDefaultReferenceTemplates } from "./obe/storage";
import {
  clearLocalLecturerSession,
  getStoredLocalLecturer,
  signInAsLocalLecturer,
} from "./services/authService";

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
  setStoredActiveModel,
} from "./services/geminiService";
import type {
  AgentStepKey,
  AgentStepState,
  AgentStepStatus,
  CenterWorkspaceTab,
  CourseItem,
  CoursePeriodBreakdown,
  CourseScheduleSession,
  DigitalMaterial,
  GoogleLecturerUser,
  LecturerRole,
  MaterialActionMode,
  MaterialActionResult,
  OutputFormatKey,
  PendingPipelineGate,
  PreviewFormatTab,
  SelectedOutputsConfig,
  VutechTemplateData,
  VutechWorkspaceData,
} from "./types/vutech";
import {
  exportClassicAssessmentBankXlsx,
  exportClassicCourseMatrixXlsx,
  exportClassicCourseScheduleXlsx,
  exportClassicFullPackageZip,
  exportLessonToDocx,
  exportSlidesToPptx,
  exportVideoScriptToText,
} from "./utils/exporters";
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
  downloadWorkspaceBackup,
  loadWorkspaceData,
  parseWorkspaceBackupFile,
  saveWorkspaceData,
} from "./utils/storage";
import { isTestDeploymentSite } from "./utils/envBadge";

const INITIAL_AGENT_STEPS: AgentStepState[] = [
  {
    key: "orchestrator",
    stepNumber: 1,
    title: "Orchestrator",
    subtitle: "Kiểm tra dữ liệu 3 tầng",
    status: "idle",
  },
  {
    key: "obe_mapper",
    stepNumber: 2,
    title: "OBE Mapper",
    subtitle: "Ánh xạ PLO–CLO–Bloom",
    status: "idle",
  },
  {
    key: "knowledge_grounder",
    stepNumber: 3,
    title: "Knowledge Grounder",
    subtitle: "Trích xuất nguồn",
    status: "idle",
  },
  {
    key: "content_builder",
    stepNumber: 4,
    title: "Content Builder",
    subtitle: "Soạn bài chuẩn VUTECH",
    status: "idle",
  },
  {
    key: "assessment_builder",
    stepNumber: 5,
    title: "Assessment Builder",
    subtitle: "Câu hỏi đầu/giữa/cuối",
    status: "idle",
  },
  {
    key: "quality_gate",
    stepNumber: 6,
    title: "Quality Gate",
    subtitle: "Thẩm định 28 điểm",
    status: "idle",
  },
];

const DEFAULT_SELECTED_OUTPUTS: SelectedOutputsConfig = {
  docx: true,
  pptx: true,
  pdf: true,
  mp3: false,
  mp4: false,
};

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
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [sourceFileName, setSourceFileName] = useState<string | undefined>();
  const [lecturerNote, setLecturerNote] = useState("");
  const [requestedTier, setRequestedTier] = useState<{
    tier: 1 | 2 | 3;
    nonce: number;
  } | null>(null);
  const [centerTab, setCenterTab] = useState<CenterWorkspaceTab>("workbench");

  const [selectedOutputs, setSelectedOutputs] =
    useState<SelectedOutputsConfig>(DEFAULT_SELECTED_OUTPUTS);

  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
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

  const [infoMessage, setInfoMessage] = useState<string | null>(null);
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

  useEffect(() => {
    if (isTestDeploymentSite() && !document.title.endsWith("[TEST]")) {
      document.title = `${document.title} [TEST]`;
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceData().then((loaded) => {
      setWorkspace(loaded);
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

  const handleNotify = (message: string, isError = false) => {
    if (isError) {
      setInfoMessage(null);
      setErrorMessage(message);
    } else {
      setErrorMessage(null);
      setInfoMessage(message);
    }
  };

  const handleSignOut = () => {
    clearLocalLecturerSession();
    setCurrentUser(null);
  };

  const centerWorkbenchRef = useRef<HTMLDivElement | null>(null);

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
      const slides = await generateSlidesWithAI(mat, workspace.templateData);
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
    setErrorMessage(null);
    const hasAi =
      isValidApiKeyFormat(getStoredPersonalApiKey()) &&
      Boolean(getStoredActiveModel());
    try {
      let ploItems = hasAi
        ? await parsePloItemsWithAI(rawText)
        : heuristicExtractPlosFromText(rawText, fileName).map((p) => ({
            code: p.code,
            description: p.description,
          }));
      if (ploItems.length === 0) {
        ploItems = heuristicExtractPlosFromText(rawText, fileName).map((p) => ({
          code: p.code,
          description: p.description,
        }));
      }
      setWorkspace((prev) => ({
        ...prev,
        ploData: {
          ...prev.ploData,
          rawText,
          ploItems,
          fileName,
          mappingScale: prev.ploData?.mappingScale || "IRM",
          savedAt: Date.now(),
        },
      }));
      handleNotify(
        `Đã lưu Mẫu 3 với ${ploItems.length} PLO (${hasAi ? "trích xuất AI" : "trích xuất tự động"}).`
      );
    } catch (err) {
      handleAiError(err);
    }
  };

  const handleUploadTemplate = (content: string, fileName?: string) => {
    setWorkspace((prev) => ({
      ...prev,
      templateData: {
        ...prev.templateData,
        content,
        source: "upload",
        fileName,
        updatedAt: Date.now(),
      },
    }));
  };

  const handleDesignTemplateWithAI = async () => {
    if (!ensureAuthenticated()) return;
    setErrorMessage(null);
    setIsDesigningTemplate(true);
    try {
      const content = await designVutechTemplateWithAI();
      setWorkspace((prev) => ({
        ...prev,
        templateData: {
          ...prev.templateData,
          content,
          source: "ai",
          updatedAt: Date.now(),
        },
      }));
    } catch (err) {
      handleAiError(err);
    } finally {
      setIsDesigningTemplate(false);
    }
  };

  const handleUpdateTemplateText = (content: string) => {
    setWorkspace((prev) => ({
      ...prev,
      templateData: prev.templateData
        ? { ...prev.templateData, content, updatedAt: Date.now() }
        : { content, source: "upload", updatedAt: Date.now() },
    }));
  };

  const handleUpdateTemplateInstructions = (aiInstructions: string) => {
    const defaultLp = createDefaultReferenceTemplates("vutech").find(
      (t) => t.kind === "lesson_plan"
    );
    setWorkspace((prev) => ({
      ...prev,
      templateData: prev.templateData
        ? { ...prev.templateData, aiInstructions, updatedAt: Date.now() }
        : {
            content: defaultLp?.content || "",
            source: "upload",
            aiInstructions,
            sectionRules: defaultLp?.sectionRules || [],
            updatedAt: Date.now(),
          },
    }));
  };

  const handleSaveTemplateData = (next: VutechTemplateData) => {
    setWorkspace((prev) => ({
      ...prev,
      templateData: next,
    }));
  };

  const handleUpdateCourse = (updated: CourseItem) => {
    setWorkspace((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.id === updated.id ? updated : c)),
    }));
  };

  const handleUpdatePloScale = (scale: "IRM" | "0-3") => {
    setWorkspace((prev) =>
      prev.ploData
        ? { ...prev, ploData: { ...prev.ploData, mappingScale: scale } }
        : prev
    );
  };

  const handleAddCourse = async (payload: {
    id?: string;
    name: string;
    code: string;
    credits: number;
    faculty: string;
    syllabusText: string;
    syllabusFileName?: string;
    periodBreakdown?: CoursePeriodBreakdown;
  }) => {
    setErrorMessage(null);
    setIsAddingCourse(true);
    const hasAi =
      isValidApiKeyFormat(getStoredPersonalApiKey()) &&
      Boolean(getStoredActiveModel());
    try {
      let extracted: {
        clos: CourseItem["clos"];
        chapters: string[];
        periodBreakdown?: CoursePeriodBreakdown;
      };
      if (hasAi) {
        extracted = await extractCourseSyllabusWithAI({
          courseName: payload.name,
          courseCode: payload.code,
          syllabusText: payload.syllabusText,
        });
      } else {
        const local = heuristicExtractCourseFromText(
          payload.syllabusText,
          payload.syllabusFileName
        );
        extracted = {
          clos: local.clos.map((c) => ({
            code: c.code,
            description: c.description,
            bloomLevel: c.bloomLevel || "Vận dụng",
          })),
          chapters: local.chapters,
          periodBreakdown: payload.periodBreakdown,
        };
      }

      const finalPeriods = payload.periodBreakdown || extracted.periodBreakdown;

      if (payload.id) {
        setWorkspace((prev) => ({
          ...prev,
          courses: prev.courses.map((c) =>
            c.id === payload.id
              ? {
                  ...c,
                  name: payload.name,
                  code: payload.code,
                  credits: payload.credits,
                  faculty: payload.faculty,
                  syllabusText: payload.syllabusText,
                  syllabusFileName: payload.syllabusFileName,
                  clos: extracted.clos.length > 0 ? extracted.clos : c.clos,
                  chapters:
                    extracted.chapters.length > 0 ? extracted.chapters : c.chapters,
                  periodBreakdown: finalPeriods || c.periodBreakdown,
                }
              : c
          ),
        }));
        setSelectedCourseId(payload.id);
        handleNotify(`Đã cập nhật học phần ${payload.code} (${extracted.clos.length} CLO).`);
        return;
      }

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
        periodBreakdown: finalPeriods,
        minutesPerPeriod: 50,
        ploCloMatrix: [],
        schedule: [],
        createdAt: Date.now(),
      };

      setWorkspace((prev) => ({
        ...prev,
        courses: [newCourse, ...prev.courses],
      }));
      setSelectedCourseId(newCourse.id);
      handleNotify(
        `Đã lưu học phần ${newCourse.code} (${newCourse.clos.length} CLO, ${newCourse.chapters.length} chương).`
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

  const handleLaunchAgents = async () => {
    if (isPipelineRunning) return;
    if (!ensureAuthenticated()) return;
    setErrorMessage(null);

    if (!workspace.ploData) {
      setErrorMessage(
        "Tầng 1 chưa có Chuẩn đầu ra PLO (Mẫu 3). Thầy/Cô vui lòng nạp Mẫu 3 trước khi chạy AI Agents."
      );
      setRequestedTier({ tier: 1, nonce: Date.now() });
      return;
    }
    const effectiveTemplate: VutechTemplateData =
      workspace.templateData ||
      (() => {
        const defLp = createDefaultReferenceTemplates("vutech").find(
          (t) => t.kind === "lesson_plan"
        );
        return {
          content: defLp?.content || "",
          source: "upload",
          aiInstructions: defLp?.aiInstructions || "",
          sectionRules: defLp?.sectionRules || [],
          updatedAt: Date.now(),
        };
      })();
    if (!workspace.templateData) {
      setWorkspace((prev) => ({ ...prev, templateData: effectiveTemplate }));
    }
    const course = workspace.courses.find((c) => c.id === selectedCourseId);
    if (!course) {
      setErrorMessage(
        "Tầng 2 chưa chọn Học phần giảng dạy (Mẫu 4). Thầy/Cô vui lòng chọn hoặc thêm môn học mới."
      );
      setRequestedTier({ tier: 2, nonce: Date.now() });
      return;
    }
    if (!lessonTitle.trim() || !sourceText.trim()) {
      setErrorMessage(
        "Tầng 3: Thầy/Cô vui lòng nhập Tên bài/chương cần soạn và nạp Tài liệu nguồn bài giảng."
      );
      return;
    }

    const activeSession = course.schedule?.find((s) => s.id === selectedSessionId);
    const sessionRef = activeSession
      ? {
          sessionId: activeSession.id,
          week: activeSession.week,
          order: activeSession.order,
          title: activeSession.title,
          durationMinutes:
            (activeSession.theory +
              activeSession.practice +
              activeSession.discussion) *
            (course.minutesPerPeriod || 50),
        }
      : undefined;

    setCenterTab("workbench");
    setAgentSteps(INITIAL_AGENT_STEPS);
    setPendingGate(null);
    setIsPipelineRunning(true);
    setTimeout(() => {
      centerWorkbenchRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 60);

    try {
      updateStepStatus("orchestrator", "running", "Đang kiểm tra 3 tầng...");
      const orchestratorSummary = await runAgent1Orchestrator({
        ploData: workspace.ploData,
        templateData: effectiveTemplate,
        course,
        lessonTitle: lessonTitle.trim(),
        sourceText: sourceText.trim(),
        sessionRef,
      });
      updateStepStatus("orchestrator", "done", "Đã đồng bộ 3 tầng");

      updateStepStatus("obe_mapper", "running", "Đang ánh xạ PLO–CLO...");
      const obeResult = await runAgent2ObeMapper({
        ploData: workspace.ploData,
        course,
        lessonTitle: lessonTitle.trim(),
        sourceText: sourceText.trim(),
        sessionRef,
        targetCloCodes: activeSession?.cloCodes,
      });
      updateStepStatus(
        "obe_mapper",
        "waiting_approval",
        `${obeResult.mappings.length} CLO · ${obeResult.pacing.length} nhịp`
      );

      updateStepStatus("knowledge_grounder", "running", "Đang trích xuất giáo trình...");
      const grounding = await runAgent3KnowledgeGrounder({
        lessonTitle: lessonTitle.trim(),
        sourceText: sourceText.trim(),
      });
      updateStepStatus(
        "knowledge_grounder",
        "waiting_approval",
        `${grounding.keyConcepts.length} khái niệm`
      );

      setPendingGate({
        course,
        lessonTitle: lessonTitle.trim(),
        sourceFileName,
        sourceText: sourceText.trim(),
        sessionRef,
        lecturerNote: lecturerNote.trim() || undefined,
        orchestratorSummary,
        mappings: obeResult.mappings,
        pacing: obeResult.pacing,
        grounding,
        selectedOutputs,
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

    try {
      updateStepStatus("content_builder", "running", "Đang soạn theo Mẫu VUTECH...");
      const builtContent = await runAgent4ContentBuilder({
        templateData: workspace.templateData,
        gateData: pendingGate,
      });
      updateStepStatus(
        "content_builder",
        "done",
        `${builtContent.lessonSections.length} mục nội dung`
      );

      updateStepStatus("assessment_builder", "running", "Đang tạo lượng giá, thực hành & Rubric...");
      const assessments = await runAgent5AssessmentBuilder({
        gateData: pendingGate,
        lessonSections: builtContent.lessonSections,
        templateData: workspace.templateData,
      });
      updateStepStatus(
        "assessment_builder",
        "done",
        `${assessments.mcqQuestions.length} TN · ${assessments.essayQuestions.length} TL · ${assessments.labExercises?.length || 0} Lab`
      );

      updateStepStatus("quality_gate", "running", "Đang chấm Rubric & xuất tệp...");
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
        sessionRef: pendingGate.sessionRef,
        lecturerNote: pendingGate.lecturerNote,
        version: 1,
        createdAt: now,
        updatedAt: now,
        orchestratorSummary: pendingGate.orchestratorSummary,
        mappings: pendingGate.mappings,
        pacing: pendingGate.pacing,
        grounding: pendingGate.grounding,
        lessonObjectives: builtContent.lessonObjectives,
        lessonSections: builtContent.lessonSections,
        references: builtContent.references,
        assessments,
        rubric,
        generatedFormats: ["docx"],
      };

      const finalMaterial = await buildMaterialOutputs(baseMaterial, selectedOutputs);

      updateStepStatus(
        "quality_gate",
        "done",
        `${rubric.totalScore}/${rubric.maxScore} (${finalMaterial.generatedFormats.length} định dạng)`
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
        templateData: workspace.templateData,
      });

      const upgraded: DigitalMaterial = {
        ...selectedMaterial,
        lessonObjectives: updated.lessonObjectives,
        lessonSections: updated.lessonSections,
        assessments: updated.assessments,
        references: updated.references,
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

  const handleGenerateSlides = async () => {
    if (!selectedMaterial || isGeneratingSlides) return;
    if (!ensureAuthenticated()) return;

    setErrorMessage(null);
    setIsGeneratingSlides(true);
    try {
      const slides = await generateSlidesWithAI(
        selectedMaterial,
        workspace.templateData
      );
      updateMaterialInWorkspace({
        ...selectedMaterial,
        slides,
        generatedFormats: ensureFormatFlag(selectedMaterial.generatedFormats, "pptx"),
        updatedAt: Date.now(),
      });
      setActivePreviewTab("slides");
    } catch (err) {
      handleAiError(err);
    } finally {
      setIsGeneratingSlides(false);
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
    void exportJpgPagesToPdf(mat, pages).catch((err) => {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    });
  };

  const handleGenerateAudio = async () => {
    if (!selectedMaterial || isGeneratingAudio) return;
    setErrorMessage(null);
    setIsGeneratingAudio(true);
    try {
      const audio = await synthesizeLessonAudio(
        selectedMaterial,
        getStoredPersonalApiKey()
      );
      updateMaterialInWorkspace({
        ...selectedMaterial,
        audioScript: audio.audioScript,
        audioDataUrl: audio.audioDataUrl,
        audioMimeType: audio.audioMimeType,
        generatedFormats: ensureFormatFlag(selectedMaterial.generatedFormats, "mp3"),
        updatedAt: Date.now(),
      });
      setActivePreviewTab("audio");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const handleGenerateVideo = async () => {
    if (!selectedMaterial || isGeneratingVideo) return;
    if (!ensureAuthenticated()) return;

    setErrorMessage(null);
    setIsGeneratingVideo(true);
    try {
      const videoScenes = await generateVideoScenesWithAI(selectedMaterial);
      updateMaterialInWorkspace({
        ...selectedMaterial,
        videoScenes,
        updatedAt: Date.now(),
      });
      setActivePreviewTab("video");
    } catch (err) {
      handleAiError(err);
    } finally {
      setIsGeneratingVideo(false);
    }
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
            templateData: workspace.templateData,
          });
          const upgraded: DigitalMaterial = {
            ...mat,
            lessonObjectives: updated.lessonObjectives,
            lessonSections: updated.lessonSections,
            assessments: updated.assessments,
            references: updated.references,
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
      setWorkspace(imported);
      setSelectedCourseId(imported.courses[0]?.id || "");
      setSelectedMaterialId(imported.materials[0]?.id || null);
      setCheckedMaterialIds([]);
      setPendingGate(null);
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

  const selectedCourse =
    workspace.courses.find((c) => c.id === selectedCourseId) || null;

  const handleStartLessonForSession = (session: CourseScheduleSession) => {
    setSelectedSessionId(session.id);
    setLessonTitle(session.title);
    setCenterTab("workbench");
    setRequestedTier({ tier: 3, nonce: Date.now() });
    handleNotify(
      `Đã chọn Buổi ${session.order} (Tuần ${session.week}). Hãy nạp giáo trình nguồn ở Tầng 3 và bấm Khởi chạy 6 AI Agents.`
    );
  };

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-slate-50 text-slate-900 lg:overflow-hidden">
      <TopBar
        currentUser={currentUser}
        isGeminiConnected={isGeminiConnected}
        activeModel={activeModel}
        availableModels={availableModels}
        onSignOut={handleSignOut}
        onOpenAuthModal={() => setIsApiKeyModalOpen(true)}
        onSelectModel={(model) => {
          setStoredActiveModel(model);
          setActiveModel(model);
        }}
        onExportBackup={() => downloadWorkspaceBackup(workspace)}
        onImportBackup={(f) => void handleImportBackup(f)}
      />

      {infoMessage && (
        <div
          role="status"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-40 w-[min(92vw,680px)] shadow-lg rounded-xl bg-emerald-50 border border-emerald-300 px-4 py-3 flex items-start justify-between gap-3 text-xs text-emerald-900"
        >
          <div className="flex items-start gap-2.5 leading-relaxed">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{infoMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setInfoMessage(null)}
            aria-label="Đóng thông báo"
            className="text-emerald-600 hover:text-emerald-900 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-40 w-[min(92vw,680px)] shadow-lg rounded-xl bg-red-50 border border-red-300 px-4 py-3 flex items-start justify-between gap-3 text-xs text-red-800"
        >
          <div className="flex items-start gap-2.5 leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Đóng thông báo lỗi"
            className="text-red-500 hover:text-red-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center gap-2 text-sm font-semibold text-[#1E3A8A]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Đang tải không gian soạn bài giảng VUTECH...</span>
          </div>
        }
      >
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <LeftResourcePanel
            ploData={workspace.ploData}
            templateData={workspace.templateData}
            courses={workspace.courses}
            selectedCourseId={selectedCourseId}
            selectedSessionId={selectedSessionId}
            lessonTitle={lessonTitle}
            sourceText={sourceText}
            sourceFileName={sourceFileName}
            lecturerNote={lecturerNote}
            requestedTier={requestedTier}
            isDesigningTemplate={isDesigningTemplate}
            isAddingCourse={isAddingCourse}
            isPipelineRunning={isPipelineRunning}
            onSavePlo={handleSavePlo}
            onUploadTemplate={handleUploadTemplate}
            onDesignTemplateWithAI={handleDesignTemplateWithAI}
            onUpdateTemplateText={handleUpdateTemplateText}
            onUpdateTemplateInstructions={handleUpdateTemplateInstructions}
            onAddCourse={handleAddCourse}
            onDeleteCourse={handleDeleteCourse}
            onSelectCourseId={(id) => {
              setSelectedCourseId(id);
              setSelectedSessionId("");
            }}
            onSelectSessionId={setSelectedSessionId}
            onLessonTitleChange={setLessonTitle}
            onSourceChange={(text, fName) => {
              setSourceText(text);
              setSourceFileName(fName);
            }}
            onLecturerNoteChange={setLecturerNote}
            onOpenCenterTab={setCenterTab}
            onLaunchAgents={() => void handleLaunchAgents()}
            onNotifyError={(msg) => setErrorMessage(msg)}
          />

          <div ref={centerWorkbenchRef} className="flex-1 min-w-0 flex flex-col">
            <CenterWorkbench
              isGeminiConnected={isGeminiConnected}
              centerTab={centerTab}
              ploData={workspace.ploData}
              templateData={workspace.templateData}
              selectedCourse={selectedCourse}
              allMaterials={workspace.materials}
              hasSourceText={Boolean(sourceText.trim())}
              agentSteps={agentSteps}
              isPipelineRunning={isPipelineRunning}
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
              onChangeCenterTab={setCenterTab}
              onFocusLeftTier={(tier) =>
                setRequestedTier({ tier, nonce: Date.now() })
              }
              onSaveTemplateData={handleSaveTemplateData}
              onUpdateCourse={handleUpdateCourse}
              onUpdatePloScale={handleUpdatePloScale}
              onStartLessonForSession={handleStartLessonForSession}
              onDownloadAssessmentXlsx={(mat, aud) =>
                exportClassicAssessmentBankXlsx(mat, aud)
              }
              onNotify={handleNotify}
              onToggleOutputFormat={handleToggleOutputFormat}
              onOpenAuthModal={() => setIsApiKeyModalOpen(true)}
              onUpdateGateMappings={(mappings) =>
                setPendingGate((prev) => (prev ? { ...prev, mappings } : null))
              }
              onUpdateGatePacing={(pacing) =>
                setPendingGate((prev) => (prev ? { ...prev, pacing } : null))
              }
              onApproveGate={() => void handleApproveGate()}
              onCancelGate={() => {
                setPendingGate(null);
                setAgentSteps(INITIAL_AGENT_STEPS);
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
            />
          </div>

          <RightMaterialsPanel
            materials={workspace.materials}
            selectedMaterialId={selectedMaterialId}
            checkedMaterialIds={checkedMaterialIds}
            isRunningMaterialAction={isRunningMaterialAction}
            isGeneratingSlides={isGeneratingSlides}
            isGeneratingVideo={isGeneratingVideo}
            isGeneratingPdfJpg={isGeneratingPdfJpg}
            isGeneratingAudio={isGeneratingAudio}
            isRenderingMp4={isRenderingMp4}
            onSelectMaterial={(id) => {
              setSelectedMaterialId(id);
              setCenterTab("workbench");
              setPendingGate(null);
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
            }}
            onPreviewFormat={(tab) => {
              setCenterTab("workbench");
              setActivePreviewTab(tab);
            }}
            onDownloadDocx={(mat, aud) => exportLessonToDocx(mat, aud)}
            onDownloadMatrixXlsx={
              selectedCourse
                ? () => exportClassicCourseMatrixXlsx(selectedCourse, workspace.ploData)
                : undefined
            }
            onDownloadScheduleXlsx={
              selectedCourse
                ? () => exportClassicCourseScheduleXlsx(selectedCourse)
                : undefined
            }
            onDownloadAssessmentXlsx={(mat) =>
              exportClassicAssessmentBankXlsx(mat, "teacher")
            }
            onDownloadFullZip={(mat) =>
              exportClassicFullPackageZip({
                material: mat,
                course:
                  workspace.courses.find((c) => c.id === mat.courseId) ||
                  selectedCourse,
                ploData: workspace.ploData,
              })
            }
            onGenerateSlides={handleGenerateSlides}
            onDownloadPptx={async (mat) => {
              if (mat.slides && mat.slides.length > 0) {
                await exportSlidesToPptx(mat, mat.slides);
              }
            }}
            onGeneratePdfJpg={handleGeneratePdfJpg}
            onDownloadPdf={handleDownloadPdf}
            onGenerateAudio={handleGenerateAudio}
            onDownloadAudio={downloadAudioFile}
            onGenerateVideo={handleGenerateVideo}
            onRenderMp4={handleRenderMp4}
            onDownloadMp4={downloadVideoFile}
            onDownloadVideoScript={(mat) => {
              if (mat.videoScenes && mat.videoScenes.length > 0) {
                exportVideoScriptToText(mat, mat.videoScenes);
              }
            }}
          />
        </div>
      </Suspense>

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
