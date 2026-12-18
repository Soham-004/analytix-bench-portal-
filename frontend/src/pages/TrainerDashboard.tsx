import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FilePlus, CheckSquare, FileText, BookOpen, Award, CheckCircle, Clock,
  ArrowRight, UserCheck, Download, Calendar, Plus, Lock, ChevronRight,
  Check, X, AlertCircle, Search, Eye, Printer, Edit3, Trash2, Inbox,
  Activity, TrendingUp, SlidersHorizontal, HelpCircle, Rocket, ArrowUp,
  Info, ClipboardList, FolderOpen
} from 'lucide-react';
import { useSession } from '../context/SessionContext';
import { getStudentsAssignedToTrainer, UserAccount } from '../services/sessionService';
import {
  getAllCourses, getSectionsByCourseId, Course, CourseSection
} from '../services/courseService';
import {
  getAllExaminationSets, createAndPublishQuestionPaper,
  getAllSubmissions, getInProgressAttemptCount, overrideQuestionMarks,
  getAllReports, generateAndSaveReport, exportReportToCsv,
  getMasterExamSchedule, MasterExamSchedule,
  getAllAssignments, saveTrainerAssignment,
  getAllAssignmentSubmissions, evaluateAssignmentSubmission,
  DEFAULT_PROCTORING_CONFIG, ProctoringSensitivity, ProctoringAutoSubmitAlert,
  getProctoringAlertsForActor, acknowledgeProctoringAlert, getViolationsByExamAndStudent,
  ExaminationSet, StudentExamSubmission, ExaminationReport,
  TrainerAssignment, StudentAssignmentSubmission
} from '../services/examinationService';

