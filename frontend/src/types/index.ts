// ==============================================================================
// Types: Frontend Data & Domain Types
// Project: Student Assessment Platform (DataSpace Academy)
// ==============================================================================

export type UserRole = 'student' | 'trainer' | 'reviewer' | 'admin' | 'product_owner';
export type DomainSubject = 'excel' | 'sql' | 'power_bi' | 'python';
export type DifficultyLevel = 'beginner' | 'medium' | 'advanced';
export type QuestionType = 'mcq_single' | 'mcq_multi' | 'short_answer' | 'practical_upload';
export type AttemptStatus = 'in_progress' | 'submitted' | 'expired';
export type GradingStatus = 'unmarked' | 'partially_marked' | 'marked';
export type ReviewStatus = 'not_flagged' | 'flagged_pending_review' | 'cleared' | 'caution_noted' | 'escalated';
export type MonitoringEventType = 'face_absent' | 'multiple_faces' | 'significant_movement' | 'tab_hidden' | 'camera_interrupted';
export type ReviewDecision = 'cleared' | 'caution_noted' | 'escalated';
export type AppealStatus = 'submitted' | 'under_review' | 'resolved' | 'rejected';

export interface UserProfile {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface Cohort {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
  memberCount?: number;
}

export interface RubricLevel {
  level: string;
  marks: number;
  descriptor: string;
}

export interface RubricCriterion {
  criterion: string;
  maxMarks: number;
  levels: RubricLevel[];
}

export interface QuestionOption {
  id: string;
  label: string;
}

export interface QuestionVersion {
  id: string;
  questionId: string;
  versionNumber: number;
  subject: DomainSubject;
  topic: string;
  type: QuestionType;
  prompt: string;
  options?: QuestionOption[];
  datasetUrl?: string;
  rubric?: RubricCriterion[];
  marks: number;
  difficulty: DifficultyLevel;
  expectedTimeMinutes?: number;
  isPublished: boolean;
}

export interface AssessmentQuestionItem {
  questionVersionId: string;
  displayOrder: number;
  marksAllocated: number;
  question: QuestionVersion;
}

export interface AssessmentVersion {
  id: string;
  assessmentId: string;
  title: string;
  subject: DomainSubject;
  versionNumber: number;
  durationMinutes: number;
  totalMarks: number;
  passPercentage: number;
  practicalMinimumPercentage?: number;
  instructions: string;
  requiresCamera: boolean;
  isPublished: boolean;
  questions?: AssessmentQuestionItem[];
}

export interface Assignment {
  id: string;
  assessmentVersionId: string;
  assessmentTitle: string;
  subject: DomainSubject;
  cohortId?: string;
  cohortName?: string;
  windowStart: string;
  windowEnd: string;
  attemptLimit: number;
  durationMinutes: number;
  totalMarks: number;
  requiresCamera: boolean;
}

export interface StudentAttempt {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName?: string;
  assessmentVersionId: string;
  assessmentTitle: string;
  startedAt: string;
  deadlineAt: string;
  submittedAt?: string;
  status: AttemptStatus;
  gradingStatus: GradingStatus;
  reviewStatus: ReviewStatus;
  assignedReviewerId?: string;
  isReleased: boolean;
  releasedAt?: string;
  totalEarnedMarks?: number;
  totalMaxMarks?: number;
  percentage?: number;
  isPassed?: boolean;
}

export interface QuestionResponse {
  attemptId: string;
  questionVersionId: string;
  revisionId: number;
  payload: {
    selectedOptions?: string[];
    textAnswer?: string;
    filePath?: string;
    fileName?: string;
  };
  savedAt: string;
  isSyncing?: boolean;
}

export interface PracticalFileSubmission {
  id: string;
  attemptId: string;
  questionVersionId: string;
  filePath: string;
  fileName: string;
  fileExtension: string;
  mimeType: string;
  fileBytes: number;
  sha256Checksum: string;
  uploadedAt: string;
}

export interface MonitoringEventItem {
  id: string;
  attemptId: string;
  sequenceNumber: number;
  eventType: MonitoringEventType;
  clientTimestamp: string;
  durationSeconds: number;
  confidence?: number;
  metadata?: Record<string, unknown>;
}

export interface RubricScoreItem {
  criterion: string;
  awarded: number;
  max: number;
}

export interface GradeItem {
  id: string;
  attemptId: string;
  questionVersionId: string;
  revisionNumber: number;
  earnedMarks: number;
  maxMarks: number;
  rubricScores?: RubricScoreItem[];
  feedback?: string;
  markedBy?: string;
  isAutoGraded: boolean;
}

export interface AppealItem {
  id: string;
  attemptId: string;
  studentId: string;
  studentName?: string;
  assessmentTitle: string;
  reason: string;
  status: AppealStatus;
  submittedAt: string;
  closedAt?: string;
  previousMarks?: number;
  revisedMarks?: number;
  findingNotes?: string;
}
