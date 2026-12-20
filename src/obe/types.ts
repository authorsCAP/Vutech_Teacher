import type { LecturerRole } from "../types/vutech";

export type ObeStatus = "draft" | "in_review" | "approved";
export type DataOrigin = "manual" | "extracted" | "ai_suggested";
export type MappingScale = "IRM" | "0-3";
export type PloCategory = "knowledge" | "skill" | "attitude" | "autonomy" | "";
export type ResourceKind = "primary" | "reference" | "supplementary";
export type ParseStatus = "parsed" | "error" | "manual";

export type TemplateKind =
  | "program_m3"
  | "syllabus_m4"
  | "plo_clo_matrix"
  | "schedule"
  | "lesson_plan"
  | "lecture"
  | "slide"
  | "lab"
  | "question_bank"
  | "rubric"
  | "exam"
  | "answer_key";

export interface TemplateSectionRule {
  id: string;
  title: string;
  requirement: string;
  example?: string;
}

export type ArtifactKind =
  | "lesson_plan"
  | "lecture"
  | "slide"
  | "script"
  | "lab"
  | "question_bank"
  | "exam_matrix"
  | "self_study";

export type JobStatus = "queued" | "running" | "completed" | "failed" | "cancelled";
export type ValidationSeverity = "error" | "warning" | "info";
export type ReviewAction = "submit_review" | "approve" | "request_changes";

export interface ObeActor {
  uid: string;
  displayName: string;
  email: string;
  role: LecturerRole;
  orgUnit: string;
}

export interface SourceReference {
  sourceId: string;
  fileName?: string;
  pageOrSection?: string;
  locator?: string;
  note?: string;
}

export interface Program {
  id: string;
  code: string;
  name: string;
  managingUnit: string;
  isDemoData?: boolean;
  ownerId: string;
  createdAt: number;
}

export interface ProgramVersion {
  id: string;
  programId: string;
  version: string;
  effectiveYear: string;
  mappingScale: MappingScale;
  status: ObeStatus;
  sourceFileName?: string;
  sourceRawText?: string;
  isDemoData?: boolean;
  ownerId: string;
  createdAt: number;
  updatedAt: number;
}

export interface ProgramOutcome {
  id: string;
  programVersionId: string;
  code: string;
  description: string;
  category: PloCategory;
  sourceRef?: SourceReference;
  origin: DataOrigin;
  updatedAt: number;
}

export interface PeriodBreakdown {
  theory: number;
  practice: number;
  discussion: number;
  selfStudy: number;
}

export interface AssessmentWeight {
  id: string;
  name: string;
  method: string;
  percent: number;
  cloCodes: string[];
}

export interface CourseVersion {
  id: string;
  courseId: string;
  programVersionId: string;
  courseCode: string;
  courseName: string;
  faculty: string;
  version: string;
  credits: number;
  periodBreakdown: PeriodBreakdown;
  prerequisites: string[];
  objectives: string[];
  chapters: string[];
  assessmentWeights: AssessmentWeight[];
  missingFields: string[];
  sourceFileName?: string;
  sourceRawText?: string;
  status: ObeStatus;
  isDemoData?: boolean;
  ownerId: string;
  createdAt: number;
  updatedAt: number;
}

export interface CourseOutcome {
  id: string;
  courseVersionId: string;
  code: string;
  description: string;
  bloomLevel: string;
  expectedEvidence: string;
  sourceRef?: SourceReference;
  origin: DataOrigin;
  verified: boolean;
  version: number;
  updatedAt: number;
}

export interface OutcomeMapping {
  id: string;
  courseVersionId: string;
  programVersionId: string;
  cloId: string;
  ploId: string;
  level: string; // e.g. "I", "R", "M", "1", "2", "3", ""
  note: string;
  evidence: string;
  origin: DataOrigin;
  approvalStatus: "draft" | "approved";
  updatedAt: number;
}

export interface TeachingTemplate {
  id: string;
  name: string;
  kind: TemplateKind;
  version: number;
  status: ObeStatus;
  isReferenceDefault: boolean;
  noticeLabel: string;
  description: string;
  aiInstructions: string;
  sectionRules: TemplateSectionRule[];
  fileName?: string;
  content: string;
  placeholders: string[];
  fontFamily: string;
  fontSizePt: number;
  ownerId: string;
  updatedAt: number;
}

