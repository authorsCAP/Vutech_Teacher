export type LecturerRole = "admin" | "lecturer" | "reviewer" | "student";

export interface GoogleLecturerUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  role?: LecturerRole;
  orgUnit?: string;
}

export interface PloItem {
  code: string;
  description: string;
}

export interface PloMatrixData {
  rawText: string;
  ploItems: PloItem[];
  fileName?: string;
  programCode?: string;
  programName?: string;
  managingUnit?: string;
  effectiveYear?: string;
  mappingScale?: "IRM" | "0-3";
  savedAt: number;
}

export interface TemplateSectionGuidance {
  id: string;
  title: string;
  requirement: string;
  example?: string;
}

export interface CustomFormTemplateOverride {
  content: string;
  aiInstructions: string;
  sectionRules: TemplateSectionGuidance[];
  updatedAt: number;
}

export interface VutechTemplateData {
  content: string;
  source: "upload" | "ai";
  fileName?: string;
  /** Mô tả chi tiết & quy tắc bắt buộc để AI hiểu và làm theo khi soạn bài giảng */
  aiInstructions?: string;
  /** Đặc tả từng phần cụ thể trong form mẫu */
  sectionRules?: TemplateSectionGuidance[];
  /** Tùy chỉnh riêng cho từng mẫu trong bộ 9 biểu mẫu chuẩn (key theo TemplateKind) */
  customTemplates?: Record<string, CustomFormTemplateOverride>;
  updatedAt: number;
}

export interface CourseClo {
  code: string;
  description: string;
  bloomLevel: string;
}

export interface CoursePeriodBreakdown {
  theory: number;
  practice: number;
  discussion: number;
  selfStudy: number;
}

export interface CoursePloCloCell {
  cloCode: string;
  ploCode: string;
  level: string; // I, R, M hoặc 1, 2, 3
  note?: string;
  evidence?: string;
  origin?: "manual" | "ai_suggested";
  approved?: boolean;
}

export interface CourseScheduleSession {
  id: string;
  week: number;
  order: number;
  date?: string;
  title: string;
  chapterRef: string;
  theory: number;
  practice: number;
  discussion: number;
  selfStudy?: number;
  cloCodes: string[];
  teachingMethods: string;
  assessmentNotes: string;
}

export interface CourseItem {
  id: string;
  name: string;
  code: string;
  credits: number;
  faculty: string;
  syllabusText: string;
  syllabusFileName?: string;
  clos: CourseClo[];
  chapters: string[];
  periodBreakdown?: CoursePeriodBreakdown;
  minutesPerPeriod?: number;
  ploCloMatrix?: CoursePloCloCell[];
  schedule?: CourseScheduleSession[];
  createdAt: number;
}

export type AgentStepKey =
  | "orchestrator"
  | "obe_mapper"
  | "knowledge_grounder"
  | "content_builder"
  | "assessment_builder"
  | "quality_gate";

export type AgentStepStatus =
  | "idle"
  | "running"
  | "waiting_approval"
  | "done"
  | "error";

export interface AgentStepState {
  key: AgentStepKey;
  stepNumber: number;
  title: string;
  subtitle: string;
  status: AgentStepStatus;
  summary?: string;
}

export interface PloCloMappingRow {
  cloCode: string;
  cloDescription: string;
  ploCodes: string;
  bloomLevel: string;
  contributionNote: string;
}

export interface PacingSegment {
  phase: string;
  durationMinutes: string;
  topic: string;
  pedagogicalActivity: string;
  microVideoBeat: string;
}

export interface GrounderExtract {
  keyConcepts: Array<{ term: string; definition: string }>;
  formulasOrRules: string[];
  practicalExamples: string[];
  sourceHighlights: string;
}

export interface LessonSection {
  heading: string;
  durationMinutes?: string;
  content: string;
  examples?: string;
  keyTakeaways?: string[];
}

export interface McqQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  cloCode: string;
}

export interface EssayQuestion {
  prompt: string;
  gradingGuide: string;
  cloCode: string;
}

