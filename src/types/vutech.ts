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
  id?: string;
  label?: string;
  rawText: string;
  ploItems: PloItem[];
  fileName?: string;
  savedAt: number;
}

export interface TemplatePlaceholderSlot {
  slotId: string;
  rawMarker: string;
  hintText: string;
  sectionHeading?: string;
  surroundingContext: string;
  inTable?: boolean;
  occurrenceIndex: number;
}

export interface VutechTemplateData {
  templateId?: string;
  label?: string;
  content: string;
  source: "upload" | "ai";
  fileName?: string;
  originalDocxBase64?: string;
  detectedHeadings?: string[];
  detectedPlaceholders?: TemplatePlaceholderSlot[];
  updatedAt: number;
}

export interface CourseClo {
  code: string;
  description: string;
  bloomLevel: string;
}

export interface SupplementaryMaterialItem {
  id: string;
  fileName: string;
  text: string;
  addedAt: number;
}

export type ScheduleDayOfWeek = 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type CourseScheduleType = "theory" | "practice";

export type PracticeSessionSlot = "morning" | "afternoon" | "evening";

export type ScheduleTemplateFieldRole =
  | "order"
  | "week"
  | "date"
  | "day"
  | "periods"
  | "periodCount"
  | "duration"
  | "room"
  | "lecturer"
  | "content"
  | "notes"
  | "none";

export interface ScheduleTemplateData {
  fileName: string;
  fileType: "docx" | "xlsx" | "csv" | "txt";
  originalFileBase64?: string;
  sheetName?: string;
  headerRowIndex?: number;
  tableIndex?: number;
  preambleLines: string[];
  columns: string[];
  columnRoles: ScheduleTemplateFieldRole[];
  uploadedAt: number;
}

export interface ExcludedHolidayInfo {
  solarDate: string; // DD/MM/YYYY
  lunarDate: string; // DD/MM ÂL
  name: string;
  matchedClassDay: boolean;
  pushedToDate?: string;
}

export interface ScheduleRow {
  sessionNumber: number; // 0 for section/chapter header rows
  isSectionHeader?: boolean; // true = Chương / Mục lớn (hours = sum of children, not double-counted)
  date: string; // DD/MM/YYYY (or comma/semicolon-separated dates for multi-session lesson)
  dayLabel: string;
  periods: string;
  periodCount: number;
  durationHours?: number; // Exact lesson hours from syllabus "Tổng số" column (or sum of children for header rows)
  sessionSlotLabel?: string; // "Sáng" | "Chiều" | "Tối" (for practice)
  durationMinutes?: number; // practice = durationHours * 60, theory = periodCount * 50
  room: string;
  lecturer: string;
  lessonContent: string;
  cells: string[]; // EXACT same length and order as template.columns
}

export interface SyllabusLessonItem {
  id: string;
  title: string;
  isSectionHeader: boolean; // true = Chương / Mục lớn (tổng giờ = cộng các bài con)
  parentHeaderTitle?: string;
  totalHours?: number; // Cột "Tổng số" của từng bài học
}