export interface LearningResource {
  id: string;
  scopeCourseVersionId: string;
  ownerId: string;
  title: string;
  kind: ResourceKind;
  author: string;
  year: string;
  edition: string;
  licenseNote: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  parseStatus: ParseStatus;
  parseError?: string;
  version: number;
  isDemoData?: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface ResourceChunk {
  id: string;
  resourceId: string;
  heading: string;
  pageOrSection: string;
  sourceLocator: string;
  text: string;
}

export interface PlanHistoryEntry {
  version: number;
  summary: string;
  changedBy: string;
  changedAt: number;
}

export interface TeachingPlan {
  id: string;
  courseVersionId: string;
  term: string;
  version: number;
  status: ObeStatus;
  totalWeeks: number;
  startDate: string;
  minutesPerPeriod: number;
  defaultPeriodsPerSession: number;
  holidays: string[];
  periodDeviationNote?: string;
  history: PlanHistoryEntry[];
  ownerId: string;
  isDemoData?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TeachingSession {
  id: string;
  planId: string;
  week: number;
  order: number;
  date: string;
  title: string;
  chapterRef: string;
  periodBreakdown: PeriodBreakdown;
  durationMinutes: number;
  cloIds: string[];
  objectives: string;
  mainContent: string;
  teachingMethods: string;
  resourceIds: string[];
  preClassTasks: string;
  inClassTasks: string;
  postClassTasks: string;
  assessmentNotes: string;
  updatedAt: number;
}

export interface ArtifactSection {
  id: string;
  heading: string;
  minutes?: number;
  teacherAction?: string;
  studentAction?: string;
  content: string;
  studentVisible: boolean;
  locked: boolean;
  cloIds: string[];
  sourceRefs: SourceReference[];
}

export interface ArtifactSlide {
  slideNumber: number;
  title: string;
  objectives?: string;
  bullets: string[];
  example?: string;
  visualSuggestion: string;
  speakerNotes: string;
  sourceRefs: SourceReference[];
}

export interface AssessmentItem {
  id: string;
  courseVersionId: string;
  cloId: string;
  type: "mcq" | "essay" | "lab";
  prompt: string;
  options?: string[];
  correctIndex?: number;
  answer: string;
  explanation: string;
  rubric: string;
  bloomLevel: string;
  difficulty: "easy" | "medium" | "hard";
  points: number;
  sourceRef?: SourceReference;
  studentVisible: boolean;
}

export interface ArtifactStructuredContent {
  schemaVersion: 1;
  artifactType: ArtifactKind;
  title: string;
  courseVersionId: string;
  sessionId: string | null;
  cloIds: string[];
  durationMinutes: number;
  objectives: Array<{ text: string; cloId: string }>;
  sections: ArtifactSection[];
  slides?: ArtifactSlide[];
  assessments: AssessmentItem[];
  sourceRefs: SourceReference[];
  lecturerAuthoredNote?: string;
  missingInputs: string[];
  warnings: string[];
  isDemoData?: boolean;
}

export interface GenerationInputSnapshot {
  programVersionId: string;
  courseVersionId: string;
  planId: string;
  sessionId: string | null;
  templateId: string | null;
  templateVersion: number | null;
  resourceVersions: Array<{ resourceId: string; version: number; title: string }>;
  cloVersions: Array<{ cloId: string; version: number; code: string }>;
  providerModel?: string;
  promptVersion: string;
  lecturerRequest: string;
  capturedAt: number;
}

export interface ArtifactRevision {
  id: string;
  artifactId: string;
  version: number;
  status: ObeStatus;
  structuredContent: ArtifactStructuredContent;
  inputSnapshot: GenerationInputSnapshot;
  createdBy: string;
  createdAt: number;
  changeSummary: string;
}

export interface TeachingArtifact {
  id: string;
  courseVersionId: string;
  planId: string;
  sessionId: string | null;
  kind: ArtifactKind;
  title: string;
  templateId: string | null;
  ownerId: string;
  publishedToStudents: boolean;
  currentRevisionId: string;
  updatedAt: number;
}

export interface GenerationJob {
  id: string;
  idempotencyKey: string;
  scopeId: string;
  courseVersionId: string;
  planId: string;
  sessionIds: string[];
  artifactKinds: ArtifactKind[];
  status: JobStatus;
  progress: number;
  completedSteps: number;
  totalSteps: number;
  retryCount: number;
  maxRetries: number;
  inputSnapshot: Partial<GenerationInputSnapshot>;
  error?: string;
  providerMetadata?: {
    model?: string;
    mode: "ai" | "manual";
  };
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface ValidationIssue {
  id: string;
  targetType: "plan" | "revision" | "course" | "matrix" | "template";
  targetId: string;
  rule: string;
  severity: ValidationSeverity;
  blockingApproval: boolean;
  location: string;
  message: string;
  suggestion: string;
}

export interface ReviewRecord {
  id: string;
  targetType: "plan" | "revision";
  targetId: string;
  reviewerId: string;
  reviewerName: string;
  action: ReviewAction;
  comment: string;
  createdAt: number;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorRole: LecturerRole;
  action: string;
  targetId: string;
  detail: string;
  createdAt: number;
}

export interface ObeStudioState {
  schemaVersion: 2;
  programs: Program[];
  programVersions: ProgramVersion[];
  programOutcomes: ProgramOutcome[];
  courseVersions: CourseVersion[];
  courseOutcomes: CourseOutcome[];
  outcomeMappings: OutcomeMapping[];
  templates: TeachingTemplate[];
  resources: LearningResource[];
  resourceChunks: ResourceChunk[];
  teachingPlans: TeachingPlan[];
  teachingSessions: TeachingSession[];
  artifacts: TeachingArtifact[];
  revisions: ArtifactRevision[];
  assessmentBank: AssessmentItem[];
  generationJobs: GenerationJob[];
  reviewRecords: ReviewRecord[];
  auditLogs: AuditLogEntry[];
}

export interface CloCoverageMetrics {
  totalClos: number;
  taughtCloIds: string[];
  assessedCloIds: string[];
  untaughtCloIds: string[];
  unassessedCloIds: string[];
  unmappedPloCloIds: string[];
  teachingCoveragePct: number | null; // null => "N/A"
  assessmentCoveragePct: number | null; // null => "N/A"
  note: string;
}