export interface LabExerciseItem {
  title: string;
  cloCode: string;
  objective: string;
  steps: string[];
  expectedOutput: string;
  rubric: string;
}

export interface AssessmentRubricRow {
  criterion: string;
  cloCode: string;
  weightPct: number;
  excellent: string;
  good: string;
  pass: string;
  fail: string;
}

export interface LessonAssessments {
  warmupQuestions: string[];
  midLessonQuestions: string[];
  mcqQuestions: McqQuestion[];
  essayQuestions: EssayQuestion[];
  labExercises?: LabExerciseItem[];
  assessmentMatrix?: AssessmentRubricRow[];
}

export interface RubricCriterion {
  name: string;
  score: number;
  maxScore: number;
  comment: string;
}

export interface RubricReport {
  totalScore: number;
  maxScore: number;
  passed: boolean;
  overallVerdict: string;
  criteria: RubricCriterion[];
  actionableRecommendations: string[];
}

export interface SlideItem {
  slideNumber: number;
  title: string;
  bullets: string[];
  visualSuggestion: string;
  speakerNotes: string;
}

export interface VideoSceneItem {
  sceneNumber: number;
  videoModuleTitle: string;
  duration: string;
  stage3C: "Context" | "Content" | "Call to Action";
  onScreenText: string;
  voiceover: string;
  imagePrompt: string;
}

export interface JpgPageAsset {
  pageNumber: number;
  title: string;
  dataUrl: string;
}

export type OutputFormatKey = "docx" | "pptx" | "pdf" | "mp3" | "mp4";

export interface SelectedOutputsConfig {
  docx: boolean;
  pptx: boolean;
  pdf: boolean;
  mp3: boolean;
  mp4: boolean;
}

export interface DigitalMaterial {
  id: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  faculty: string;
  credits: number;
  lessonTitle: string;
  sourceFileName?: string;
  sourceText: string;
  sessionRef?: {
    sessionId: string;
    week: number;
    order: number;
    title: string;
    durationMinutes: number;
  };
  lecturerNote?: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  orchestratorSummary: string;
  mappings: PloCloMappingRow[];
  pacing: PacingSegment[];
  grounding: GrounderExtract;
  lessonObjectives: string[];
  lessonSections: LessonSection[];
  references: string[];
  assessments: LessonAssessments;
  rubric: RubricReport;
  generatedFormats: OutputFormatKey[];
  slides?: SlideItem[];
  videoScenes?: VideoSceneItem[];
  pdfJpgPages?: JpgPageAsset[];
  audioScript?: string;
  audioDataUrl?: string;
  audioMimeType?: string;
  videoDataUrl?: string;
  videoMimeType?: string;
}

export interface PendingPipelineGate {
  course: CourseItem;
  lessonTitle: string;
  sourceFileName?: string;
  sourceText: string;
  sessionRef?: {
    sessionId: string;
    week: number;
    order: number;
    title: string;
    durationMinutes: number;
  };
  lecturerNote?: string;
  orchestratorSummary: string;
  mappings: PloCloMappingRow[];
  pacing: PacingSegment[];
  grounding: GrounderExtract;
  selectedOutputs: SelectedOutputsConfig;
}

export type PreviewFormatTab =
  | "docx"
  | "slides"
  | "practice"
  | "pdf"
  | "audio"
  | "video";

export type CenterWorkspaceTab =
  | "workbench"
  | "templates"
  | "matrix"
  | "schedule";

export type MaterialActionMode = "ask" | "read" | "check" | "edit";

export interface MaterialActionResult {
  mode: MaterialActionMode;
  materialIds: string[];
  prompt: string;
  responseText: string;
  timestamp: number;
}

export interface VutechWorkspaceData {
  ploData: PloMatrixData | null;
  templateData: VutechTemplateData | null;
  courses: CourseItem[];
  materials: DigitalMaterial[];
}

export interface VutechBackupFile {
  schemaVersion: 1;
  exportedAt: string;
  institution: "VUTECH";
  data: VutechWorkspaceData;
}