export const TrainerDashboard: React.FC = () => {
  const { currentUser: signedInUser } = useSession();
  const currentUser = signedInUser!;
  const [searchParams, setSearchParams] = useSearchParams();

  // Active Primary Tab (Exact 4 in order: overview, create-set, submissions, reports)
  const activeTab = searchParams.get('tab') || 'overview';
  const handleTabChange = (tabId: string) => setSearchParams({ tab: tabId });

  // Master Institutional Exam Schedule (Admin-Controlled, Read-Only for Trainers)
  const [masterExamSchedule, setMasterExamSchedule] = useState<MasterExamSchedule>(() => getMasterExamSchedule());

  // Toast Banner
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');
  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(''), 4000);
  };

  // Shared Synchronized Data States
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseSectionsMap, setCourseSectionsMap] = useState<Record<string, CourseSection[]>>({});
  const [examSets, setExamSets] = useState<ExaminationSet[]>([]);
  const [submissions, setSubmissions] = useState<StudentExamSubmission[]>([]);
  const [assignments, setAssignments] = useState<TrainerAssignment[]>([]);
  const [assignmentSubmissions, setAssignmentSubmissions] = useState<StudentAssignmentSubmission[]>([]);
  const [reports, setReports] = useState<ExaminationReport[]>([]);
  const [inProgressAttemptCount, setInProgressAttemptCount] = useState(0);
  const [loading, setLoading] = useState(false);

  // Course Viewer Modal (Read-only per RBAC Rule 1)
  const [viewingCourse, setViewingCourse] = useState<Course | null>(null);
  const [assignedStudents, setAssignedStudents] = useState<UserAccount[]>([]);
  const [proctoringAlerts, setProctoringAlerts] = useState<ProctoringAutoSubmitAlert[]>([]);

  const loadAllData = async () => {
    setLoading(true);
    try {
      const myAssigned = await getStudentsAssignedToTrainer(currentUser.id);
      setAssignedStudents(myAssigned);
      const myAssignedIds = new Set(myAssigned.map(st => st.id));

      const [allCList, eList, sList, aList, asubList, rList, inProgressCount] = await Promise.all([
        getAllCourses(),
        getAllExaminationSets(currentUser.id),
        getAllSubmissions(),
        getAllAssignments(),
        getAllAssignmentSubmissions(),
        getAllReports(),
        getInProgressAttemptCount(),
      ]);
      setInProgressAttemptCount(inProgressCount);

      // Scope courses to those assigned to this trainer or matching their assigned cohort/batch
      const activeCourses = allCList.filter(c => {
        if (c.status !== 'active') return false;
        if (c.trainerId === currentUser.id) return true;
        if (currentUser.batchName && c.cohortName && c.cohortName.toLowerCase() === currentUser.batchName.toLowerCase()) return true;
        // If trainer has no cohort/batch assigned yet, show active courses; otherwise restrict to their own
        return !currentUser.cohortId && !currentUser.batchName;
      });
      setCourses(activeCourses);

      const secEntries = await Promise.all(
        activeCourses.map(async c => [c.id, await getSectionsByCourseId(c.id)] as const)
      );
      setCourseSectionsMap(Object.fromEntries(secEntries));

      const ownExams = eList.filter(e => e.trainerId === currentUser.id);
      const ownExamIds = new Set(ownExams.map(e => e.id));
      const ownAssigns = aList.filter(a => a.trainerId === currentUser.id);
      const ownAssignIds = new Set(ownAssigns.map(a => a.id));
      setExamSets(ownExams);
      setSubmissions(
        sList.filter(s =>
          myAssignedIds.has(s.studentId) ||
          ((ownExamIds.has(s.examinationId) || s.assignedTrainerId === currentUser.id) && myAssignedIds.size === 0)
        )
      );
      setAssignments(ownAssigns);
      setAssignmentSubmissions(
        asubList.filter(asub =>
          myAssignedIds.has(asub.studentId) ||
          ((ownAssignIds.has(asub.assignmentId) || asub.assignedTrainerId === currentUser.id) && myAssignedIds.size === 0)
        )
      );
      setReports(rList.filter(r => r.trainerId === currentUser.id));
      setProctoringAlerts(getProctoringAlertsForActor('trainer', currentUser.id));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, [activeTab, currentUser.id]);

  // Real-time Cross-Portal Synchronization Listeners (Same-Tab + Cross-Tab storage)
  useEffect(() => {
    const onSchedule = (e: Event) => {
      const ce = e as CustomEvent<MasterExamSchedule>;
      setMasterExamSchedule(ce.detail || getMasterExamSchedule());
    };
    const onSyncAll = () => { loadAllData(); };

    window.addEventListener('analytix_exam_schedule_updated', onSchedule);
    window.addEventListener('axiom_admin_courses_updated', onSyncAll);
    window.addEventListener('axiom_admin_sections_updated', onSyncAll);
    window.addEventListener('axiom_exam_sets_updated', onSyncAll);
    window.addEventListener('axiom_submissions_updated', onSyncAll);
    window.addEventListener('axiom_assignments_updated', onSyncAll);
    window.addEventListener('axiom_assignment_submissions_updated', onSyncAll);
    window.addEventListener('axiom_reports_updated', onSyncAll);
    window.addEventListener('axiom_proctoring_updated', onSyncAll);
    window.addEventListener('ds_accounts_updated', onSyncAll);
    window.addEventListener('ds_trainer_assignments_updated', onSyncAll);
    window.addEventListener('storage', onSyncAll);

    return () => {
      window.removeEventListener('analytix_exam_schedule_updated', onSchedule);
      window.removeEventListener('axiom_admin_courses_updated', onSyncAll);
      window.removeEventListener('axiom_admin_sections_updated', onSyncAll);
      window.removeEventListener('axiom_exam_sets_updated', onSyncAll);
      window.removeEventListener('axiom_submissions_updated', onSyncAll);
      window.removeEventListener('axiom_assignments_updated', onSyncAll);
      window.removeEventListener('axiom_assignment_submissions_updated', onSyncAll);
      window.removeEventListener('axiom_reports_updated', onSyncAll);
      window.removeEventListener('axiom_proctoring_updated', onSyncAll);
      window.removeEventListener('ds_accounts_updated', onSyncAll);
      window.removeEventListener('ds_trainer_assignments_updated', onSyncAll);
      window.removeEventListener('storage', onSyncAll);
    };
  }, [currentUser.id]);

  // Keep selected course valid if Admin updates/removes courses
  const [selectedCourseId, setSelectedCourseId] = useState('course-data-analytics');
  useEffect(() => {
    if (courses.length > 0 && !courses.some(c => c.id === selectedCourseId)) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses]);

  // ============================================================================
  // TAB 1: OVERVIEW METRICS
  // ============================================================================
  const examPendingEval = submissions.filter(s => s.evaluationStatus === 'pending').length;
  const assignPendingEval = assignmentSubmissions.filter(s => s.evaluationStatus === 'pending').length;
  const submissionsAwaitingEvaluation = examPendingEval + assignPendingEval;
  const pendingStudentAttemptsCount = inProgressAttemptCount;
  const totalPendingSubmissions = submissionsAwaitingEvaluation + pendingStudentAttemptsCount;

  const totalAssignmentsCreated = examSets.length + assignments.length;
  const publishedCount = examSets.filter(e => e.status !== 'draft').length + assignments.filter(a => a.status === 'published').length;
  const draftCount = examSets.filter(e => e.status === 'draft').length + assignments.filter(a => a.status === 'draft').length;

  const totalEnrolledStudents = assignedStudents.length;

  const recentExams = [...examSets].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 3);
  const recentCombinedFeed = useMemo(() => {
    const eItems = submissions.map(s => ({
      kind: 'exam' as const,
      id: s.id,
      studentName: s.studentName,
      courseName: s.courseName,
      title: s.examinationTitle,
      submittedAt: s.submittedAt,
      scoreText: `${s.obtainedMarks}/${s.totalMarks} (${s.percentage}%)`,
      status: s.evaluationStatus,
      rawExam: s
    }));
    const aItems = assignmentSubmissions.map(s => ({
      kind: 'assignment' as const,
      id: s.id,
      studentName: s.studentName,
      courseName: s.courseName,
      title: s.assignmentTitle,
      submittedAt: s.submittedAt,
      scoreText: s.obtainedMarks !== undefined ? `${s.obtainedMarks}/${s.maxMarks}` : `File: ${s.fileName}`,
      status: s.evaluationStatus,
      rawAssign: s
    }));
    return [...eItems, ...aItems].sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()).slice(0, 5);
  }, [submissions, assignmentSubmissions]);

  // ============================================================================
  // TAB 2: CREATE QUESTION SET & ASSIGNMENTS AUTHORING STUDIO
  // ============================================================================
  const [authorMode, setAuthorMode] = useState<'exam' | 'assignment'>('exam');
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [examTitle, setExamTitle] = useState('');
  const [selectedSectionName, setSelectedSectionName] = useState('Section 2: Relational Databases & SQL Mastery');
  const [scheduledDate, setScheduledDate] = useState('2026-12-04');
  const [startTime, setStartTime] = useState('10:00');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [instructions, setInstructions] = useState('All questions are compulsory. Select exactly one answer for each multiple choice question. Time window enforced.');
  const [resultsReleasePolicy, setResultsReleasePolicy] = useState<'immediately' | 'after_window_close'>('immediately');
  const [cameraMonitoringEnabled, setCameraMonitoringEnabled] = useState(true);
  const [deviceDetectionEnabled, setDeviceDetectionEnabled] = useState(true);
  const [fullscreenMonitoringEnabled, setFullscreenMonitoringEnabled] = useState(true);
  const [maxWarnings, setMaxWarnings] = useState(3);
  const [headMovementSensitivity, setHeadMovementSensitivity] = useState<ProctoringSensitivity>('medium');
  const [autoSubmitOnWarningLimit, setAutoSubmitOnWarningLimit] = useState(true);

  const [questionsList, setQuestionsList] = useState<Array<{
    id?: string;
    questionText: string;
    marks: number;
    options: Array<{ label: 'A' | 'B' | 'C' | 'D'; text: string }>;
    correctAnswer?: 'A' | 'B' | 'C' | 'D';
  }>>([
    {
      id: 'q-init-1',
      questionText: 'Which SQL clause is processed FIRST in the logical query processing execution order?',
      marks: 5,
      options: [
        { label: 'A', text: 'SELECT' },
        { label: 'B', text: 'FROM' },
        { label: 'C', text: 'WHERE' },
        { label: 'D', text: 'HAVING' }
      ],
      correctAnswer: 'B',
    }
  ]);

  const [currentQuestionText, setCurrentQuestionText] = useState('');
  const [currentQuestionMarks, setCurrentQuestionMarks] = useState(5);
  const [currentOptionA, setCurrentOptionA] = useState('');
  const [currentOptionB, setCurrentOptionB] = useState('');
  const [currentOptionC, setCurrentOptionC] = useState('');
  const [currentOptionD, setCurrentOptionD] = useState('');
  const [currentCorrectAnswer, setCurrentCorrectAnswer] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [editingQuestionIdx, setEditingQuestionIdx] = useState<number | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showConfirmPublishModal, setShowConfirmPublishModal] = useState(false);
  const [createSetError, setCreateSetError] = useState('');

  // Assignment Form State
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null);
  const [assignTitle, setAssignTitle] = useState('');
  const [assignCourseId, setAssignCourseId] = useState('course-data-analytics');
  const [assignDesc, setAssignDesc] = useState('');
  const [assignInstructions, setAssignInstructions] = useState('');
  const [assignDueDate, setAssignDueDate] = useState('2026-12-10');
  const [assignMaxMarks, setAssignMaxMarks] = useState(50);

  useEffect(() => {
    if (courses.length > 0 && !courses.some(c => c.id === assignCourseId)) {
      setAssignCourseId(courses[0].id);
    }
  }, [courses]);

  const totalCalculatedMarks = questionsList.reduce((sum, q) => sum + Number(q.marks || 0), 0);

  const handleOpenAddQuestion = () => {
    setEditingQuestionIdx(null);
    setCurrentQuestionText('');
    setCurrentQuestionMarks(5);
    setCurrentOptionA('');
    setCurrentOptionB('');
    setCurrentOptionC('');
    setCurrentOptionD('');
    setCurrentCorrectAnswer('A');
  };

  const handleEditQuestion = (idx: number) => {
    const q = questionsList[idx];
    if (!q.correctAnswer) {
      showToast('The answer key is unavailable. This question cannot be edited safely.', 'error');
      return;
    }
    setEditingQuestionIdx(idx);
    setCurrentQuestionText(q.questionText);
    setCurrentQuestionMarks(q.marks);
    setCurrentOptionA(q.options.find(o => o.label === 'A')?.text || '');
    setCurrentOptionB(q.options.find(o => o.label === 'B')?.text || '');
    setCurrentOptionC(q.options.find(o => o.label === 'C')?.text || '');
    setCurrentOptionD(q.options.find(o => o.label === 'D')?.text || '');
    setCurrentCorrectAnswer(q.correctAnswer);
  };

  const handleDeleteQuestion = (idx: number) => {
    setQuestionsList(questionsList.filter((_, i) => i !== idx));
    if (editingQuestionIdx === idx) handleOpenAddQuestion();
    showToast('Question removed from tray.', 'info');
  };

  const handleSaveQuestion = (addAnother = false) => {
    if (!currentQuestionText.trim()) {
      showToast('Question prompt is required.', 'error');
      return;
    }
    if (!currentOptionA.trim() || !currentOptionB.trim() || !currentOptionC.trim() || !currentOptionD.trim()) {
      showToast('All four options (A, B, C, D) are required.', 'error');
      return;
    }
    if (currentQuestionMarks <= 0) {
      showToast('Marks must be greater than 0.', 'error');
      return;
    }

    const questionObj = {
      id: editingQuestionIdx !== null ? questionsList[editingQuestionIdx].id : `q-${Date.now()}`,
      questionText: currentQuestionText.trim(),
      marks: Number(currentQuestionMarks),
      options: [
        { label: 'A' as const, text: currentOptionA.trim() },
        { label: 'B' as const, text: currentOptionB.trim() },
        { label: 'C' as const, text: currentOptionC.trim() },
        { label: 'D' as const, text: currentOptionD.trim() },
      ],
      correctAnswer: currentCorrectAnswer,
    };

    if (editingQuestionIdx !== null) {
      const updated = [...questionsList];
      updated[editingQuestionIdx] = questionObj;
      setQuestionsList(updated);
      showToast('Question updated in tray.');
    } else {
      setQuestionsList([...questionsList, questionObj]);
      showToast('Question saved to examination tray.');
    }

    if (addAnother) {
      handleOpenAddQuestion();
    } else if (editingQuestionIdx === null) {
      setEditingQuestionIdx(questionsList.length);
    }
  };

  const handleLoadExamForEdit = (ex: ExaminationSet) => {
    setAuthorMode('exam');
    setEditingExamId(ex.id);
    setExamTitle(ex.title);
    setSelectedCourseId(ex.courseId);
    setSelectedSectionName(ex.sectionName || '');
    setScheduledDate(ex.scheduledDate);
    setStartTime(ex.startTime);
    setDurationMinutes(ex.durationMinutes);
    setInstructions(ex.instructions || '');
    setResultsReleasePolicy(ex.resultsReleasePolicy);
    const pc = ex.proctoringConfig || DEFAULT_PROCTORING_CONFIG;
    setCameraMonitoringEnabled(pc.cameraMonitoringEnabled);
    setDeviceDetectionEnabled(pc.deviceDetectionEnabled ?? true);
    setFullscreenMonitoringEnabled(pc.fullscreenMonitoringEnabled);
    setMaxWarnings(pc.maxWarnings || 3);
    setHeadMovementSensitivity(pc.headMovementSensitivity || 'medium');
    setAutoSubmitOnWarningLimit(pc.autoSubmitOnWarningLimit ?? true);
    setQuestionsList(ex.questions.map(q => ({ ...q })));
    handleTabChange('create-set');
    showToast(`Loaded "${ex.title}" for editing.`, 'info');
  };

  const handlePublishQuestionPaper = async (asDraft = false) => {
    setCreateSetError('');
    if (questionsList.some(question => !question.correctAnswer)) {
      const message = 'Every question must have a verified correct answer before this assessment can be saved.';
      setCreateSetError(message);
      showToast(message, 'error');
      return;
    }
    const courseObj = courses.find(c => c.id === selectedCourseId);
    const courseName = courseObj ? courseObj.name : 'MS Data Analytics';

    const res = await createAndPublishQuestionPaper(
      currentUser.id,
      currentUser.displayName || 'Instructor',
      {
        id: editingExamId || undefined,
        title: examTitle,
        courseId: selectedCourseId,
        courseName,
        sectionName: selectedSectionName,
        scheduledDate,
        startTime,
        durationMinutes,
        instructions,
        status: asDraft ? 'draft' : 'scheduled',
        resultsReleasePolicy,
        proctoringConfig: {
          cameraMonitoringEnabled,
          deviceDetectionEnabled,
          fullscreenMonitoringEnabled,
          maxWarnings,
          headMovementSensitivity,
          autoSubmitOnWarningLimit,
        },
        questions: questionsList.map(question => ({ ...question, correctAnswer: question.correctAnswer! })),
      }
    );

    if (res.error) {
      setCreateSetError(res.error);
      showToast(res.error, 'error');
      return;
    }

    setShowConfirmPublishModal(false);
    showToast(
      asDraft
        ? `Draft "${res.exam.title}" saved privately (hidden from students).`
        : `Published "${res.exam.title}" to enrolled students with notification!`
    );
    setEditingExamId(null);
    setExamTitle('');
    await loadAllData();
    handleTabChange('overview');
  };

  const handleSaveAssignmentAction = async (status: 'draft' | 'published') => {
    const courseObj = courses.find(c => c.id === assignCourseId);
    const res = await saveTrainerAssignment({
      id: editingAssignmentId || undefined,
      trainerId: currentUser.id,
      trainerName: currentUser.displayName || 'Instructor',
      courseId: assignCourseId,
      courseName: courseObj?.name || 'MS Data Analytics',
      title: assignTitle,
      description: assignDesc,
      instructions: assignInstructions,
      dueDate: assignDueDate,
      maxMarks: assignMaxMarks,
      status,
    });
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    showToast(
      status === 'published'
        ? `Assignment "${res.assignment.title}" published & students notified!`
        : `Draft assignment "${res.assignment.title}" saved privately.`
    );
    setEditingAssignmentId(null);
    setAssignTitle('');
    setAssignDesc('');
    setAssignInstructions('');
    await loadAllData();
  };

  // ============================================================================
  // TAB 3: SUBMISSIONS & EVALUATION DRAWER
  // ============================================================================
  const [subCourseFilter, setSubCourseFilter] = useState('all');
  const [subStatusFilter, setSubStatusFilter] = useState('all');
  const [subTypeFilter, setSubTypeFilter] = useState<'all' | 'exams' | 'assignments'>('all');
  const [subSearchQuery, setSubSearchQuery] = useState('');
  const [selectedSubmission, setSelectedSubmission] = useState<StudentExamSubmission | null>(null);
  const [selectedAssignmentSub, setSelectedAssignmentSub] = useState<StudentAssignmentSubmission | null>(null);

  // Override Marks State (Exam)
  const [overrideQuestionId, setOverrideQuestionId] = useState<string | null>(null);
  const [overrideNewMarks, setOverrideNewMarks] = useState<number>(0);
  const [overrideReason, setOverrideReason] = useState<string>('');

  // Assignment Grade State
  const [assignGradeMarks, setAssignGradeMarks] = useState<number>(45);
  const [assignGradeFeedback, setAssignGradeFeedback] = useState<string>('');

  const handleApplyOverride = async (questionId: string) => {
    if (!selectedSubmission) return;
    if (!overrideReason.trim()) {
      showToast('Please provide an audit justification reason before finalizing override.', 'error');
      return;
    }
    const res = await overrideQuestionMarks({
      submissionId: selectedSubmission.id,
      questionId,
      newMarks: Number(overrideNewMarks),
      reason: overrideReason,
      trainerName: currentUser.displayName || 'Authorized Trainer',
    });

    if (res.error) {
      showToast(res.error, 'error');
      return;
    }

    setSelectedSubmission(res.submission);
    setOverrideQuestionId(null);
    setOverrideReason('');
    await loadAllData();
    showToast('Score override saved with full audit trail.');
  };

  const handleSaveAssignmentGrade = async () => {
    if (!selectedAssignmentSub) return;
    const res = await evaluateAssignmentSubmission({
      submissionId: selectedAssignmentSub.id,
      obtainedMarks: assignGradeMarks,
      feedback: assignGradeFeedback,
      trainerName: currentUser.displayName || 'Authorized Trainer',
    });
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    setSelectedAssignmentSub(null);
    await loadAllData();
    showToast(`Assignment evaluation saved for ${res.submission.studentName}!`);
  };

  // ============================================================================
  // TAB 4: REPORTS & ANALYTICS
  // ============================================================================
  const [showGenerateReportModal, setShowGenerateReportModal] = useState(false);
  const [repCourseId, setRepCourseId] = useState('course-data-analytics');
  const [repExamId, setRepExamId] = useState('exam-da-sql-101');
  const [repExamDate, setRepExamDate] = useState('2026-11-28');
  const [activeReportView, setActiveReportView] = useState<ExaminationReport | null>(null);
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [reportExamFilter, setReportExamFilter] = useState('ALL');
  const [ledgerSort, setLedgerSort] = useState<{ key: 'name' | 'pct' | 'date'; dir: 'asc' | 'desc' }>({ key: 'pct', dir: 'desc' });

  const handleGenerateReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const courseObj = courses.find(c => c.id === repCourseId);
    const examObj = examSets.find(e => e.id === repExamId);

    const generated = await generateAndSaveReport({
      trainerId: currentUser.id,
      trainerName: currentUser.displayName || 'Instructor',
      courseId: repCourseId,
      courseName: courseObj?.name || 'MS Data Analytics',
      examinationId: repExamId,
      examinationName: examObj?.title || 'Comprehensive Assessment',
      examinationDate: repExamDate,
      passThresholdPercent: 50,
    });

    showToast('Official performance report generated and archived!');
    setShowGenerateReportModal(false);
    await loadAllData();
    setActiveReportView(generated);
  };

  // Cohort Analytics Computed from Submissions
  const cohortStats = useMemo(() => {
    const list = submissions.filter(s => reportExamFilter === 'ALL' || s.examinationTitle === reportExamFilter);
    const appeared = list.length;
    const expected = Math.max(appeared, assignedStudents.length);
    const turnoutPct = expected > 0 ? Math.round((appeared / expected) * 1000) / 10 : 0;
    const passed = list.filter(s => s.percentage >= 50).length;
    const failed = appeared - passed;
    const passRate = appeared > 0 ? Math.round((passed / appeared) * 100) : 0;
    const bandFail = list.filter(s => s.percentage <= 40).length;
    const bandAvg = list.filter(s => s.percentage > 40 && s.percentage <= 70).length;
    const bandDistinction = list.filter(s => s.percentage > 70).length;
    return { appeared, expected, turnoutPct, passed, failed, passRate, bandFail, bandAvg, bandDistinction, list };
  }, [submissions, reportExamFilter, assignedStudents.length]);

  const sortedLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return [...cohortStats.list]
      .filter(s => !q || s.studentName.toLowerCase().includes(q) || s.studentEmail.toLowerCase().includes(q))
      .sort((a, b) => {
        const dir = ledgerSort.dir === 'asc' ? 1 : -1;
        if (ledgerSort.key === 'name') return a.studentName.localeCompare(b.studentName) * dir;
        if (ledgerSort.key === 'date') return (new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()) * dir;
        return (a.percentage - b.percentage) * dir;
      });
  }, [cohortStats.list, ledgerSearch, ledgerSort]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Toast Notification */}
      {toastMessage && (
        <div className={`fixed bottom-5 right-5 z-[70] clay-card px-5 py-3.5 flex items-center gap-3 text-sm font-semibold shadow-2xl animate-in slide-in-from-bottom-3 ${
          toastType === 'error' ? 'border-rose-300 bg-rose-50' : ''
        }`}>
          <div className={`w-7 h-7 clay-icon-tile text-white flex items-center justify-center ${
            toastType === 'error' ? 'bg-rose-500' : toastType === 'info' ? 'bg-indigo-500' : 'bg-emerald-500'
          }`}>
            {toastType === 'error' ? <AlertCircle className="w-4 h-4" /> : <Check className="w-4 h-4" />}
          </div>
          <span className="text-[#1E1B4B]">{toastMessage}</span>
        </div>
      )}

      {/* =========================================================================
          TAB 1: OVERVIEW — Instructor Cockpit
          ========================================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Top Greeting & Quick Action Bar */}
          <div className="clay-card p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight text-indigo-950">
                Welcome, Instructor {currentUser.displayName || 'Trainer'}!
              </h1>
              <p className="text-sm text-slate-600 mt-1 font-medium">
                Live overview of your assigned learners, assessments, and pending evaluations
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => { setAuthorMode('assignment'); handleTabChange('create-set'); }}
                className="clay-btn-secondary px-4 py-3 text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
              >
                <ClipboardList className="w-4 h-4 text-indigo-600" />
                <span>+ New Assignment</span>
              </button>
              <button
                onClick={() => { setAuthorMode('exam'); handleTabChange('create-set'); }}
                className="clay-btn-amber px-5 py-3 text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
              >
                <FilePlus className="w-4 h-4" />
                <span>+ Create New Question Set</span>
              </button>
            </div>
          </div>

          {/* Proctoring Automatic Submission Alerts (Shared Warning Limit 3/3 Notifications) */}
          {proctoringAlerts.filter(a => !a.acknowledgedBy.includes(currentUser.id)).length > 0 && (
            <div className="clay-card p-5 border-2 border-rose-300 bg-rose-50/70 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-rose-800 font-extrabold text-sm">
                  <AlertCircle className="w-4 h-4 text-rose-600" />
                  <span>Proctoring Violation Auto-Submit Alerts</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                  {proctoringAlerts.filter(a => !a.acknowledgedBy.includes(currentUser.id)).length} New
                </span>
              </div>
              <div className="space-y-2">
                {proctoringAlerts
                  .filter(a => !a.acknowledgedBy.includes(currentUser.id))
                  .map(al => (
                    <div key={al.id} className="clay-inset p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <span className="font-semibold text-rose-950">{al.message}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => {
                            const match = submissions.find(s => s.examinationId === al.examinationId && s.studentId === al.studentId);
                            if (match) {
                              setSelectedSubmission(match);
                              handleTabChange('submissions');
                            }
                            acknowledgeProctoringAlert(al.id, currentUser.id);
                            loadAllData();
                          }}
                          className="clay-btn-primary px-3 py-1.5 text-[11px] cursor-pointer"
                        >
                          Open Violation Record →
                        </button>
                        <button
                          onClick={() => { acknowledgeProctoringAlert(al.id, currentUser.id); loadAllData(); }}
                          className="clay-pill px-2.5 py-1.5 text-[11px] font-bold text-slate-600 cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Official Institutional Examination Schedule Banner (Admin-Controlled, Synced) */}
          <div className="clay-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4 border-amber-400">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="clay-icon-tile w-11 h-11 bg-gradient-to-br from-amber-400 to-orange-500 text-white shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                    Upcoming Official Examination
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                    <Lock className="w-3 h-3 text-indigo-500" /> Decided Exclusively by Admin
                  </span>
                </div>
                <h3 className="font-extrabold text-sm sm:text-base text-indigo-950 mt-1">
                  {masterExamSchedule.title} — {masterExamSchedule.courseName}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">{masterExamSchedule.instructions}</p>
              </div>
            </div>
            <div className="clay-inset px-4 py-2.5 text-left sm:text-right shrink-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Scheduled Window</div>
              <div className="text-sm sm:text-base font-extrabold text-indigo-950">{masterExamSchedule.formattedDateTime}</div>
              <div className="text-[11px] text-slate-500">{masterExamSchedule.durationMinutes} mins</div>
            </div>
          </div>

          {/* Top Metric Grid — 4 Dynamic Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {/* Card 1: Pending Submissions (Hero Clay Card) */}
            <div className="clay-hero p-5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-100/90">Pending Submissions</span>
                  <div className="mt-2 text-2xl font-extrabold">
                    {submissionsAwaitingEvaluation} to Mark • {pendingStudentAttemptsCount} In-Progress
                  </div>
                  <div className="text-xs text-indigo-100 mt-1">{totalPendingSubmissions} total pending actions</div>
                </div>
                <div className="clay-icon-tile w-11 h-11 bg-white/20 text-white shrink-0">
                  <Inbox className="w-5 h-5" />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/20 text-white">
                  Awaiting Evaluation: {submissionsAwaitingEvaluation}
                </span>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-950/35 text-indigo-100">
                  In-Progress Attempts: {pendingStudentAttemptsCount}
                </span>
              </div>

              <div className="mt-4 flex items-end justify-between gap-3">
                <div className="flex items-end gap-1.5 h-7" aria-hidden="true">
                  <span className="w-2 rounded-full bg-white/40 h-3" />
                  <span className="w-2 rounded-full bg-white/55 h-5" />
                  <span className="w-2 rounded-full bg-white/45 h-4" />
                  <span className="w-2 rounded-full bg-white/75 h-6" />
                  <span className="w-2 rounded-full bg-amber-300 h-7" />
                </div>
                <button
                  onClick={() => handleTabChange('submissions')}
                  className="text-xs font-bold text-amber-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer"
                >
                  <span>Go to Submissions</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Card 2: Total Assignments Created */}
            <div
              onClick={() => handleTabChange('create-set')}
              className="clay-card clay-card-hover p-5 flex flex-col justify-between cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Assignments Created</span>
                  <div className="mt-2 text-2xl font-extrabold text-indigo-950">
                    {totalAssignmentsCreated} Items Authored
                  </div>
                </div>
                <div className="clay-icon-tile w-11 h-11 bg-gradient-to-br from-emerald-400 to-teal-600 text-white shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-5 flex items-center gap-2.5">
                <span className="clay-pill px-3 py-1 text-xs font-bold text-emerald-700">{publishedCount} Published</span>
                <span className="clay-pill px-3 py-1 text-xs font-bold text-amber-700">{draftCount} Drafts</span>
              </div>
            </div>

            {/* Card 3: Course Overview (Admin-Synced Active Courses) */}
            <div className="clay-card clay-card-hover p-5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Course Overview</span>
                  <div className="text-sm font-bold text-indigo-950 mt-0.5">{courses.length} Active Institute Tracks</div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">Synced</span>
              </div>
              <div className="grid grid-cols-2 gap-2 max-h-24 overflow-y-auto pr-1">
                {courses.map(c => {
                  return (
                    <button
                      key={c.id}
                      onClick={() => setViewingCourse(c)}
                      className="clay-inset px-2.5 py-1.5 flex items-center justify-between text-left hover:bg-white cursor-pointer"
                      title="View Course Sections & Author Content"
                    >
                      <span className="text-[11px] font-bold text-indigo-950 truncate">{c.name}</span>
                      <span className="text-[10px] font-semibold text-indigo-600 shrink-0 ml-1">View</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card 4: Total Number of Students */}
            <div
              onClick={() => handleTabChange('reports')}
              className="clay-card clay-card-hover p-5 flex flex-col justify-between cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Number of Students</span>
                  <div className="mt-2 text-3xl font-extrabold text-indigo-950">{totalEnrolledStudents} Students</div>
                </div>
                <div className="clay-icon-tile w-11 h-11 bg-gradient-to-br from-rose-400 to-pink-600 text-white shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                  <span className="text-emerald-700 flex items-center gap-1">
                    <TrendingUp className="w-3.5 h-3.5" />
                    {assignedStudents.length} assigned learners
                  </span>
                  <span className="text-slate-500">{submissions.length + assignmentSubmissions.length} Submissions</span>
                </div>
                <div className="progress-track h-2.5">
                  <div className="progress-fill h-full" style={{ width: '0%' }} />
                </div>
              </div>
            </div>
          </div>

          {/* My Assigned Cohort & Batch Students (Strictly Scoped) */}
          <div className="clay-card p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-indigo-950">
                  My Assigned Cohort &amp; Batch Students ({assignedStudents.length})
                </h2>
                <p className="text-xs text-slate-500">
                  {currentUser.batchName ? `Assigned Batch: ${currentUser.batchName} • ` : ''}
                  Only students in your assigned cohort/batch are visible here.
                </p>
              </div>
            </div>
            {assignedStudents.length === 0 ? (
              <p className="text-xs text-slate-500">No students are currently assigned to your cohort or batch.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {assignedStudents.map(st => (
                  <div key={st.id} className="clay-subcard p-3.5 rounded-2xl flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-indigo-950 truncate">{st.displayName}</div>
                      <div className="text-[11px] text-slate-500 truncate">{st.email}</div>
                    </div>
                    {st.batchName && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold shrink-0">
                        {st.batchName}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Available Institute Courses Directory (Read-only Metadata; Academic Content Creation Allowed) */}
          <div className="clay-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="clay-icon-tile w-9 h-9 bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-indigo-950">Available Courses (Managed by Admin)</h2>
                  <p className="text-xs text-slate-500">Open any course to view Admin curriculum sections, or author assessments &amp; assignments</p>
                </div>
              </div>
              <span className="clay-pill px-3 py-1 text-xs font-bold text-indigo-700">
                {courses.length} Active Courses Synchronized
              </span>
            </div>

            {loading ? (
              <div className="p-6 text-center text-xs text-slate-500">Syncing courses...</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {courses.map(course => {
                  const setsForCourse = examSets.filter(e => e.courseId === course.id).length;
                  const assignsForCourse = assignments.filter(a => a.courseId === course.id).length;
                  return (
                    <div key={course.id} className="clay-inset p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 truncate">{course.category}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 uppercase">{course.status}</span>
                        </div>
                        <h3 className="font-extrabold text-sm text-indigo-950">{course.name}</h3>
                        <p className="text-xs text-slate-600 line-clamp-2 mt-1">{course.description}</p>
                        <div className="flex items-center gap-3 text-[11px] font-semibold text-indigo-700 mt-2.5">
                          <span>{setsForCourse} Question Sets</span>
                          <span>•</span>
                          <span>{assignsForCourse} Assignments</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-2 border-t border-indigo-200/50">
                        <button
                          onClick={() => setViewingCourse(course)}
                          className="clay-btn-secondary flex-1 py-2 text-xs flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Open Course</span>
                        </button>
                        <button
                          onClick={() => {
                            setSelectedCourseId(course.id);
                            setAssignCourseId(course.id);
                            handleTabChange('create-set');
                          }}
                          className="clay-btn-primary px-3 py-2 text-xs cursor-pointer"
                          title="Create Assessment or Assignment"
                        >
                          + Add Work
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Admin-Assigned Student Cohort Roster (Live Synced) */}
          <div className="clay-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-indigo-950">Admin-Assigned Students ({assignedStudents.length})</h2>
                <p className="text-xs text-slate-600">Students explicitly assigned to you by the Platform Administrator appear here immediately</p>
              </div>
              <span className="clay-pill px-3 py-1 text-xs font-bold text-indigo-700">Assigned Cohort Sync</span>
            </div>
            {assignedStudents.length === 0 ? (
              <div className="clay-inset p-4 text-xs text-slate-500">
                No newly registered students have been assigned specifically to your cohort yet. When the Admin assigns a student to you, they will appear here automatically.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {assignedStudents.map(st => (
                  <div key={st.id} className="clay-inset p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {st.displayName.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-indigo-950 truncate">{st.displayName}</div>
                        <div className="text-[11px] text-slate-500 truncate">{st.email}</div>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${st.status === 'locked' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                      {st.status === 'locked' ? 'Locked' : 'Active'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Lower Section — Upcoming Exam Schedules & Recent Activity Submissions Feed */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Upcoming Examination Timetable */}
            <div className="lg:col-span-5 clay-card p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="clay-icon-tile w-9 h-9 bg-gradient-to-br from-sky-400 to-blue-600 text-white">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-indigo-950">Upcoming Examinations &amp; Sets</h2>
                  <p className="text-xs text-slate-500">Recent authored tests and live schedules</p>
                </div>
              </div>

              <div className="space-y-3">
                {recentExams.length === 0 ? (
                  <div className="clay-inset p-5 text-center text-xs text-slate-500">
                    No question sets authored yet. Click &ldquo;+ Create New Question Set&rdquo; to publish one.
                  </div>
                ) : (
                  recentExams.map(ex => (
                    <div key={ex.id} className="clay-inset p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-indigo-950 truncate">{ex.title}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            ex.status === 'draft' ? 'bg-amber-100 text-amber-700' : 'bg-indigo-100 text-indigo-700'
                          }`}>{ex.status}</span>
                        </div>
                        <div className="text-xs text-slate-600 mt-1">
                          {ex.courseName} • {ex.totalMarks} Marks ({ex.questions.length} Q)
                        </div>
                      </div>
                      <button
                        onClick={() => handleLoadExamForEdit(ex)}
                        className="clay-pill px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-white cursor-pointer shrink-0"
                      >
                        Edit
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Recent Submissions Feed (Recent Activity) */}
            <div className="lg:col-span-7 clay-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="clay-icon-tile w-9 h-9 bg-gradient-to-br from-violet-500 to-indigo-600 text-white">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-indigo-950">Recent Submissions &amp; Activity</h2>
                    <p className="text-xs text-slate-500">Real-time student assessment &amp; assignment turn-ins</p>
                  </div>
                </div>
                <button
                  onClick={() => handleTabChange('submissions')}
                  className="clay-btn-secondary px-3.5 py-1.5 text-xs cursor-pointer"
                >
                  View Full Queue
                </button>
              </div>

              <div className="space-y-3">
                {recentCombinedFeed.length === 0 ? (
                  <div className="clay-inset p-6 text-center text-xs text-slate-500">
                    No student submissions received yet. Student work will appear here automatically.
                  </div>
                ) : (
                  recentCombinedFeed.map(item => (
                    <div key={`${item.kind}-${item.id}`} className="clay-inset p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                          {item.studentName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-indigo-950 truncate">{item.studentName}</div>
                          <div className="text-xs text-slate-600 truncate">
                            {item.courseName} • {item.title} • {new Date(item.submittedAt).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="clay-pill px-3 py-1 text-xs font-bold text-indigo-800">{item.scoreText}</span>
                        <button
                          onClick={() => {
                            if (item.kind === 'exam') setSelectedSubmission(item.rawExam);
                            else {
                              setSelectedAssignmentSub(item.rawAssign);
                              setAssignGradeMarks(item.rawAssign.obtainedMarks ?? item.rawAssign.maxMarks);
                              setAssignGradeFeedback(item.rawAssign.feedback || '');
                            }
                            handleTabChange('submissions');
                          }}
                          className="clay-btn-primary px-3.5 py-1.5 text-xs cursor-pointer"
                        >
                          Evaluate
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2: CREATE QUESTION SET & ASSIGNMENTS STUDIO
          ========================================================================= */}
      {activeTab === 'create-set' && (
        <div className="space-y-6">
          {/* Header & Mode Switcher */}
          <div className="clay-card p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-indigo-950">
                {authorMode === 'exam' ? 'Create New Examination / Question Set' : 'Create & Manage Course Assignments'}
              </h1>
              <p className="text-sm text-slate-600 mt-0.5">
                {authorMode === 'exam'
                  ? 'Configure exam schedule, duration, marking scheme, and MCQ questions (draft or published)'
                  : 'Create practical assignments with submission deadlines — published items trigger instant student notifications'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="clay-inset p-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAuthorMode('exam')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${authorMode === 'exam' ? 'clay-tab-active' : 'clay-tab-idle'}`}
                >
                  Question Set / Assessment
                </button>
                <button
                  type="button"
                  onClick={() => setAuthorMode('assignment')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${authorMode === 'assignment' ? 'clay-tab-active' : 'clay-tab-idle'}`}
                >
                  Practical Assignment
                </button>
              </div>
              {authorMode === 'exam' && (
                <div className="clay-hero px-4 py-2.5 rounded-2xl flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-300" />
                  <span className="text-sm font-bold">Total Marks: {totalCalculatedMarks}</span>
                </div>
              )}
            </div>
          </div>

          {createSetError && (
            <div className="clay-card p-4 border-rose-300 bg-rose-50 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{createSetError}</span>
            </div>
          )}

          {authorMode === 'exam' ? (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Left 8 Cols: Card 1 Exam Settings + Card 2 Question Authoring Workspace */}
                <div className="xl:col-span-8 space-y-6">
                  {/* Card 1 — Exam Settings */}
                  <div className="clay-card p-6 space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-indigo-100">
                      <div className="flex items-center gap-2.5">
                        <div className="clay-icon-tile w-8 h-8 bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
                          <SlidersHorizontal className="w-4 h-4" />
                        </div>
                        <h2 className="text-base font-bold text-indigo-950">
                          {editingExamId ? 'Editing Existing Assessment' : 'Card 1 — Exam Settings'}
                        </h2>
                      </div>
                      {editingExamId && (
                        <button
                          type="button"
                          onClick={() => { setEditingExamId(null); setExamTitle(''); }}
                          className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Cancel Edit (New Exam)
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="md:col-span-2">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Question Paper Title *</label>
                        <input
                          type="text"
                          value={examTitle}
                          onChange={(e) => setExamTitle(e.target.value)}
                          placeholder="e.g., SQL Advanced Joins & Aggregations Pilot Exam"
                          className="clay-input w-full px-4 py-2.5 text-sm font-medium text-indigo-950"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Select Course *</label>
                        <select
                          value={selectedCourseId}
                          onChange={(e) => setSelectedCourseId(e.target.value)}
                          className="clay-input w-full px-4 py-2.5 text-sm font-medium text-indigo-950"
                        >
                          {courses.map(c => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Select Relevant Section</label>
                        <input
                          type="text"
                          value={selectedSectionName}
                          onChange={(e) => setSelectedSectionName(e.target.value)}
                          placeholder="e.g., Section 2: SQL Mastery"
                          className="clay-input w-full px-4 py-2.5 text-sm font-medium text-indigo-950"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Examination Date *</label>
                        <input
                          type="date"
                          value={scheduledDate}
                          onChange={(e) => setScheduledDate(e.target.value)}
                          className="clay-input w-full px-4 py-2.5 text-sm font-medium text-indigo-950"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Start Time *</label>
                          <input
                            type="time"
                            value={startTime}
                            onChange={(e) => setStartTime(e.target.value)}
                            className="clay-input w-full px-3 py-2.5 text-sm font-medium text-indigo-950"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Duration (Min)</label>
                          <input
                            type="number"
                            min={5}
                            max={240}
                            value={durationMinutes}
                            onChange={(e) => setDurationMinutes(Number(e.target.value))}
                            className="clay-input w-full px-3 py-2.5 text-sm font-medium text-indigo-950"
                          />
                        </div>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Results &amp; Answer Key Release Policy</label>
                        <select
                          value={resultsReleasePolicy}
                          onChange={(e) => setResultsReleasePolicy(e.target.value as any)}
                          className="clay-input w-full px-4 py-2.5 text-sm font-medium text-indigo-950"
                        >
                          <option value="immediately">Immediately after candidate submits</option>
                          <option value="after_window_close">After entire examination schedule window closes</option>
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Examination Instructions</label>
                        <textarea
                          rows={2}
                          value={instructions}
                          onChange={(e) => setInstructions(e.target.value)}
                          className="clay-input w-full px-4 py-2.5 text-sm font-medium text-indigo-950"
                        />
                      </div>

                      {/* Assessment Security & Camera Proctoring Configuration */}
                      <div className="md:col-span-2 clay-inset p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                            Security &amp; Camera Proctoring Configuration
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500">
                            Shared limit across camera + browser events
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                          <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white/80 font-semibold text-indigo-950 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={cameraMonitoringEnabled}
                              onChange={(e) => setCameraMonitoringEnabled(e.target.checked)}
                              className="w-4 h-4 accent-indigo-600"
                            />
                            <span>Camera Face Monitoring</span>
                          </label>
                          <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white/80 font-semibold text-indigo-950 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={deviceDetectionEnabled}
                              onChange={(e) => setDeviceDetectionEnabled(e.target.checked)}
                              className="w-4 h-4 accent-indigo-600"
                            />
                            <span>Phone &amp; Device Detection</span>
                          </label>
                          <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white/80 font-semibold text-indigo-950 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={fullscreenMonitoringEnabled}
                              onChange={(e) => setFullscreenMonitoringEnabled(e.target.checked)}
                              className="w-4 h-4 accent-indigo-600"
                            />
                            <span>Fullscreen Enforcement</span>
                          </label>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Max Warnings</label>
                            <input
                              type="number"
                              min={1}
                              max={10}
                              value={maxWarnings}
                              onChange={(e) => setMaxWarnings(Math.max(1, Number(e.target.value)))}
                              className="clay-input w-full px-3 py-1.5 text-xs font-bold text-indigo-950"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Head Movement Sensitivity</label>
                            <select
                              value={headMovementSensitivity}
                              onChange={(e) => setHeadMovementSensitivity(e.target.value as ProctoringSensitivity)}
                              className="clay-input w-full px-3 py-1.5 text-xs font-bold text-indigo-950"
                            >
                              <option value="low">Low (Wide Tolerance)</option>
                              <option value="medium">Medium (Balanced)</option>
                              <option value="high">High (Strict)</option>
                            </select>
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-xs font-semibold text-indigo-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={autoSubmitOnWarningLimit}
                            onChange={(e) => setAutoSubmitOnWarningLimit(e.target.checked)}
                            className="w-4 h-4 accent-indigo-600"
                          />
                          <span>Automatically submit assessment when warning limit ({maxWarnings}/{maxWarnings}) is reached</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Card 2 — Question Authoring Workspace */}
                  <div className="clay-card p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-indigo-100">
                      <div className="flex items-center gap-2.5">
                        <div className="clay-icon-tile w-8 h-8 bg-gradient-to-br from-amber-400 to-orange-500 text-white">
                          <HelpCircle className="w-4 h-4" />
                        </div>
                        <h2 className="text-base font-bold text-indigo-950">
                          {editingQuestionIdx !== null ? `Editing Question #${editingQuestionIdx + 1}` : `Question #${questionsList.length + 1}`}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={handleOpenAddQuestion}
                        className="clay-btn-secondary px-3.5 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ Add Question</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                      <div className="md:col-span-9">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                          Question Prompt (Supports SQL / Python Snippets)
                        </label>
                        <textarea
                          rows={4}
                          value={currentQuestionText}
                          onChange={(e) => setCurrentQuestionText(e.target.value)}
                          placeholder="Write your question or paste a SQL/Python snippet..."
                          className="clay-input w-full px-4 py-3 text-sm font-mono text-indigo-950"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Marks Assigned</label>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={currentQuestionMarks}
                          onChange={(e) => setCurrentQuestionMarks(Number(e.target.value))}
                          className="clay-input w-full px-4 py-3 text-base font-bold text-indigo-950"
                        />
                      </div>
                    </div>

                    {/* Four Mandatory Option Fields (All 4 Required) */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Multiple Choice Options</span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold">All 4 Required</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {[
                          { label: 'Option A', val: currentOptionA, set: setCurrentOptionA },
                          { label: 'Option B', val: currentOptionB, set: setCurrentOptionB },
                          { label: 'Option C', val: currentOptionC, set: setCurrentOptionC },
                          { label: 'Option D', val: currentOptionD, set: setCurrentOptionD },
                        ].map(o => (
                          <div key={o.label}>
                            <label className="block text-xs font-bold text-slate-600 mb-1">{o.label}</label>
                            <input
                              type="text"
                              value={o.val}
                              onChange={(e) => o.set(e.target.value)}
                              placeholder={`Enter ${o.label}`}
                              className="clay-input w-full px-4 py-2.5 text-sm text-indigo-950"
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Select Correct Answer Radio Group + Security Badge */}
                    <div className="clay-inset p-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <span className="block text-xs font-bold uppercase tracking-wider text-indigo-900 mb-2">
                          Select Correct Answer
                        </span>
                        <div className="flex flex-wrap items-center gap-4">
                          {(['A', 'B', 'C', 'D'] as const).map(lbl => (
                            <label key={lbl} className="flex items-center gap-2 text-sm font-semibold text-indigo-950 cursor-pointer">
                              <input
                                type="radio"
                                name="correct-answer-radio"
                                checked={currentCorrectAnswer === lbl}
                                onChange={() => setCurrentCorrectAnswer(lbl)}
                                className="w-4 h-4 accent-indigo-600"
                              />
                              <span>Option {lbl}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                      <div className="clay-pill px-3.5 py-2 flex items-center gap-2 text-xs font-semibold text-emerald-700">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Encrypted key • Never sent to students before submission</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => handleSaveQuestion(false)}
                        className="clay-btn-secondary px-4 py-2.5 text-xs sm:text-sm cursor-pointer"
                      >
                        Save Current Question
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveQuestion(true)}
                        className="clay-btn-primary px-5 py-2.5 text-xs sm:text-sm cursor-pointer"
                      >
                        {"Save & Add Another Question"}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right 4 Cols: Authored Questions Tray & Existing Papers */}
                <div className="xl:col-span-4 space-y-6">
                  <div className="clay-card p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-bold text-indigo-950">Authored Questions Tray</h2>
                        <p className="text-xs text-slate-500">Click edit or delete saved items</p>
                      </div>
                      <span className="clay-pill px-3 py-1 text-xs font-bold text-indigo-700">
                        {questionsList.length} Questions
                      </span>
                    </div>

                    <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                      {questionsList.map((q, idx) => (
                        <div key={q.id || idx} className="clay-inset p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-extrabold text-indigo-700">
                              Q{idx + 1} • {q.marks} Marks • Ans: {q.correctAnswer}
                            </span>
                            <div className="flex items-center gap-1">
                              {idx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const copy = [...questionsList];
                                    [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                                    setQuestionsList(copy);
                                  }}
                                  className="p-1 rounded-lg hover:bg-white text-slate-600 cursor-pointer"
                                  title="Move Up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleEditQuestion(idx)}
                                className="p-1 rounded-lg hover:bg-white text-indigo-600 cursor-pointer"
                                title="Edit"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteQuestion(idx)}
                                className="p-1 rounded-lg hover:bg-white text-rose-600 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-indigo-950 font-medium line-clamp-2">{q.questionText}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Existing Authored Question Sets */}
                  <div className="clay-card p-6 space-y-3">
                    <h3 className="text-sm font-bold text-indigo-950">Existing Question Papers ({examSets.length})</h3>
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {examSets.length === 0 ? (
                        <p className="text-xs text-slate-500">None created yet.</p>
                      ) : (
                        examSets.map(ex => (
                          <div key={ex.id} className="clay-inset p-3 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <div className="font-bold text-indigo-950 truncate">{ex.title}</div>
                              <div className="text-[11px] text-slate-500">{ex.courseName} • {ex.status.toUpperCase()}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleLoadExamForEdit(ex)}
                              className="clay-btn-secondary px-2.5 py-1 text-[11px] cursor-pointer shrink-0"
                            >
                              Edit
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Sticky Action Bar */}
              <div className="clay-card p-4 sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs font-semibold text-slate-600 flex items-center gap-2">
                  <Info className="w-4 h-4 text-indigo-600" />
                  <span>Total: {totalCalculatedMarks} Marks • {questionsList.length} Questions</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowPreviewModal(true)}
                    disabled={questionsList.length === 0}
                    className="clay-btn-secondary px-4 py-2.5 text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <Eye className="w-4 h-4" />
                    <span>Preview Question Paper</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePublishQuestionPaper(true)}
                    className="clay-btn-secondary px-4 py-2.5 text-xs sm:text-sm cursor-pointer"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePublishQuestionPaper(false)}
                    className="clay-btn-amber px-5 py-2.5 text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <Rocket className="w-4 h-4" />
                    <span>Publish Examination Set</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* PRACTICAL ASSIGNMENTS CREATOR */
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-7 clay-card p-6 space-y-4">
                <h2 className="text-base font-bold text-indigo-950">
                  {editingAssignmentId ? 'Edit Course Assignment' : 'Create Course Assignment'}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Assignment Title *</label>
                    <input
                      type="text"
                      value={assignTitle}
                      onChange={(e) => setAssignTitle(e.target.value)}
                      placeholder="e.g., Retail Cohort Retention SQL Lab"
                      className="clay-input w-full px-4 py-2.5 text-sm font-medium text-indigo-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Associated Course *</label>
                    <select
                      value={assignCourseId}
                      onChange={(e) => setAssignCourseId(e.target.value)}
                      className="clay-input w-full px-4 py-2.5 text-sm font-medium text-indigo-950"
                    >
                      {courses.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Deadline *</label>
                      <input
                        type="date"
                        value={assignDueDate}
                        onChange={(e) => setAssignDueDate(e.target.value)}
                        className="clay-input w-full px-3 py-2.5 text-sm text-indigo-950"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Max Marks</label>
                      <input
                        type="number"
                        min={5}
                        max={200}
                        value={assignMaxMarks}
                        onChange={(e) => setAssignMaxMarks(Number(e.target.value))}
                        className="clay-input w-full px-3 py-2.5 text-sm font-bold text-indigo-950"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Short Description</label>
                    <input
                      type="text"
                      value={assignDesc}
                      onChange={(e) => setAssignDesc(e.target.value)}
                      placeholder="Brief topic summary"
                      className="clay-input w-full px-4 py-2.5 text-sm text-indigo-950"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Instructions for Students</label>
                    <textarea
                      rows={3}
                      value={assignInstructions}
                      onChange={(e) => setAssignInstructions(e.target.value)}
                      placeholder="Upload requirements, rubric, and allowed file formats..."
                      className="clay-input w-full px-4 py-2.5 text-sm text-indigo-950"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleSaveAssignmentAction('draft')}
                    className="clay-btn-secondary px-4 py-2.5 text-xs sm:text-sm cursor-pointer"
                  >
                    Save as Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveAssignmentAction('published')}
                    className="clay-btn-primary px-5 py-2.5 text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <Rocket className="w-4 h-4" />
                    <span>Publish Assignment &amp; Notify Students</span>
                  </button>
                </div>
              </div>

              <div className="xl:col-span-5 clay-card p-6 space-y-4">
                <h3 className="text-base font-bold text-indigo-950">Course Assignments ({assignments.length})</h3>
                <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                  {assignments.length === 0 ? (
                    <div className="clay-inset p-6 text-center text-xs text-slate-500">
                      No assignments created yet.
                    </div>
                  ) : (
                    assignments.map(a => (
                      <div key={a.id} className="clay-inset p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-indigo-950">{a.title}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            a.status === 'published' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                          }`}>{a.status}</span>
                        </div>
                        <p className="text-xs text-slate-600">{a.courseName} • Due: {a.dueDate} • {a.maxMarks} Marks</p>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAssignmentId(a.id);
                              setAssignTitle(a.title);
                              setAssignCourseId(a.courseId);
                              setAssignDesc(a.description);
                              setAssignInstructions(a.instructions);
                              setAssignDueDate(a.dueDate);
                              setAssignMaxMarks(a.maxMarks);
                            }}
                            className="clay-btn-secondary px-3 py-1 text-[11px] cursor-pointer"
                          >
                            Edit
                          </button>
                          {a.status === 'draft' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await saveTrainerAssignment({ ...a, status: 'published' });
                                await loadAllData();
                                showToast(`Published "${a.title}"!`);
                              }}
                              className="clay-btn-primary px-3 py-1 text-[11px] cursor-pointer"
                            >
                              Publish Now
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Preview Question Paper Modal */}
          {showPreviewModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-indigo-950/35 backdrop-blur-sm animate-in fade-in">
              <div className="clay-card max-w-3xl w-full p-6 sm:p-8 space-y-5 max-h-[88vh] overflow-y-auto">
                <div className="flex items-start justify-between pb-3 border-b border-indigo-100">
                  <div>
                    <span className="clay-pill px-3 py-1 text-[11px] font-bold text-indigo-700">Question Paper Preview</span>
                    <h3 className="text-xl font-extrabold text-indigo-950 mt-2">{examTitle || 'Untitled Assessment'}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {courses.find(c => c.id === selectedCourseId)?.name || 'MS Data Analytics'} • {scheduledDate} at {startTime} • {durationMinutes} mins
                    </p>
                  </div>
                  <button onClick={() => setShowPreviewModal(false)} className="clay-btn-secondary w-9 h-9 flex items-center justify-center cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {instructions && (
                  <div className="clay-inset p-3.5 text-xs text-indigo-950"><strong>Instructions:</strong> {instructions}</div>
                )}
                <div className="space-y-3">
                  {questionsList.map((q, i) => (
                    <div key={i} className="clay-inset p-4 space-y-2 text-xs">
                      <div className="flex justify-between font-bold text-indigo-700">
                        <span>Question #{i + 1}</span>
                        <span>{q.marks} Marks</span>
                      </div>
                      <p className="text-sm font-semibold text-indigo-950">{q.questionText}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map(opt => (
                          <div key={opt.label} className="p-2 rounded-xl bg-white/80 text-indigo-950 font-medium">
                            <strong>{opt.label}.</strong> {opt.text}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 3: SUBMISSIONS — Evaluation & Score Override Queue
          ========================================================================= */}
      {activeTab === 'submissions' && (
        <div className="space-y-6">
          <div className="clay-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-indigo-950">Student Submissions &amp; Evaluation Queue</h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Live assessment &amp; assignment turn-ins — review answers, apply audited score overrides, and evaluate uploaded lab work
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={subCourseFilter}
                  onChange={(e) => setSubCourseFilter(e.target.value)}
                  className="clay-input px-3.5 py-2 text-xs font-bold text-indigo-950"
                >
                  <option value="all">All Courses</option>
                  {courses.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select
                  value={subStatusFilter}
                  onChange={(e) => setSubStatusFilter(e.target.value)}
                  className="clay-input px-3.5 py-2 text-xs font-bold text-indigo-950"
                >
                  <option value="all">All Statuses</option>
                  <option value="evaluated">Evaluated</option>
                  <option value="pending">Pending Review</option>
                </select>
                <div className="relative w-64">
                  <Search className="w-4 h-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={subSearchQuery}
                    onChange={(e) => setSubSearchQuery(e.target.value)}
                    placeholder="Search student name or email..."
                    className="clay-input w-full pl-10 pr-4 py-2 text-xs font-medium text-indigo-950"
                  />
                </div>
              </div>
            </div>

            {/* Type Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all', label: `All Submissions (${submissions.length + assignmentSubmissions.length})` },
                { id: 'exams', label: `Assessments (${submissions.length})` },
                { id: 'assignments', label: `Assignments (${assignmentSubmissions.length})` },
              ].map(p => (
                <button
                  key={p.id}
                  onClick={() => setSubTypeFilter(p.id as any)}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-all ${
                    subTypeFilter === p.id ? 'clay-tab-active' : 'clay-pill text-indigo-900'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Submissions Table */}
          <div className="clay-card p-5 overflow-x-auto">
            {submissions.length + assignmentSubmissions.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <CheckSquare className="w-10 h-10 text-indigo-300 mx-auto" />
                <h4 className="font-bold text-indigo-950 text-base">No Student Submissions Yet</h4>
                <p className="text-xs text-slate-500">Student submissions will appear here automatically without manual refresh.</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead>
                  <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-indigo-100">
                    <th className="py-3 px-4">Student Name &amp; Email</th>
                    <th className="py-3 px-4">Type &amp; Course</th>
                    <th className="py-3 px-4">Title</th>
                    <th className="py-3 px-4">Submitted Time</th>
                    <th className="py-3 px-4">Marks / File</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-indigo-100/70 text-sm">
                  {subTypeFilter !== 'assignments' && submissions
                    .filter(s => subCourseFilter === 'all' || s.courseId === subCourseFilter)
                    .filter(s => subStatusFilter === 'all' || s.evaluationStatus === subStatusFilter)
                    .filter(s => !subSearchQuery.trim() || s.studentName.toLowerCase().includes(subSearchQuery.toLowerCase()) || s.studentEmail.toLowerCase().includes(subSearchQuery.toLowerCase()))
                    .map(sub => (
                      <tr key={`ex-${sub.id}`} className="hover:bg-indigo-50/40 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-indigo-950">{sub.studentName}</div>
                          <div className="text-xs text-slate-500 font-mono">{sub.studentEmail}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 mr-1.5">EXAM</span>
                          <span className="text-xs font-semibold text-indigo-950">{sub.courseName}</span>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-indigo-950">{sub.examinationTitle}</td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">{new Date(sub.submittedAt).toLocaleString()}</td>
                        <td className="py-3.5 px-4 font-bold text-indigo-950">
                          {sub.obtainedMarks} / {sub.totalMarks} ({sub.percentage}%)
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                            sub.evaluationStatus === 'evaluated' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                          }`}>{sub.evaluationStatus}</span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => setSelectedSubmission(sub)}
                            className="clay-btn-primary px-3.5 py-2 text-xs cursor-pointer"
                          >
                            Review &amp; Grade
                          </button>
                        </td>
                      </tr>
                    ))}

                  {subTypeFilter !== 'exams' && assignmentSubmissions
                    .filter(s => subCourseFilter === 'all' || s.courseId === subCourseFilter)
                    .filter(s => subStatusFilter === 'all' || s.evaluationStatus === subStatusFilter)
                    .filter(s => !subSearchQuery.trim() || s.studentName.toLowerCase().includes(subSearchQuery.toLowerCase()) || s.studentEmail.toLowerCase().includes(subSearchQuery.toLowerCase()))
                    .map(asub => (
                      <tr key={`asg-${asub.id}`} className="hover:bg-indigo-50/40 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-indigo-950">{asub.studentName}</div>
                          <div className="text-xs text-slate-500 font-mono">{asub.studentEmail}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 mr-1.5">LAB</span>
                          <span className="text-xs font-semibold text-indigo-950">{asub.courseName}</span>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-indigo-950">{asub.assignmentTitle}</td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">{new Date(asub.submittedAt).toLocaleString()}</td>
                        <td className="py-3.5 px-4 text-xs font-bold text-indigo-950">
                          {asub.obtainedMarks !== undefined ? `${asub.obtainedMarks} / ${asub.maxMarks}` : asub.fileName}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                            asub.evaluationStatus === 'evaluated' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                          }`}>{asub.evaluationStatus}</span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => {
                              setSelectedAssignmentSub(asub);
                              setAssignGradeMarks(asub.obtainedMarks ?? asub.maxMarks);
                              setAssignGradeFeedback(asub.feedback || '');
                            }}
                            className="clay-btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                          >
                            Grade Lab Work
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Slide-Over Inspection Drawer: Exam Itemized Review & Score Override */}
          {selectedSubmission && (
            <>
              <div onClick={() => setSelectedSubmission(null)} className="fixed inset-0 z-40 bg-indigo-950/30 backdrop-blur-sm" />
              <aside className="fixed top-0 right-0 z-50 h-full w-full max-w-2xl bg-[#F4F2FF] shadow-2xl border-l border-white/80 flex flex-col animate-in slide-in-from-right duration-200">
                <div className="p-6 border-b border-indigo-100 bg-white/80 flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-extrabold text-indigo-950">{selectedSubmission.studentName}</h2>
                    <p className="text-xs font-medium text-slate-600">
                      {selectedSubmission.examinationTitle} • {selectedSubmission.obtainedMarks}/{selectedSubmission.totalMarks} ({selectedSubmission.percentage}%)
                    </p>
                  </div>
                  <button onClick={() => setSelectedSubmission(null)} className="clay-btn-secondary w-9 h-9 flex items-center justify-center cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Summary Badges */}
                <div className="px-6 pt-4 grid grid-cols-3 gap-3 text-center text-xs">
                  <div className="clay-inset p-2.5 font-bold text-emerald-700">Correct: {selectedSubmission.correctCount}</div>
                  <div className="clay-inset p-2.5 font-bold text-rose-700">Incorrect: {selectedSubmission.incorrectCount}</div>
                  <div className="clay-inset p-2.5 font-bold text-slate-600">Unanswered: {selectedSubmission.unansweredCount}</div>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  {/* Proctoring Security Audit, Chronological Violations & Snapshots */}
                  {(() => {
                    const vioLogs = getViolationsByExamAndStudent(
                      selectedSubmission.examinationId,
                      selectedSubmission.studentId,
                      currentUser.role,
                      currentUser.id
                    );
                    const subReason = selectedSubmission.submissionReason || 'normal';
                    const warnCount = selectedSubmission.warningsCount ?? vioLogs.length;
                    const maxW = selectedSubmission.maxWarnings ?? 3;
                    return (
                      <div className="clay-card p-4 space-y-3 border border-indigo-200/60">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                            Proctoring Audit &amp; Violation Evidence
                          </h3>
                          <div className="flex items-center gap-2 text-[11px] font-bold">
                            <span className={`px-2.5 py-0.5 rounded-full ${
                              subReason === 'warning_limit'
                                ? 'bg-rose-100 text-rose-800'
                                : subReason === 'time_expired'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}>
                              Mode: {subReason === 'warning_limit' ? 'Auto-Submitted (Warning Limit)' : subReason === 'time_expired' ? 'Auto-Submitted (Timer Expired)' : 'Normal Submission'}
                            </span>
                            <span className="clay-pill px-2.5 py-0.5 text-indigo-800">
                              Warnings: {warnCount}/{maxW}
                            </span>
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium">
                          Started: {new Date(selectedSubmission.startedAt).toLocaleString()} • Submitted: {new Date(selectedSubmission.submittedAt).toLocaleString()}
                        </div>
                        {vioLogs.length === 0 ? (
                          <div className="clay-inset p-3 text-xs text-emerald-700 font-semibold">
                            No camera or browser proctoring violations recorded for this attempt.
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {vioLogs.map(v => (
                              <div key={v.id} className="clay-inset p-3 space-y-2 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-extrabold text-rose-700">
                                    Warning {v.warningNumber}/{v.maxWarnings} • {v.source.toUpperCase()} ({v.violationType === 'phone_detected' ? 'Phone Detected' : v.violationType === 'unauthorized_device' ? 'Unauthorized Device' : v.violationType})
                                  </span>
                                  <span className="font-mono text-[11px] text-slate-500">{v.dateStr} {v.timeStr}</span>
                                </div>
                                <p className="text-indigo-950 font-medium">{v.description}</p>
                                {v.snapshotDataUrl && (
                                  <div className="pt-1">
                                    <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Captured Camera Violation Snapshot:</div>
                                    <img
                                      src={v.snapshotDataUrl}
                                      alt={`Violation ${v.warningNumber} snapshot`}
                                      className="w-44 rounded-xl border border-indigo-200 shadow-xs"
                                    />
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  {selectedSubmission.answers.map((ans, idx) => (
                    <div key={ans.questionId} className="clay-card p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">Question {idx + 1}</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          ans.isCorrect ? 'bg-emerald-100 text-emerald-700' : !ans.selectedOptionLabel ? 'bg-slate-100 text-slate-600' : 'bg-rose-100 text-rose-700'
                        }`}>
                          {ans.isCorrect ? 'Matched Answer Key ✓' : !ans.selectedOptionLabel ? 'Unanswered ○' : 'Mismatch ✕'}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-indigo-950">{ans.questionText}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {ans.options.map(opt => (
                          <div key={opt.label} className={`p-2 rounded-xl border ${
                            opt.label === ans.correctOptionLabel
                              ? 'bg-emerald-50 border-emerald-300 font-bold text-emerald-800'
                              : opt.label === ans.selectedOptionLabel
                              ? 'bg-rose-50 border-rose-300 text-rose-800'
                              : 'bg-white/60 border-indigo-100 text-slate-600'
                          }`}>
                            <strong>{opt.label}.</strong> {opt.text}
                          </div>
                        ))}
                      </div>

                      {ans.manualOverrideMarks !== undefined && (
                        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                          <strong>Audited Override:</strong> {ans.marksObtained}/{ans.marksAssigned} marks by {ans.overriddenBy} — &ldquo;{ans.overrideReason}&rdquo;
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-indigo-100">
                        <span className="text-xs font-bold text-indigo-950">Marks: {ans.marksObtained} / {ans.marksAssigned}</span>
                        {overrideQuestionId === ans.questionId ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              max={ans.marksAssigned}
                              value={overrideNewMarks}
                              onChange={(e) => setOverrideNewMarks(Number(e.target.value))}
                              className="clay-input w-16 px-2 py-1 text-xs font-bold text-center"
                            />
                            <input
                              type="text"
                              value={overrideReason}
                              onChange={(e) => setOverrideReason(e.target.value)}
                              placeholder="Audit reason..."
                              className="clay-input px-3 py-1 text-xs"
                            />
                            <button onClick={() => handleApplyOverride(ans.questionId)} className="clay-btn-primary px-3 py-1 text-xs cursor-pointer">
                              Save Override
                            </button>
                            <button onClick={() => setOverrideQuestionId(null)} className="clay-btn-secondary px-2 py-1 text-xs cursor-pointer">
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => { setOverrideQuestionId(ans.questionId); setOverrideNewMarks(ans.marksObtained); setOverrideReason(''); }}
                            className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
                          >
                            Override Marks
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </aside>
            </>
          )}

          {/* Assignment Submission Evaluation Modal */}
          {selectedAssignmentSub && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-indigo-950/35 backdrop-blur-sm animate-in fade-in">
              <div className="clay-card max-w-lg w-full p-6 space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="clay-pill px-3 py-1 text-[11px] font-bold text-indigo-700">{selectedAssignmentSub.courseName}</span>
                    <h3 className="text-lg font-extrabold text-indigo-950 mt-2">{selectedAssignmentSub.assignmentTitle}</h3>
                    <p className="text-xs text-slate-600">
                      Candidate: <strong>{selectedAssignmentSub.studentName}</strong> • Uploaded: <code>{selectedAssignmentSub.fileName}</code>
                    </p>
                  </div>
                  <button onClick={() => setSelectedAssignmentSub(null)} className="clay-btn-secondary w-8 h-8 flex items-center justify-center cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {selectedAssignmentSub.notes && (
                  <div className="clay-inset p-3 text-xs text-indigo-950">
                    <strong>Student Notes:</strong> {selectedAssignmentSub.notes}
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Awarded Marks (Max {selectedAssignmentSub.maxMarks})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={selectedAssignmentSub.maxMarks}
                      value={assignGradeMarks}
                      onChange={(e) => setAssignGradeMarks(Number(e.target.value))}
                      className="clay-input w-full px-4 py-2 text-sm font-bold text-indigo-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Instructor Feedback</label>
                    <textarea
                      rows={3}
                      value={assignGradeFeedback}
                      onChange={(e) => setAssignGradeFeedback(e.target.value)}
                      placeholder="Provide constructive evaluation remarks..."
                      className="clay-input w-full px-4 py-2 text-xs text-indigo-950"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button onClick={() => setSelectedAssignmentSub(null)} className="clay-btn-secondary px-4 py-2 text-xs cursor-pointer">Cancel</button>
                  <button onClick={handleSaveAssignmentGrade} className="clay-btn-primary px-5 py-2 text-xs cursor-pointer">Save &amp; Finalize Evaluation</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 4: REPORTS — Official Academic Performance Archive
          ========================================================================= */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="clay-card p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-indigo-950">Examination Performance &amp; Cohort Reports</h1>
              <p className="text-sm text-slate-600 mt-0.5">Official grade ledger, turnouts, score distribution, and institutional archives</p>
            </div>
            <div className="no-print flex flex-wrap items-center gap-3">
              <select
                value={reportExamFilter}
                onChange={(e) => setReportExamFilter(e.target.value)}
                className="clay-input px-4 py-2 text-xs font-bold text-indigo-950"
              >
                <option value="ALL">All Examinations (Combined Ledger)</option>
                {examSets.map(ex => (
                  <option key={ex.id} value={ex.title}>{ex.title}</option>
                ))}
              </select>
              <button
                onClick={() => setShowGenerateReportModal(true)}
                className="clay-btn-amber px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Create Report</span>
              </button>
              {reports.length > 0 && (
                <button
                  onClick={() => exportReportToCsv(reports[0])}
                  className="clay-btn-secondary px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              )}
              <button
                onClick={() => window.print()}
                className="clay-btn-primary px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Official Report</span>
              </button>
            </div>
          </div>

          {/* 3 Cohort Performance Summary Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Turnout Rate Card */}
            <div className="clay-hero p-6 flex flex-col justify-between">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-100">Turnout Rate</span>
                  <div className="text-3xl font-extrabold mt-2">{cohortStats.turnoutPct}% Turnout</div>
                  <p className="text-sm text-indigo-100 mt-1">
                    {cohortStats.appeared} of {cohortStats.expected} Enrolled Candidates Appeared
                  </p>
                </div>
                <div className="clay-icon-tile w-11 h-11 bg-white/20 text-white">
                  <UserCheck className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-6">
                <div className="h-3 rounded-full bg-indigo-950/35 p-0.5">
                  <div className="h-full rounded-full bg-amber-300 transition-all duration-500" style={{ width: `${Math.min(100, cohortStats.turnoutPct)}%` }} />
                </div>
              </div>
            </div>

            {/* Pass/Fail Ratio Donut Card */}
            <div className="clay-card p-6 flex items-center justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Pass / Fail Ratio</span>
                <div className="text-2xl font-extrabold text-indigo-950 mt-1">{cohortStats.passRate}% Pass Rate</div>
                <div className="mt-3 space-y-1.5 text-xs font-semibold">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> {cohortStats.passed} Passed
                  </div>
                  <div className="flex items-center gap-2 text-rose-600">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> {cohortStats.failed} Failed
                  </div>
                </div>
              </div>
              <svg viewBox="0 0 36 36" className="w-28 h-28 shrink-0 -rotate-90">
                <circle cx="18" cy="18" r="14" fill="none" stroke="#FFE4E6" strokeWidth="4.5" />
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="4.5"
                  strokeDasharray={`${(cohortStats.passRate / 100) * 87.96} 87.96`}
                  strokeLinecap="round"
                />
              </svg>
            </div>

            {/* Score Distribution Histogram */}
            <div className="clay-card p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Score Distribution</span>
                <span className="text-[11px] font-bold text-indigo-700">{cohortStats.appeared} Candidates</span>
              </div>
              <div className="space-y-2.5 text-xs font-semibold">
                {[
                  { label: '0–40% (Fail)', count: cohortStats.bandFail, color: 'bg-rose-500' },
                  { label: '41–70% (Average)', count: cohortStats.bandAvg, color: 'bg-amber-400' },
                  { label: '71–100% (Distinction)', count: cohortStats.bandDistinction, color: 'bg-indigo-600' },
                ].map(b => {
                  const pct = cohortStats.appeared > 0 ? (b.count / cohortStats.appeared) * 100 : 0;
                  return (
                    <div key={b.label} className="space-y-1">
                      <div className="flex justify-between text-indigo-950">
                        <span>{b.label}</span>
                        <span>{b.count}</span>
                      </div>
                      <div className="progress-track h-2">
                        <div className={`h-full rounded-full ${b.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Saved Reports Archive */}
          {reports.length > 0 && (
            <div className="clay-card p-6 space-y-4">
              <h2 className="text-base font-bold text-indigo-950">Archived Institutional Reports ({reports.length})</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {reports.map(rep => (
                  <div key={rep.id} className="clay-inset p-4 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">{rep.courseName}</span>
                      <div className="font-bold text-sm text-indigo-950 mt-1">{rep.reportTitle}</div>
                      <div className="text-xs text-slate-600">Pass Rate: {rep.passPercentage}% • Avg: {rep.averageMarks}M</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button onClick={() => exportReportToCsv(rep)} className="clay-btn-secondary p-2 cursor-pointer" title="Download CSV">
                        <Download className="w-4 h-4" />
                      </button>
                      <button onClick={() => setActiveReportView(rep)} className="clay-btn-primary px-3 py-1.5 text-xs cursor-pointer">
                        View Report
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Master Student Grade Ledger Table */}
          <div className="clay-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-indigo-950">Master Student Grade Ledger</h2>
              <div className="relative w-72">
                <Search className="w-4 h-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Filter ledger by student or email..."
                  className="clay-input w-full pl-10 pr-4 py-2 text-xs font-medium text-indigo-950"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-indigo-100">
                    <th onClick={() => setLedgerSort(s => ({ key: 'name', dir: s.dir === 'asc' ? 'desc' : 'asc' }))} className="py-3 px-3 cursor-pointer hover:text-indigo-700">Student Name ↕</th>
                    <th className="py-3 px-3">Examination</th>
                    <th className="py-3 px-3">Marks</th>
                    <th onClick={() => setLedgerSort(s => ({ key: 'pct', dir: s.dir === 'asc' ? 'desc' : 'asc' }))} className="py-3 px-3 cursor-pointer hover:text-indigo-700">Percentage ↕</th>
                    <th onClick={() => setLedgerSort(s => ({ key: 'date', dir: s.dir === 'asc' ? 'desc' : 'asc' }))} className="py-3 px-3 cursor-pointer hover:text-indigo-700">Attempt Timestamp ↕</th>
                    <th className="py-3 px-3 text-right no-print">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-indigo-100/70 text-sm">
                  {sortedLedger.length === 0 ? (
                    <tr><td colSpan={6} className="py-8 text-center text-xs text-slate-500">No graded examination records yet.</td></tr>
                  ) : (
                    sortedLedger.map(r => (
                      <tr key={r.id} className="hover:bg-indigo-50/40">
                        <td className="py-3 px-3 font-bold text-indigo-950">{r.studentName}</td>
                        <td className="py-3 px-3 text-xs font-medium text-slate-600">{r.examinationTitle}</td>
                        <td className="py-3 px-3 font-semibold">{r.obtainedMarks} / {r.totalMarks}</td>
                        <td className="py-3 px-3 font-bold text-indigo-700">{r.percentage}%</td>
                        <td className="py-3 px-3 text-xs text-slate-600">{new Date(r.submittedAt).toLocaleString()}</td>
                        <td className="py-3 px-3 text-right no-print">
                          <button
                            onClick={() => setSelectedSubmission(r)}
                            className="clay-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                          >
                            View Detailed Report
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Generate Report Modal */}
          {showGenerateReportModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-indigo-950/35 backdrop-blur-sm animate-in fade-in">
              <div className="clay-card max-w-lg w-full p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-indigo-100 pb-3">
                  <h3 className="text-lg font-extrabold text-indigo-950">Generate Examination Report</h3>
                  <button onClick={() => setShowGenerateReportModal(false)} className="clay-btn-secondary w-8 h-8 flex items-center justify-center cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <form onSubmit={handleGenerateReportSubmit} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-bold uppercase text-slate-600 mb-1">Course</label>
                    <select value={repCourseId} onChange={(e) => setRepCourseId(e.target.value)} className="clay-input w-full px-3.5 py-2.5 text-indigo-950 font-semibold">
                      {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-slate-600 mb-1">Examination</label>
                    <select value={repExamId} onChange={(e) => setRepExamId(e.target.value)} className="clay-input w-full px-3.5 py-2.5 text-indigo-950 font-semibold">
                      {examSets.map(ex => <option key={ex.id} value={ex.id}>{ex.title}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-slate-600 mb-1">Exam Date</label>
                    <input type="date" value={repExamDate} onChange={(e) => setRepExamDate(e.target.value)} className="clay-input w-full px-3.5 py-2.5 text-indigo-950 font-semibold" />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setShowGenerateReportModal(false)} className="clay-btn-secondary px-4 py-2 cursor-pointer">Cancel</button>
                    <button type="submit" className="clay-btn-primary px-5 py-2 cursor-pointer">Compile &amp; Save Report</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Active Report Detail Modal */}
          {activeReportView && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-indigo-950/35 backdrop-blur-sm animate-in fade-in">
              <div className="clay-card max-w-2xl w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
                <div className="flex items-start justify-between pb-3 border-b border-indigo-100">
                  <div>
                    <h3 className="text-lg font-extrabold text-indigo-950">{activeReportView.reportTitle}</h3>
                    <p className="text-xs text-slate-600">{activeReportView.courseName} • Generated {new Date(activeReportView.generatedAt).toLocaleString()}</p>
                  </div>
                  <button onClick={() => setActiveReportView(null)} className="clay-btn-secondary w-8 h-8 flex items-center justify-center cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-3 text-center text-xs">
                  <div className="clay-inset p-3"><strong>Submitted:</strong> {activeReportView.submittedCount}/{activeReportView.totalStudents}</div>
                  <div className="clay-inset p-3"><strong>Avg Score:</strong> {activeReportView.averageMarks}M</div>
                  <div className="clay-inset p-3"><strong>Pass Rate:</strong> {activeReportView.passPercentage}%</div>
                </div>
                <div className="flex justify-end gap-2">
                  <button onClick={() => exportReportToCsv(activeReportView)} className="clay-btn-secondary px-4 py-2 text-xs cursor-pointer">Download CSV</button>
                  <button onClick={() => window.print()} className="clay-btn-primary px-4 py-2 text-xs cursor-pointer">Print Report</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Read-Only Course Viewer Modal (Rule 1: Teachers open & inspect Admin courses; no course-level edits) */}
      {viewingCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-indigo-950/35 backdrop-blur-sm animate-in fade-in">
          <div className="clay-card max-w-2xl w-full p-6 space-y-5 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-3 border-b border-indigo-100">
              <div>
                <div className="flex items-center gap-2">
                  <span className="clay-pill px-3 py-0.5 text-[11px] font-bold text-indigo-700">{viewingCourse.category}</span>
                  <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Course Settings Controlled by Admin
                  </span>
                </div>
                <h3 className="text-xl font-extrabold text-indigo-950 mt-2">{viewingCourse.name}</h3>
                <p className="text-xs text-slate-600 mt-1">{viewingCourse.description}</p>
              </div>
              <button onClick={() => setViewingCourse(null)} className="clay-btn-secondary w-9 h-9 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                Course Curriculum Sections ({(courseSectionsMap[viewingCourse.id] || []).length})
              </h4>
              {(courseSectionsMap[viewingCourse.id] || []).length === 0 ? (
                <div className="clay-inset p-4 text-xs text-slate-500">No curriculum sections added by Admin yet.</div>
              ) : (
                (courseSectionsMap[viewingCourse.id] || []).map((sec, idx) => (
                  <div key={sec.id} className="clay-inset p-3.5 text-xs">
                    <div className="font-bold text-indigo-950">{idx + 1}. {sec.name}</div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {sec.attachments?.length || 0} Attachments • {sec.links?.length || 0} Reference Links
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2 border-t border-indigo-100">
              <button
                onClick={() => {
                  setAssignCourseId(viewingCourse.id);
                  setAuthorMode('assignment');
                  setViewingCourse(null);
                  handleTabChange('create-set');
                }}
                className="clay-btn-secondary px-4 py-2 text-xs cursor-pointer"
              >
                + Create Assignment for {viewingCourse.name}
              </button>
              <button
                onClick={() => {
                  setSelectedCourseId(viewingCourse.id);
                  setAuthorMode('exam');
                  setViewingCourse(null);
                  handleTabChange('create-set');
                }}
                className="clay-btn-primary px-4 py-2 text-xs cursor-pointer"
              >
                + Create Assessment / Question Set
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