export interface CourseSchedule {
  scheduleType?: CourseScheduleType; // undefined => legacy "theory"
  template: ScheduleTemplateData;
  startDate: string; // DD/MM/YYYY
  endDate: string; // DD/MM/YYYY
  dayOfWeek: ScheduleDayOfWeek; // primary weekday (kept for legacy compatibility)
  daysOfWeek?: ScheduleDayOfWeek[]; // fixed weekdays (theory) or allowed weekdays (practice)
  practiceSessionSlots?: PracticeSessionSlot[]; // selected morning/afternoon/evening for practice
  plannedWeeks?: number; // helper weeks count (e.g. 15 for theory)
  periods: string;
  room: string;
  lecturer: string;
  rows: ScheduleRow[];
  totalCourseSessions: number; // Count of actual lessons (EXCLUDING section/chapter headers)
  scheduledCount: number; // Count of scheduled actual lessons (EXCLUDING section/chapter headers)
  totalPeriodsScheduled?: number;
  totalHoursScheduled?: number; // Sum of individual lesson hours ONLY (never double-counting headers)
  totalHoursFromSyllabus?: number; // Sum of all lesson hours in syllabus (Tổng số)
  excludedHolidays: ExcludedHolidayInfo[];
  shortageCount: number;
  warningMessage?: string;
  createdAt: number;
  updatedAt: number;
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
  syllabusLessons?: SyllabusLessonItem[];
  mainTextbookText?: string;
  mainTextbookFileName?: string;
  mainTextbookSavedAt?: number;
  schedule?: CourseSchedule;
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

export interface KnowledgeBlockItem {
  kbId: string;
  term: string;
  coreMessage: string;
  definition: string;
  sourceAnchor?: string;
}

export interface GrounderExtract {
  learnerProfile?: string;
  cognitiveBarriers?: string[];
  knowledgeBlocks?: KnowledgeBlockItem[];
  keyConcepts: Array<{ term: string; definition: string }>;
  formulasOrRules: string[];
  practicalExamples: string[];
  sourceHighlights: string;
}

export interface LessonSection {
  sectionType?: "warmup" | "main" | "activity" | "summary";
  heading: string;
  durationMinutes?: string;
  contextHook?: string;
  content: string;
  callToAction?: string;
  examples?: string;
  keyTakeaways?: string[];
  slideContent?: string;
  speakerNotes?: string;
  sourceReference?: string;
}

export interface TemplateAlignedBlock {
  heading: string;
  blockType: "header" | "info" | "section" | "table" | "assessment" | "references";
  paragraphs: string[];
  tableHeaders?: string[];
  tableRows?: string[][];
}

export interface McqQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  optionFeedback?: string[];
  cloCode: string;
  bloomLevel?: string;
}

export interface EssayQuestion {
  prompt: string;
  gradingGuide: string;
  cloCode: string;
  bloomLevel?: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  cloCode?: string;
  hint?: string;
}

export interface LessonAssessments {
  warmupQuestions: string[];
  midLessonQuestions: string[];
  mcqQuestions: McqQuestion[];
  essayQuestions: EssayQuestion[];
  flashcards?: FlashcardItem[];
  masteryThresholdPercent?: number;
}

export type Gate3RuleId =
  | "hook_first"
  | "recap_last"
  | "segment_limit"
  | "three_c_complete"
  | "clo_full_coverage"
  | "bloom_alignment"
  | "source_traceability_clean"
  | "deep_fulltext_examples"
  | "flashcards_minimum"
  | "assessment_pack_ready"
  | "pacing_duration_sync"
  | "template_and_slide_discipline";

export interface Gate3RuleResult {
  id: Gate3RuleId;
  order: number;
  title: string;
  passed: boolean;
  severity: "blocking" | "warning";
  ownerAgent: "agent4" | "agent5" | "both";
  detail: string;
  recommendation?: string;
}

export interface Gate3ValidationReport {
  passed: boolean;
  passedCount: number;
  totalRules: number;
  blockingFailCount: number;
  rules: Gate3RuleResult[];
  checkedAt: number;
}

export interface QualityLoopRunLog {
  runIndex: number;
  gate3PassedCount: number;
  gate3TotalRules: number;
  rubricScore: number;
  rubricMax: number;
  minCriterionScore: number;
  passed: boolean;
  repairedTargets: Array<"agent4" | "agent5">;
  summary: string;
  createdAt: number;
}

export interface QualityLoopConfig {
  targetRubricScore: 21 | 24;
  maxAutoLoops: 0 | 1 | 2 | 3;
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

export type SlideLayoutType =
  | "section_hero"
  | "split_cards"
  | "process_flow"
  | "comparison_grid"
  | "kpi_highlights"
  | "worked_example"
  | "table_matrix"
  | "chart_visual"
  | "diagram_showcase"
  | "quiz_interactive"
  | "summary_takeaways";

export type SlideThemeKey = "vutech_navy" | "modern_teal" | "editorial_light";

export type ClaudeSlideModel =
  | "claude-haiku-4-5-20251001"
  | "claude-sonnet-4-6"
  | "claude-sonnet-4-5-20250929";

export interface SlideDiagramNode {
  step?: string;
  title: string;
  detail: string;
}

export interface SlideComparisonData {
  leftTitle: string;
  leftPoints: string[];
  rightTitle: string;
  rightPoints: string[];
}

export interface SlideHighlightStat {
  value: string;
  label: string;
  caption?: string;
}

export interface SlideTableData {
  headers: string[];
  rows: string[][];
  caption?: string;
}

export interface SlideChartData {
  chartType: "bar" | "line" | "pie";
  title?: string;
  unit?: string;
  seriesName?: string;
  labels: string[];
  values: number[];
}

export interface SlideItem {
  slideNumber: number;
  title: string;
  subtitle?: string;
  layout?: SlideLayoutType;
  cloTag?: string;
  keyMessage?: string;
  bullets: string[];
  diagramNodes?: SlideDiagramNode[];
  comparison?: SlideComparisonData;
  highlightStats?: SlideHighlightStat[];
  tableData?: SlideTableData;
  chartData?: SlideChartData;
  svgDiagram?: string;
  imageDataUrl?: string;
  imageCaption?: string;
  imagePlacement?: "left" | "right" | "full";
  codeOrFormula?: string;
  quizOptions?: string[];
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

export type LessonReviewStatus = "Draft" | "In Review" | "Approved";

export type LessonRefineScope = "full_lesson" | "specific_section" | "selected_text";

export interface LessonDiffEntry {
  blockId: string;
  blockLabel: string;
  before: string;
  after: string;
}

export interface LessonVersionSnapshot {
  versionLabel: string;
  savedAt: number;
  status: LessonReviewStatus;
  scope: LessonRefineScope;
  summary: string;
  lessonTitle: string;
  lessonObjectives: string[];
  lessonSections: LessonSection[];
  references: string[];
  diffs?: LessonDiffEntry[];
}

export interface LessonAuditChecklistItem {
  id:
    | "source_grounding"
    | "duration_alignment"
    | "pedagogical_logic"
    | "template_fidelity"
    | "weaknesses";
  title: string;
  status: "Đạt" | "Cần rà soát" | "Chưa đạt";
  finding: string;
  recommendation: string;
}

export interface LessonAuditQuickFix {
  label: string;
  targetBlockId?: string;
  suggestedPrompt: string;
}

export interface LessonAuditReport {
  overallStatus: "Đạt chuẩn xuất bản" | "Cần chỉnh sửa nhẹ" | "Cần hiệu đính trước khi duyệt";
  totalEstimatedMinutes: number;
  expectedMinutes: number;
  items: LessonAuditChecklistItem[];
  quickFixes: LessonAuditQuickFix[];
  checkedAt: number;
}

export interface LessonScopedEditResult {
  scope: LessonRefineScope;
  targetBlockId?: string;
  targetBlockLabel: string;
  suggestedVersionLabel: string;
  summary: string;
  diffs: LessonDiffEntry[];
  updatedMaterial: DigitalMaterial;
}

export type ArtifactFormatKey = "docx" | "pptx" | "mp3" | "mp4";

export interface ApprovedArtifactItem {
  id: string;
  format: ArtifactFormatKey;
  versionNumber: number; // 1, 2, 3 -> V.1, V.2, V.3
  fileName: string; // e.g. TenBaiGiang_V.1.docx
  approvedAt: number;
  summary: string;
  appliedTemplateName?: string;
  appliedTemplateId?: string;
  // Immutable snapshot for that approved version
  lessonTitle: string;
  lessonObjectives?: string[];
  lessonSections?: LessonSection[];
  templateAlignedBlocks?: TemplateAlignedBlock[];
  templatePlaceholderFills?: Record<string, string>;
  references?: string[];
  assessments?: LessonAssessments;
  mappings?: PloCloMappingRow[];
  pacing?: PacingSegment[];
  slides?: SlideItem[];
  audioScript?: string;
  audioDataUrl?: string;
  audioMimeType?: string;
  videoScenes?: VideoSceneItem[];
  videoDataUrl?: string;
  videoMimeType?: string;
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
  version: number;
  versionLabel?: string;
  status?: LessonReviewStatus;
  versionHistory?: LessonVersionSnapshot[];
  formatVersions?: Partial<Record<ArtifactFormatKey, number>>;
  formatStatuses?: Partial<Record<ArtifactFormatKey, "Bản nháp" | "Đang sửa">>;
  approvedArtifacts?: ApprovedArtifactItem[];
  createdAt: number;
  updatedAt: number;
  orchestratorSummary: string;
  mappings: PloCloMappingRow[];
  pacing: PacingSegment[];
  grounding: GrounderExtract;
  lessonObjectives: string[];
  lessonSections: LessonSection[];
  templateAlignedBlocks?: TemplateAlignedBlock[];
  templatePlaceholderFills?: Record<string, string>;
  usedUploadedTemplate?: boolean;
  templateFileName?: string;
  references: string[];
  assessments: LessonAssessments;
  rubric: RubricReport;
  gate3Report?: Gate3ValidationReport;
  qualityAuditRuns?: QualityLoopRunLog[];
  slideTheme?: SlideThemeKey;
  generatedFormats: OutputFormatKey[];
  slides?: SlideItem[];
  videoScenes?: VideoSceneItem[];
  pdfJpgPages?: JpgPageAsset[];
  audioScript?: string;
  audioDataUrl?: string;
  audioMimeType?: string;
  videoDataUrl?: string;
  videoMimeType?: string;
  sessionNumber?: number;
  scheduleDate?: string;
  scheduleDayLabel?: string;
  periods?: string;
  periodCount?: number;
  expectedDurationMinutes?: number;
  room?: string;
  lecturer?: string;
  usedPrimaryDocs?: string[];
  usedReferenceDocs?: string[];
  usedLecturerPrompt?: boolean;
  allowStandardKnowledgeFallback?: boolean;
}

export interface PendingPipelineGate {
  course: CourseItem;
  lessonTitle: string;
  sourceFileName?: string;
  sourceText: string;
  lecturerIdeas?: string;
  supplementaryCount?: number;
  primaryDocNames?: string[];
  referenceDocNames?: string[];
  allowStandardKnowledgeFallback?: boolean;
  scheduleMeta?: {
    sessionNumber: number;
    date: string;
    dayLabel: string;
    periods: string;
    periodCount: number;
    expectedDurationMinutes: number;
    room: string;
    lecturer: string;
  };
  orchestratorSummary: string;
  mappings: PloCloMappingRow[];
  pacing: PacingSegment[];
  grounding: GrounderExtract;
  selectedOutputs: SelectedOutputsConfig;
  templateSnapshot?: {
    templateId: string;
    fileName: string;
    source: "upload" | "ai";
    updatedAt: number;
    detectedHeadings: string[];
  };
}

export type PreviewFormatTab = "docx" | "slides" | "pdf" | "audio" | "video";

export type PipelineLogStatus = "running" | "done" | "warning" | "error" | "info";

export interface PipelineLogEntry {
  id: string;
  timestamp: number;
  stepTag: string;
  message: string;
  status: PipelineLogStatus;
  apiTag?: string;
}

export type MaterialActionMode = "ask" | "read" | "check" | "edit";

export interface MaterialActionResult {
  mode: MaterialActionMode;
  materialIds: string[];
  prompt: string;
  responseText: string;
  timestamp: number;
}

export interface SavedLessonInputRecord {
  inputKey: string;
  courseId: string;
  lessonTitle: string;
  selectedScheduleSessionNumber?: number | null;
  supplementaryDocs: SupplementaryMaterialItem[];
  lecturerIdeas: string;
  allowStandardKnowledgeFallback: boolean;
  updatedAt: number;
}

export interface DbSyncState {
  provider: "postgresql" | "local_only";
  configured: boolean;
  connected: boolean;
  label: string;
  syncing: boolean;
  lastSavedAt?: number;
  error?: string;
}

export interface VutechWorkspaceData {
  ploData: PloMatrixData | null;
  ploSets?: PloMatrixData[];
  activePloSetId?: string | null;
  templateData: VutechTemplateData | null;
  templateLibrary?: VutechTemplateData[];
  activeTemplateId?: string | null;
  courses: CourseItem[];
  lessonInputs?: Record<string, SavedLessonInputRecord>;
  materials: DigitalMaterial[];
}

export interface VutechBackupFile {
  schemaVersion: 1;
  exportedAt: string;
  institution: "VUTECH";
  data: VutechWorkspaceData;
}
