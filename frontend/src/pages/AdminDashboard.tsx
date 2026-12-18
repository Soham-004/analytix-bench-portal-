import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Database, BookOpen, Users, FileText, HardDrive, Globe, ShieldAlert,
  CheckCircle2, AlertCircle, RefreshCw, Plus, Edit3, Trash2, ExternalLink,
  Paperclip, ArrowLeft, Search, Download, X, Eye, Layers, ShieldCheck,
  Printer, Award, Calendar, Lock, Unlock, UserCheck, ClipboardCheck,
  GraduationCap, TrendingUp, Copy, UploadCloud, Link as LinkIcon, Save
} from 'lucide-react';
import { useSession } from '../context/SessionContext';
import { fetchQuotaUsage, QuotaSummary } from '../services/quotaService';
import {
  getAllCourses, createCourse, updateCourse, deleteCourse,
  getSectionsByCourseId, saveSection, deleteSection,
  getPendingEnrollmentRequests, decideEnrollmentRequest, assignCoursesToStudent,
  uploadPrivateAttachment, Course, CourseSection, SectionLink, SectionAttachment,
  StudentEnrollmentRecord
} from '../services/courseService';
import {
  getActiveUsers, getStudentReports, getReportMetrics, exportStudentReportsCsv,
  ActiveUserRecord, StudentReportRecord, ReportMetrics
} from '../services/adminReportService';
import {
  getAllReports, generateAndSaveReport, exportReportToCsv,
  getAllExaminationSets, getAllSubmissions, getAllAssignments, getAllAssignmentSubmissions,
  updateAssessmentSettings, getViolationsByExamAndStudent,
  getProctoringAlertsForActor, acknowledgeProctoringAlert,
  DEFAULT_PROCTORING_CONFIG, ProctoringSensitivity, ProctoringAutoSubmitAlert,
  ExaminationReport, ExaminationSet, StudentExamSubmission,
  TrainerAssignment, StudentAssignmentSubmission,
  getMasterExamSchedule, updateMasterExamSchedule, MasterExamSchedule
} from '../services/examinationService';
import {
  fetchAllAccountsFromSupabase, lockOrUnlockAccount, assignTrainerToStudent,
  provisionTrainerAccount, approveStudentAccount, rejectStudentAccount, removeUserAccount, UserAccount
} from '../services/sessionService';
import { accountService } from '../services/accountService';
import { Cohort } from '../types';

function renderSimpleMarkdown(md: string): string {
  const escaped = (md || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  let html = escaped
    .replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
    .replace(/^### (.*$)/gim, '<h3>$1</h3>')
    .replace(/^## (.*$)/gim, '<h2>$1</h2>')
    .replace(/^# (.*$)/gim, '<h1>$1</h1>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-slate-200 text-rose-700 text-xs">$1</code>')
    .replace(/^- (.*$)/gim, '<li>$1</li>');
  html = html.replace(/(<li>[\s\S]*?<\/li>)/gim, '<ul>$1</ul>');
  return html.replace(/\n\n/g, '<br/>');
}

export const AdminDashboard: React.FC = () => {
  const { currentUser: signedInUser } = useSession();
  const currentUser = signedInUser!;
  const [searchParams, setSearchParams] = useSearchParams();

  // Primary Tabs (Exact 4: quotas, courses, users, reports)
  const activeTab = searchParams.get('tab') || 'quotas';
  const handleTabChange = (tabId: string) => setSearchParams({ tab: tabId });

  // Toast Notification
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');
  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(''), 3600);
  };

  // Master Institutional Exam Schedule (Admin Exclusive Authority)
  const [masterExamSchedule, setMasterExamSchedule] = useState<MasterExamSchedule>(() => getMasterExamSchedule());
  const [showExamScheduleModal, setShowExamScheduleModal] = useState(false);
  const [editExamDate, setEditExamDate] = useState(masterExamSchedule.scheduledDate);
  const [editExamTime, setEditExamTime] = useState(masterExamSchedule.startTime);
  const [editExamTitle, setEditExamTitle] = useState(masterExamSchedule.title);
  const [editExamCourse, setEditExamCourse] = useState(masterExamSchedule.courseName);
  const [editExamDuration, setEditExamDuration] = useState(masterExamSchedule.durationMinutes);
  const [editExamInstructions, setEditExamInstructions] = useState(masterExamSchedule.instructions);

  const handleSaveExamSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = updateMasterExamSchedule({
      title: editExamTitle,
      courseName: editExamCourse,
      scheduledDate: editExamDate,
      startTime: editExamTime,
      durationMinutes: Number(editExamDuration),
      instructions: editExamInstructions,
    }, currentUser.displayName || 'Administrator');
    setMasterExamSchedule(updated);
    setShowExamScheduleModal(false);
    showToast(`Official Exam Window updated to ${updated.formattedDateTime} and synced across portals!`);
  };

  // ============================================================================
  // TAB 1: QUOTA MONITOR STATE
  // ============================================================================
  const [quotaData, setQuotaData] = useState<QuotaSummary | null>(null);
  const [quotaLoading, setQuotaLoading] = useState(false);
  const [quotaPreviewMode, setQuotaPreviewMode] = useState<'live' | 'warning' | 'critical'>('live');
  const [quotaLastSynced, setQuotaLastSynced] = useState('Synced just now');

  const loadQuotaData = async () => {
    setQuotaLoading(true);
    try {
      const data = await fetchQuotaUsage();
      setQuotaData(data);
      setQuotaLastSynced(`Synced at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`);
    } catch (err) {
      console.error(err);
    } finally {
      setQuotaLoading(false);
    }
  };

  useEffect(() => {
    loadQuotaData();
  }, [activeTab]);

  // ============================================================================
  // TAB 2: COURSES & SECTION MANAGEMENT STATE
  // ============================================================================
  type CourseSubView = 'list' | 'create_course' | 'section_list' | 'add_section' | 'edit_section';
  const [courseView, setCourseView] = useState<CourseSubView>('list');
  const [coursesList, setCoursesList] = useState<Course[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [sectionsList, setSectionsList] = useState<CourseSection[]>([]);
  const [selectedSection, setSelectedSection] = useState<CourseSection | null>(null);

  // Create Course State
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseCategory, setNewCourseCategory] = useState('Data & Analytics');
  const [newCourseDescription, setNewCourseDescription] = useState('');
  const [newCourseCohortName, setNewCourseCohortName] = useState('');
  const [newCourseTrainerId, setNewCourseTrainerId] = useState('');
  const [newCourseTrainerName, setNewCourseTrainerName] = useState('');
  const [createCourseError, setCreateCourseError] = useState('');

  // Edit / Availability Course Modal State
  const [courseToEdit, setCourseToEdit] = useState<Course | null>(null);
  const [editCourseName, setEditCourseName] = useState('');
  const [editCourseCategory, setEditCourseCategory] = useState('Data & Analytics');
  const [editCourseDescription, setEditCourseDescription] = useState('');
  const [editCourseCohortName, setEditCourseCohortName] = useState('');
  const [editCourseTrainerId, setEditCourseTrainerId] = useState('');
  const [editCourseTrainerName, setEditCourseTrainerName] = useState('');
  const [editCourseStatus, setEditCourseStatus] = useState<'active' | 'draft' | 'archived'>('active');

  // Delete Course Confirmation Modal State
  const [showCourseDeleteModal, setShowCourseDeleteModal] = useState(false);
  const [courseToDelete, setCourseToDelete] = useState<Course | null>(null);

  // Section Editor State
  const [sectionName, setSectionName] = useState('');
  const [learningMaterial, setLearningMaterial] = useState('');
  const [materialEditorMode, setMaterialEditorMode] = useState<'write' | 'preview'>('write');
  const [sectionLinks, setSectionLinks] = useState<SectionLink[]>([]);
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [sectionAttachments, setSectionAttachments] = useState<SectionAttachment[]>([]);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [sectionSaveError, setSectionSaveError] = useState('');

  // Section Delete Confirmation Modal State
  const [showSectionDeleteModal, setShowSectionDeleteModal] = useState(false);
  const [sectionToDelete, setSectionToDelete] = useState<CourseSection | null>(null);

  const loadCourses = async () => {
    setCoursesLoading(true);
    try {
      const list = await getAllCourses();
      setCoursesList(list);
    } finally {
      setCoursesLoading(false);
    }
  };

  const loadCourseSections = async (courseId: string) => {
    const secs = await getSectionsByCourseId(courseId);
    setSectionsList(secs);
  };

  useEffect(() => {
    loadCourses();
    const onCourseSync = () => loadCourses();
    window.addEventListener('axiom_admin_courses_updated', onCourseSync);
    window.addEventListener('axiom_admin_sections_updated', onCourseSync);
    return () => {
      window.removeEventListener('axiom_admin_courses_updated', onCourseSync);
      window.removeEventListener('axiom_admin_sections_updated', onCourseSync);
    };
  }, []);

  const handleCreateCourseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateCourseError('');
    if (!newCourseName.trim()) {
      setCreateCourseError('Course Name is mandatory and cannot be empty.');
      return;
    }
    const matchedTrainer = availableTrainers.find(t => t.id === newCourseTrainerId);
    const res = await createCourse(
      newCourseName.trim(),
      newCourseDescription.trim(),
      newCourseCategory,
      currentUser.role,
      {
        cohortName: newCourseCohortName.trim(),
        trainerId: newCourseTrainerId || undefined,
        trainerName: matchedTrainer?.displayName || newCourseTrainerName.trim() || undefined,
      }
    );
    if (res.error) {
      setCreateCourseError(res.error);
      return;
    }
    showToast(`Course "${res.course.name}" created and synced to Trainer & Student portals!`);
    await loadCourses();
    setSelectedCourse(res.course);
    await loadCourseSections(res.course.id);
    setNewCourseName('');
    setNewCourseDescription('');
    setNewCourseCohortName('');
    setNewCourseTrainerId('');
    setNewCourseTrainerName('');
    setCourseView('section_list');
  };

  const handleOpenCourseSections = async (course: Course) => {
    setSelectedCourse(course);
    await loadCourseSections(course.id);
    setCourseView('section_list');
  };

  const handleOpenEditCourse = (course: Course) => {
    setCourseToEdit(course);
    setEditCourseName(course.name);
    setEditCourseCategory(course.category);
    setEditCourseDescription(course.description);
    setEditCourseCohortName(course.cohortName || '');
    setEditCourseTrainerId(course.trainerId || '');
    setEditCourseTrainerName(course.trainerName || '');
    setEditCourseStatus(course.status);
  };

  const handleSaveEditCourseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseToEdit || !editCourseName.trim()) return;
    const matchedTrainer = availableTrainers.find(t => t.id === editCourseTrainerId);
    const updated = await updateCourse(
      courseToEdit.id,
      {
        name: editCourseName.trim(),
        category: editCourseCategory,
        description: editCourseDescription.trim(),
        cohortName: editCourseCohortName.trim(),
        trainerId: editCourseTrainerId || undefined,
        trainerName: matchedTrainer?.displayName || editCourseTrainerName.trim() || undefined,
        status: editCourseStatus,
      },
      currentUser.role
    );
    if (updated) {
      showToast(`Course "${updated.name}" (${updated.status}) saved & synchronized across dashboards!`);
      setCourseToEdit(null);
      await loadCourses();
    } else {
      showToast('Failed to update course. Administrator role required.', 'error');
    }
  };

  const handleConfirmDeleteCourse = async () => {
    if (!courseToDelete) return;
    const title = courseToDelete.name;
    await deleteCourse(courseToDelete.id, currentUser.role);
    showToast(`Course "${title}" deleted safely.`);
    setShowCourseDeleteModal(false);
    setCourseToDelete(null);
    await loadCourses();
  };

  const handleOpenAddSection = () => {
    setSelectedSection(null);
    setSectionName('');
    setLearningMaterial('## Lesson Overview\n\n- Key topic 1\n- Key topic 2\n\n```sql\nSELECT * FROM dataset LIMIT 10;\n```');
    setSectionLinks([]);
    setSectionAttachments([]);
    setSectionSaveError('');
    setMaterialEditorMode('write');
    setCourseView('add_section');
  };

  const handleOpenEditSection = (sec: CourseSection) => {
    setSelectedSection(sec);
    setSectionName(sec.name);
    setLearningMaterial(sec.learningMaterial || '');
    setSectionLinks(sec.links ? [...sec.links] : []);
    setSectionAttachments(sec.attachments ? [...sec.attachments] : []);
    setSectionSaveError('');
    setMaterialEditorMode('write');
    setCourseView('edit_section');
  };

  const insertRichTag = (prefix: string, suffix = '') => {
    setLearningMaterial(prev => prev + `${prefix}Highlighted Text${suffix}`);
  };

  const handleAddLink = () => {
    if (!newLinkUrl.trim()) return;
    const title = newLinkTitle.trim() || newLinkUrl.trim();
    setSectionLinks([...sectionLinks, { id: `lnk-${Date.now()}`, title, url: newLinkUrl.trim() }]);
    setNewLinkTitle('');
    setNewLinkUrl('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0 || !selectedCourse) return;
    const file = e.target.files[0];
    if (file.size > 20 * 1024 * 1024) {
      showToast('File exceeds 20 MB zero-cost tier limit.', 'error');
      return;
    }
    setIsUploadingFile(true);
    try {
      const att = await uploadPrivateAttachment(file, selectedCourse.id);
      setSectionAttachments([...sectionAttachments, att]);
      showToast(`Attached "${file.name}" to Private Storage.`);
    } catch {
      showToast('Failed to upload attachment.', 'error');
    } finally {
      setIsUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleSaveSectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;
    setSectionSaveError('');
    if (!sectionName.trim()) {
      setSectionSaveError('Section name is mandatory.');
      return;
    }
    const res = await saveSection(
      selectedCourse.id,
      {
        id: selectedSection?.id,
        name: sectionName.trim(),
        learningMaterial,
        links: sectionLinks,
        attachments: sectionAttachments,
      },
      currentUser.role
    );
    if (res.error) {
      setSectionSaveError(res.error);
      return;
    }
    showToast(`Section "${res.section.name}" saved & synced!`);
    await loadCourseSections(selectedCourse.id);
    await loadCourses();
    setCourseView('section_list');
  };

  const handleConfirmDeleteSection = async () => {
    if (!selectedCourse || !sectionToDelete) return;
    await deleteSection(selectedCourse.id, sectionToDelete.id, currentUser.role);
    showToast(`Section "${sectionToDelete.name}" deleted.`);
    setShowSectionDeleteModal(false);
    setSectionToDelete(null);
    await loadCourseSections(selectedCourse.id);
    await loadCourses();
  };

  // ============================================================================
  // TAB 3: ACTIVE USERS, TRAINER ASSIGNMENT & LOCK/UNLOCK STATE
  // ============================================================================
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'teachers' | 'students'>('all');
  const [userCourseFilter, setUserCourseFilter] = useState<string>('all');
  const [userSearchQuery, setUserSearchQuery] = useState<string>('');
  const [userCurrentPage, setUserCurrentPage] = useState<number>(1);
  const [usersData, setUsersData] = useState<{
    users: ActiveUserRecord[];
    totalMatching: number;
    totalPages: number;
    currentPage: number;
  }>({ users: [], totalMatching: 0, totalPages: 1, currentPage: 1 });
  const [allRegisteredAccounts, setAllRegisteredAccounts] = useState<UserAccount[]>([]);
  const [selectedInspectUser, setSelectedInspectUser] = useState<ActiveUserRecord | null>(null);
  const [assignTrainerDraft, setAssignTrainerDraft] = useState<string>('');
  const [assignCourseIdsDraft, setAssignCourseIdsDraft] = useState<string[]>([]);
  const [assigningCoursesBusy, setAssigningCoursesBusy] = useState(false);
  const [pendingEnrollmentRequests, setPendingEnrollmentRequests] = useState<StudentEnrollmentRecord[]>([]);
  const [enrollmentReqBusyId, setEnrollmentReqBusyId] = useState<string | null>(null);
  const [lockReasonDraft, setLockReasonDraft] = useState<string>('');

  const availableTrainers = useMemo(
    () => allRegisteredAccounts.filter(a => a.role === 'trainer' || a.role === 'reviewer'),
    [allRegisteredAccounts]
  );

  // Pending Student Approvals & Cohorts State
  const [cohortsList, setCohortsList] = useState<Cohort[]>([]);
  const [pendingBatchDrafts, setPendingBatchDrafts] = useState<Record<string, string>>({});
  const [pendingCohortIdDrafts, setPendingCohortIdDrafts] = useState<Record<string, string>>({});
  const [pendingCohortNameDrafts, setPendingCohortNameDrafts] = useState<Record<string, string>>({});
  const [approvalBusyId, setApprovalBusyId] = useState<string | null>(null);

  const pendingStudents = useMemo(
    () => allRegisteredAccounts.filter(a => a.role === 'student' && a.approvalStatus === 'pending'),
    [allRegisteredAccounts]
  );

  // Separate Trainers Tab Provisioning State
  const [trainerFullName, setTrainerFullName] = useState('');
  const [trainerEmail, setTrainerEmail] = useState('');
  const [trainerTempPassword, setTrainerTempPassword] = useState('');
  const [trainerBatchName, setTrainerBatchName] = useState('');
  const [trainerCohortId, setTrainerCohortId] = useState('');
  const [trainerNewCohortName, setTrainerNewCohortName] = useState('');
  const [trainerProvisioning, setTrainerProvisioning] = useState(false);
  const [accountToRemove, setAccountToRemove] = useState<Pick<UserAccount, 'id' | 'displayName' | 'email' | 'role'> | null>(null);
  const [accountRemovalBusy, setAccountRemovalBusy] = useState(false);

  const allTrainersList = useMemo(
    () => allRegisteredAccounts.filter(a => a.role === 'trainer'),
    [allRegisteredAccounts]
  );

  // Centralized cross-role data shared with Reports & User Inspection
  const [allExamsList, setAllExamsList] = useState<ExaminationSet[]>([]);
  const [allExamSubmissions, setAllExamSubmissions] = useState<StudentExamSubmission[]>([]);
  const [allAssignmentsList, setAllAssignmentsList] = useState<TrainerAssignment[]>([]);
  const [allAssignSubmissions, setAllAssignSubmissions] = useState<StudentAssignmentSubmission[]>([]);
  const [examReportsList, setExamReportsList] = useState<ExaminationReport[]>([]);
  const [proctoringAlerts, setProctoringAlerts] = useState<ProctoringAutoSubmitAlert[]>([]);

  // Admin Edit Assessment Duration & Proctoring Settings Modal State
  const [editingAssessmentSettings, setEditingAssessmentSettings] = useState<{
    exam: ExaminationSet;
    durationMinutes: number;
    cameraMonitoringEnabled: boolean;
    deviceDetectionEnabled: boolean;
    fullscreenMonitoringEnabled: boolean;
    maxWarnings: number;
    headMovementSensitivity: ProctoringSensitivity;
    autoSubmitOnWarningLimit: boolean;
  } | null>(null);

  const loadActiveUsers = async () => {
    try {
      const [res, accounts, cohorts, reqs] = await Promise.all([
        getActiveUsers({
          roleFilter: userRoleFilter,
          courseFilter: userCourseFilter,
          searchQuery: userSearchQuery,
          page: userCurrentPage,
          pageSize: 8,
        }),
        fetchAllAccountsFromSupabase().catch(() => [] as UserAccount[]),
        accountService.getCohorts().catch(() => [] as Cohort[]),
        getPendingEnrollmentRequests().catch(() => [] as StudentEnrollmentRecord[]),
      ]);
      setUsersData(res);
      setAllRegisteredAccounts(accounts);
      setCohortsList(cohorts);
      setPendingEnrollmentRequests(reqs);
      setSelectedInspectUser(prev => (prev ? res.users.find(u => u.id === prev.id) || prev : null));
    } catch (e) {
      console.error(e);
    }
  };

  const loadCentralizedOperations = async () => {
    try {
      const [eList, esList, aList, asList, rList] = await Promise.all([
        getAllExaminationSets(),
        getAllSubmissions(),
        getAllAssignments(),
        getAllAssignmentSubmissions(),
        getAllReports(),
      ]);
      setAllExamsList(eList);
      setAllExamSubmissions(esList);
      setAllAssignmentsList(aList);
      setAllAssignSubmissions(asList);
      setExamReportsList(rList);
      setProctoringAlerts(getProctoringAlertsForActor('admin', currentUser.id));
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadActiveUsers();
  }, [activeTab, userRoleFilter, userCourseFilter, userSearchQuery, userCurrentPage]);

  useEffect(() => {
    loadCentralizedOperations();
  }, [activeTab]);

  // Real-Time Multi-Role Sync Listeners (New User Registration, Trainer Assignment, Submissions, Reports, Locks)
  useEffect(() => {
    const onAccountsSync = () => {
      loadActiveUsers();
      loadCentralizedOperations();
    };
    const onOpsSync = () => {
      loadCentralizedOperations();
    };

    const acctEvents = ['ds_accounts_updated', 'ds_trainer_assignments_updated', 'ds_session_changed', 'storage'];
    const opsEvents = [
      'axiom_exam_sets_updated',
      'axiom_submissions_updated',
      'axiom_assignments_updated',
      'axiom_assignment_submissions_updated',
      'axiom_reports_updated',
      'axiom_proctoring_updated',
      'storage',
    ];
    acctEvents.forEach(ev => window.addEventListener(ev, onAccountsSync));
    opsEvents.forEach(ev => window.addEventListener(ev, onOpsSync));
    return () => {
      acctEvents.forEach(ev => window.removeEventListener(ev, onAccountsSync));
      opsEvents.forEach(ev => window.removeEventListener(ev, onOpsSync));
    };
  }, [userRoleFilter, userCourseFilter, userSearchQuery, userCurrentPage]);

  const handleOpenInspectUser = (u: ActiveUserRecord) => {
    setSelectedInspectUser(u);
    setAssignTrainerDraft(u.assignedTrainerId || '');
    setAssignCourseIdsDraft(u.enrolledCourseIds || []);
    setLockReasonDraft('');
  };

  const handleSaveStudentCourses = async () => {
    if (!selectedInspectUser) return;
    setAssigningCoursesBusy(true);
    const res = await assignCoursesToStudent(selectedInspectUser.id, assignCourseIdsDraft);
    setAssigningCoursesBusy(false);
    if (!res.ok) {
      showToast(res.error || 'Unable to assign courses.', 'error');
      return;
    }
    await loadActiveUsers();
    showToast(`Updated enrolled courses (${assignCourseIdsDraft.length}) for ${selectedInspectUser.displayName}.`);
  };

  const handleDecideEnrollmentRequest = async (req: StudentEnrollmentRecord, approve: boolean) => {
    setEnrollmentReqBusyId(req.id);
    const res = await decideEnrollmentRequest(req.id, approve);
    setEnrollmentReqBusyId(null);
    if (!res.ok) {
      showToast(res.error || 'Unable to process course request.', 'error');
      return;
    }
    await loadActiveUsers();
    const actionLabel = req.status === 'drop_requested' ? 'drop' : 'enrollment';
    showToast(`${approve ? 'Approved' : 'Declined'} ${actionLabel} request for ${req.studentName} (${req.courseName}).`);
  };

  const handleApprovePendingStudent = async (stu: UserAccount) => {
    const batchName = (pendingBatchDrafts[stu.id] || '').trim();
    const cohortId = pendingCohortIdDrafts[stu.id] || '';
    const cohortName = (pendingCohortNameDrafts[stu.id] || '').trim();

    if (batchName.length < 2) {
      showToast('Please enter a Batch Name (at least 2 characters) before approving.', 'error');
      return;
    }
    if (!cohortId && cohortName.length < 3) {
      showToast('Please select an existing Cohort or enter a new Cohort Name.', 'error');
      return;
    }

    setApprovalBusyId(stu.id);
    const res = await approveStudentAccount({
      studentId: stu.id,
      batchName,
      cohortId: cohortId || undefined,
      cohortName: cohortId ? undefined : cohortName,
    });
    setApprovalBusyId(null);

    if (!res.ok) {
      showToast(res.error || 'Failed to approve student.', 'error');
      return;
    }
    await loadActiveUsers();
    showToast(`Approved ${stu.displayName} into Batch "${batchName}"! Courses are now unlocked for them.`);
  };

  const handleRejectPendingStudent = async (stu: UserAccount) => {
    setApprovalBusyId(stu.id);
    const res = await rejectStudentAccount(stu.id, 'Declined during registration review');
    setApprovalBusyId(null);
    if (!res.ok) {
      showToast(res.error || 'Failed to decline student.', 'error');
      return;
    }
    await loadActiveUsers();
    showToast(`Declined registration for ${stu.displayName}.`);
  };

  const handleProvisionTrainer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (trainerFullName.trim().length < 2) {
      showToast('Trainer name must be at least 2 characters.', 'error');
      return;
    }
    if (trainerTempPassword.length < 8) {
      showToast('Temporary password must be at least 8 characters.', 'error');
      return;
    }
    if (!trainerCohortId && trainerNewCohortName.trim().length < 3 && trainerBatchName.trim().length < 2) {
      showToast('Please assign a Cohort or Batch Name to the Trainer.', 'error');
      return;
    }
    setTrainerProvisioning(true);
    const res = await provisionTrainerAccount({
      fullName: trainerFullName.trim(),
      email: trainerEmail.trim(),
      temporaryPassword: trainerTempPassword,
      batchName: trainerBatchName.trim() || undefined,
      cohortId: trainerCohortId || undefined,
      cohortName: trainerCohortId ? undefined : (trainerNewCohortName.trim() || undefined),
    });
    setTrainerProvisioning(false);
    if (!res.ok) {
      showToast(res.error || 'Unable to create trainer account.', 'error');
      return;
    }
    setTrainerFullName('');
    setTrainerEmail('');
    setTrainerTempPassword('');
    setTrainerBatchName('');
    setTrainerCohortId('');
    setTrainerNewCohortName('');
    await loadActiveUsers();
    showToast(`Trainer "${res.trainer?.displayName}" (${res.trainer?.email}) created! They must change their password on first login.`);
  };

  const handleSaveTrainerAssignment = async () => {
    if (!selectedInspectUser) return;
    const res = await assignTrainerToStudent(selectedInspectUser.id, assignTrainerDraft, currentUser.role);
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    await loadActiveUsers();
    showToast(
      assignTrainerDraft
        ? `Assigned Trainer "${res.account?.assignedTrainerName}" to ${selectedInspectUser.displayName} (synced live)!`
        : `Cleared trainer assignment for ${selectedInspectUser.displayName}.`
    );
  };

  const handleToggleAccountLock = async (userRecord: ActiveUserRecord) => {
    const nextStatus = userRecord.isLocked ? 'active' : 'locked';
    const res = await lockOrUnlockAccount(
      userRecord.id,
      nextStatus,
      currentUser.role,
      lockReasonDraft.trim() || undefined
    );
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    await loadActiveUsers();
    setSelectedInspectUser(prev =>
      prev && prev.id === userRecord.id
        ? {
            ...prev,
            isLocked: nextStatus === 'locked',
            accountStatus: nextStatus === 'locked' ? 'Suspended' : 'Active',
            lastActive: nextStatus === 'locked' ? 'Account Locked' : 'Active Now',
          }
        : prev
    );
    showToast(
      nextStatus === 'locked'
        ? `Account "${userRecord.displayName}" locked. All records preserved; portal access restricted.`
        : `Account "${userRecord.displayName}" unlocked and portal access restored.`
    );
  };

  const handleConfirmRemoveAccount = async () => {
    if (!accountToRemove || accountRemovalBusy) return;
    setAccountRemovalBusy(true);
    const target = accountToRemove;
    const res = await removeUserAccount(target.id);
    setAccountRemovalBusy(false);
    if (!res.ok) {
      showToast(res.error || 'Unable to remove account.', 'error');
      return;
    }

    setAccountToRemove(null);
    setSelectedInspectUser(prev => prev?.id === target.id ? null : prev);
    await loadActiveUsers();
    showToast(`${target.role === 'trainer' ? 'Trainer' : 'Student'} "${target.displayName}" and associated account data were permanently removed.`);
  };

  // ============================================================================
  // TAB 4: REPORTS & SUPERUSER MONITORING STATE
  // ============================================================================
  type ReportsSubView = 'examinations' | 'activities' | 'submissions' | 'progress';
  const [reportsSubView, setReportsSubView] = useState<ReportsSubView>('examinations');
  const [reportCourseFilter, setReportCourseFilter] = useState<string>('all');
  const [reportStatusFilter, setReportStatusFilter] = useState<string>('all');
  const [reportSearchQuery, setReportSearchQuery] = useState<string>('');
  const [reportSortBy, setReportSortBy] = useState<'name' | 'progress' | 'lastActivity' | 'registrationDate'>('progress');
  const [reportSortOrder, setReportSortOrder] = useState<'asc' | 'desc'>('desc');
  const [studentReports, setStudentReports] = useState<StudentReportRecord[]>([]);
  const [reportMetrics, setReportMetrics] = useState<ReportMetrics | null>(null);
  const [selectedStudentDetail, setSelectedStudentDetail] = useState<StudentReportRecord | null>(null);

  const [selectedExamReport, setSelectedExamReport] = useState<ExaminationReport | null>(null);
  const [showCreateExamReportModal, setShowCreateExamReportModal] = useState(false);
  const [reportFormCourseId, setReportFormCourseId] = useState('');
  const [reportFormExamId, setReportFormExamId] = useState('');
  const [reportFormDate, setReportFormDate] = useState(new Date().toISOString().split('T')[0]);

  // Admin Submission File & Answer Inspector Modal
  const [inspectSubmissionModal, setInspectSubmissionModal] = useState<
    | { kind: 'exam'; examSub: StudentExamSubmission }
    | { kind: 'assignment'; assignSub: StudentAssignmentSubmission }
    | null
  >(null);

  const loadStudentReports = async () => {
    const reports = await getStudentReports({
      courseFilter: reportCourseFilter,
      statusFilter: reportStatusFilter,
      searchQuery: reportSearchQuery,
      sortBy: reportSortBy,
      sortOrder: reportSortOrder,
    });
    setStudentReports(reports);
    setReportMetrics(getReportMetrics());
  };

  useEffect(() => {
    if (activeTab === 'reports') {
      loadStudentReports();
      loadCentralizedOperations();
    }
  }, [activeTab, reportCourseFilter, reportStatusFilter, reportSearchQuery, reportSortBy, reportSortOrder]);

  const handleExportCsv = () => {
    exportStudentReportsCsv(studentReports);
    showToast(`Exported ${studentReports.length} student telemetry records to CSV.`);
  };

  const handleGenerateExamReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportFormCourseId || !reportFormExamId) {
      showToast('Please select both a course and an examination.', 'error');
      return;
    }
    const courseObj = coursesList.find(c => c.id === reportFormCourseId);
    const examObj = allExamsList.find(ex => ex.id === reportFormExamId);
    const rep = await generateAndSaveReport({
      trainerId: currentUser.id,
      trainerName: currentUser.displayName || 'Administrator',
      courseId: reportFormCourseId,
      courseName: courseObj ? courseObj.name : 'All Courses',
      examinationId: reportFormExamId,
      examinationName: examObj ? examObj.title : 'Comprehensive Assessment',
      examinationDate: reportFormDate,
      reportTitle: `${examObj ? examObj.title : 'Examination'} Official Archive Report`,
    });
    setShowCreateExamReportModal(false);
    showToast(`Report "${rep.reportTitle}" generated and archived!`);
    await loadCentralizedOperations();
    setSelectedExamReport(rep);
  };

  // Compute Quota Display Cards (supports interactive preview states)
  const displayQuotas = useMemo(() => {
    const base = quotaData?.resources || [
      { id: 'db', name: 'Supabase PostgreSQL Database', used: 18.5, limit: 500, unit: 'MB', percentage: 3.7, status: 'Normal', description: 'Table data, indexes, session logs', resetCycle: 'Cumulative', warningThreshold: 70, lockThreshold: 85 },
      { id: 'storage', name: 'Supabase Private Storage (practical files)', used: 385, limit: 1024, unit: 'MB', percentage: 37.6, status: 'Normal', description: 'Course datasets, student lab uploads, sample paper PDFs', resetCycle: 'Cumulative', warningThreshold: 70, lockThreshold: 85 },
      { id: 'egress', name: 'Monthly Outbound Egress Bandwidth', used: 1.25, limit: 5, unit: 'GB', percentage: 25.0, status: 'Normal', description: 'Resets on 1st of next month', resetCycle: 'Monthly', warningThreshold: 70, lockThreshold: 85 },
    ];
    return base.map((r, i) => {
      let used = r.used;
      if (quotaPreviewMode === 'warning') {
        used = i === 0 ? 360 : i === 1 ? 740 : 3.65;
      } else if (quotaPreviewMode === 'critical') {
        used = i === 0 ? 435 : i === 1 ? 890 : 4.45;
      }
      const pct = Math.min(100, Number(((used / r.limit) * 100).toFixed(1)));
      return { ...r, used, percentage: pct };
    });
  }, [quotaData, quotaPreviewMode]);

  const roleCounts = useMemo(() => {
    const all = allRegisteredAccounts;
    return {
      all: Math.max(all.length, usersData.totalMatching),
      students: all.filter(a => a.role === 'student').length,
      teachers: all.filter(a => a.role === 'trainer' || a.role === 'reviewer').length,
    };
  }, [allRegisteredAccounts, usersData.totalMatching]);

  // Institutional Report Stats
  const avgExamScoreInstitutional = useMemo(() => {
    if (allExamSubmissions.length === 0) return '76.4';
    const avg = allExamSubmissions.reduce((acc, s) => acc + s.percentage, 0) / allExamSubmissions.length;
    return avg.toFixed(1);
  }, [allExamSubmissions]);

  const institutionalPassRate = useMemo(() => {
    if (allExamSubmissions.length === 0) return '88.5%';
    const passed = allExamSubmissions.filter(s => s.percentage >= 50).length;
    return `${Math.round((passed / allExamSubmissions.length) * 1000) / 10}%`;
  }, [allExamSubmissions]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Real-Time Toast Banner */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-[80] skeuo-card px-5 py-3.5 flex items-center gap-3 text-xs font-bold text-slate-800 shadow-2xl animate-in slide-in-from-bottom-3">
          <CheckCircle2 className={`w-4 h-4 shrink-0 ${toastType === 'error' ? 'text-red-600' : 'text-emerald-600'}`} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Welcome & Superuser Schedule Strip */}
      <div className="skeuo-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500 pulse-green" />
            <span>
              {currentUser.id === 'usr_adm_vikram_001' && !currentUser.isCustomAccount
                ? `Welcome, ${currentUser.displayName || 'Administrator'}!`
                : `Welcome to Analytix Bench Administration, ${currentUser.displayName || 'Administrator'}!`}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Exclusive superuser control over courses, trainers, student registrations, assessments, submissions, results, and account locks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => {
              setEditExamDate(masterExamSchedule.scheduledDate);
              setEditExamTime(masterExamSchedule.startTime);
              setEditExamTitle(masterExamSchedule.title);
              setEditExamCourse(masterExamSchedule.courseName);
              setEditExamDuration(masterExamSchedule.durationMinutes);
              setEditExamInstructions(masterExamSchedule.instructions);
              setShowExamScheduleModal(true);
            }}
            className="skeuo-btn px-4 py-2 text-xs flex items-center gap-2 text-slate-700"
          >
            <Calendar className="w-3.5 h-3.5 text-rose-500" />
            <span>Official Exam Schedule: {masterExamSchedule.formattedDateTime}</span>
          </button>

          <span className="skeuo-pill px-3.5 py-2 rounded-full text-xs font-bold text-emerald-700 flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Supabase Cloud Synced</span>
          </span>
        </div>
      </div>

      {/* Pending Student Registration Notifications */}
      {pendingStudents.length > 0 && (
        <div className="skeuo-card p-4 border-2 border-amber-300 bg-amber-50/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <span className="px-2.5 py-1 rounded-full bg-amber-600 text-white font-extrabold">
              {pendingStudents.length} New
            </span>
            <div>
              <div className="font-extrabold text-amber-900">
                New Student Registration{pendingStudents.length > 1 ? 's' : ''} Awaiting Batch &amp; Cohort Approval
              </div>
              <div className="text-amber-800">
                {pendingStudents.map(s => `${s.displayName} (${s.email})`).join(', ')}
              </div>
            </div>
          </div>
          <button
            onClick={() => handleTabChange('users')}
            className="skeuo-btn-primary px-4 py-2 text-xs shrink-0"
          >
            Review &amp; Assign Batch &rarr;
          </button>
        </div>
      )}

      {/* Admin Proctoring Auto-Submit Violation Notifications */}
      {proctoringAlerts.filter(a => !a.acknowledgedBy.includes(currentUser.id)).length > 0 && (
        <div className="skeuo-card p-4 border-2 border-red-300 bg-red-50/75 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-extrabold text-red-700 uppercase tracking-wider">
              <ShieldAlert className="w-4 h-4 text-red-600" />
              <span>Proctoring Violation Auto-Submit Notifications</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">
              {proctoringAlerts.filter(a => !a.acknowledgedBy.includes(currentUser.id)).length} Active
            </span>
          </div>
          <div className="space-y-2">
            {proctoringAlerts
              .filter(a => !a.acknowledgedBy.includes(currentUser.id))
              .map(al => (
                <div key={al.id} className="skeuo-inset p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-slate-800">{al.message}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        const match = allExamSubmissions.find(s => s.examinationId === al.examinationId && s.studentId === al.studentId);
                        if (match) {
                          setInspectSubmissionModal({ kind: 'exam', examSub: match });
                        } else {
                          handleTabChange('reports');
                          setReportsSubView('submissions');
                        }
                        acknowledgeProctoringAlert(al.id, currentUser.id);
                        loadCentralizedOperations();
                      }}
                      className="skeuo-btn-primary px-3 py-1.5 text-[11px]"
                    >
                      Open Violation Record →
                    </button>
                    <button
                      onClick={() => { acknowledgeProctoringAlert(al.id, currentUser.id); loadCentralizedOperations(); }}
                      className="skeuo-btn px-2.5 py-1.5 text-[11px]"
                    >
                      Acknowledge
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: QUOTA MONITOR                                                  */}
      {/* ===================================================================== */}
      {activeTab === 'quotas' && (
        <section className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-800 tracking-tight">{"Infrastructure Quota Monitor & Circuit Breakers"}</h2>
              <p className="text-sm text-slate-500 mt-1">
                Real-time tracking of Supabase PostgreSQL Database, Private Storage, and Outbound Egress against allocated zero-cost quotas
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="skeuo-pill px-4 py-2 rounded-full flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 pulse-green" />
                <span className="text-xs font-bold text-emerald-700 tracking-wide">All Circuit Breakers Active</span>
              </div>
              <button
                onClick={() => { setQuotaPreviewMode('live'); loadQuotaData(); }}
                className="skeuo-btn px-4 py-2.5 text-sm flex items-center gap-2 text-slate-700"
              >
                <RefreshCw className={`w-4 h-4 text-rose-500 ${quotaLoading ? 'animate-spin' : ''}`} />
                <span>Refresh Quota Telemetry</span>
                <span className="sr-only">Sync Live Quota</span>
              </button>
            </div>
          </div>

          {/* 3 Dynamic Resource Cards with Skeuomorphic Dial Gauges + 70%/85% Markers */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {displayQuotas.map((q, idx) => {
              const Icon = idx === 0 ? Database : idx === 1 ? HardDrive : Globe;
              const isCrit = q.percentage >= 85;
              const isWarn = !isCrit && q.percentage >= 70;
              const statusLabel = isCrit ? 'CRITICAL LOCK WARNING' : isWarn ? 'WARNING (Approaching Limit)' : 'NORMAL (Optimal Health)';
              const badgeCls = isCrit ? 'bg-red-100 text-red-700' : isWarn ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700';
              const barGrad = isCrit
                ? 'linear-gradient(90deg, #F87171 0%, #DC2626 100%)'
                : isWarn
                ? 'linear-gradient(90deg, #FBBF24 0%, #D97706 100%)'
                : 'linear-gradient(90deg, #34D399 0%, #059669 100%)';
              const ringColor = isCrit ? '#EF4444' : isWarn ? '#F59E0B' : '#10B981';
              const warnVal = Number((q.limit * 0.7).toFixed(1));
              const critVal = Number((q.limit * 0.85).toFixed(1));

              return (
                <div key={q.id} className="skeuo-card skeuo-card-hover p-6 flex flex-col justify-between space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl skeuo-inset flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-slate-700" />
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-800 leading-snug">{q.name}</h3>
                      </div>
                      <div className="text-xl font-extrabold text-slate-900 pt-1">
                        {q.used} {q.unit} <span className="text-xs font-semibold text-slate-500">of {q.limit} {q.unit} ({q.percentage}%)</span>
                      </div>
                    </div>

                    {/* Skeuomorphic Circular Dial Gauge */}
                    <div
                      className="skeuo-dial-well shrink-0"
                      style={{ background: `conic-gradient(${ringColor} ${q.percentage * 3.6}deg, #DCE4EF 0deg)` }}
                    >
                      <div className="skeuo-dial-inner">
                        <span className="text-sm font-extrabold text-slate-800">{q.percentage}%</span>
                        <span className="text-[9px] font-bold uppercase text-slate-400">Used</span>
                      </div>
                    </div>
                  </div>

                  {/* Horizontal Progress Bar with 70% Warn & 85% Lock Markers */}
                  <div className="space-y-2 pt-1">
                    <div className="skeuo-progress-track">
                      <div className="skeuo-progress-fill" style={{ width: `${q.percentage}%`, background: barGrad }} />
                      <div className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-amber-500" style={{ left: '70%' }} title={`Warning Marker: 70% (${warnVal} ${q.unit})`} />
                      <div className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-red-600" style={{ left: '85%' }} title={`Critical Lock Marker: 85% (${critVal} ${q.unit})`} />
                    </div>
                    <div className="flex justify-between text-[10px] font-bold text-slate-400">
                      <span>0%</span>
                      <span className="text-amber-600">70% Warn ({warnVal} {q.unit})</span>
                      <span className="text-red-600">85% Lock ({critVal} {q.unit})</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/70 flex flex-col gap-2">
                    <p className="text-xs text-slate-500 font-medium">{q.description}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500">Status</span>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${badgeCls}`}>{statusLabel}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Threshold Color Legend + Circuit Breaker Architecture Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 skeuo-card p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Visual Threshold Color Legend</h3>
                  <span className="text-[11px] font-medium text-slate-400">{quotaLastSynced}</span>
                </div>
                <div className="space-y-2.5">
                  <div className="skeuo-inset px-3.5 py-2.5 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="w-3 h-3 rounded-full bg-emerald-500" />
                      <span className="text-xs font-semibold text-slate-700">&lt; 70% Utilization</span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">Normal / Healthy</span>
                  </div>
                  <div className="skeuo-inset px-3.5 py-2.5 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="w-3 h-3 rounded-full bg-amber-500" />
                      <span className="text-xs font-semibold text-slate-700">70% – 84% Utilization</span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">Warning State</span>
                  </div>
                  <div className="skeuo-inset px-3.5 py-2.5 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="w-3 h-3 rounded-full bg-red-500" />
                      <span className="text-xs font-semibold text-slate-700">&ge; 85% Utilization</span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700">Critical Lock Warning</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-white/70 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500">Preview Circuit State:</span>
                <div className="flex gap-1.5">
                  <button onClick={() => setQuotaPreviewMode('live')} className="skeuo-btn px-2.5 py-1 text-[11px]">Normal</button>
                  <button onClick={() => setQuotaPreviewMode('warning')} className="skeuo-btn px-2.5 py-1 text-[11px] text-amber-700">70% Warn</button>
                  <button onClick={() => setQuotaPreviewMode('critical')} className="skeuo-btn px-2.5 py-1 text-[11px] text-red-600">85% Lock</button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 skeuo-card p-6 flex flex-col justify-between space-y-5">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl skeuo-inset flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6 text-emerald-600" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">Server-Authoritative Integrity &amp; Automated Quota Circuit Breakers</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    All storage uploads, database writes, and outbound asset streams are metered server-side prior to execution. Crossing the <strong>70% Warning Marker</strong> dispatches alerts; crossing the <strong>85% Critical Lock Marker</strong> activates hard-cap protection preventing cloud overages.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="skeuo-inset p-3 rounded-xl text-center">
                  <div className="text-[11px] font-semibold text-slate-500">Protection Mode</div>
                  <div className="text-xs font-bold text-slate-800 mt-0.5">Hard-Cap Guard</div>
                </div>
                <div className="skeuo-inset p-3 rounded-xl text-center">
                  <div className="text-[11px] font-semibold text-slate-500">Billing Tier</div>
                  <div className="text-xs font-bold text-emerald-700 mt-0.5">$0.00 / Free Tier</div>
                </div>
                <div className="skeuo-inset p-3 rounded-xl text-center">
                  <div className="text-[11px] font-semibold text-slate-500">Telemetry Cadence</div>
                  <div className="text-xs font-bold text-slate-800 mt-0.5">Real-Time Sync</div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: COURSES & SECTION MANAGEMENT STUDIO                            */}
      {/* ===================================================================== */}
      {activeTab === 'courses' && (
        <section className="space-y-6">
          {/* VIEW A: MASTER COURSE DIRECTORY */}
          {courseView === 'list' && (
            <>
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-extrabold text-slate-800 tracking-tight">{"Course Curriculum & Learning Materials"}</h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Exclusive Admin authority: create courses, manage availability, edit modules, and synchronize automatically to Trainer &amp; Student portals.
                  </p>
                </div>
                <button
                  onClick={() => { setCreateCourseError(''); setCourseView('create_course'); }}
                  className="skeuo-btn-primary px-5 py-3 text-sm flex items-center gap-2 self-start md:self-auto"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Create Course</span>
                </button>
              </div>

              {coursesLoading ? (
                <div className="skeuo-card p-10 text-center text-sm text-slate-500">Loading courses directory...</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {coursesList.map(c => (
                    <div key={c.id} className="skeuo-card skeuo-card-hover p-6 flex flex-col justify-between space-y-5">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="skeuo-pill px-3 py-1 rounded-full text-[11px] font-bold text-indigo-700">{c.category}</span>
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            c.status === 'active'
                              ? 'bg-emerald-100 text-emerald-700'
                              : c.status === 'draft'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}>
                            {c.status === 'active' ? 'Published & Active' : c.status.toUpperCase()}
                          </span>
                        </div>
                        <h3 className="text-lg font-extrabold text-slate-800 leading-snug">{c.name}</h3>
                        <p className="text-xs text-slate-500 leading-relaxed">{c.description}</p>
                        {(c.cohortName || c.trainerName) && (
                          <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-semibold">
                            {c.cohortName && (
                              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                                Cohort: {c.cohortName}
                              </span>
                            )}
                            {c.trainerName && (
                              <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700">
                                Trainer: {c.trainerName}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="space-y-4">
                        <div className="skeuo-inset px-4 py-2.5 rounded-xl flex items-center justify-between text-xs font-semibold text-slate-600">
                          <span className="flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-rose-500" />
                            <span>{c.sectionCount} Sections</span>
                          </span>
                          <span className="text-slate-400">Updated {new Date(c.updatedAt).toLocaleDateString()}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            onClick={() => handleOpenCourseSections(c)}
                            className="skeuo-btn-primary flex-1 px-4 py-2.5 text-xs flex items-center justify-center gap-1.5"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>Manage Sections</span>
                          </button>
                          <button
                            onClick={() => handleOpenEditCourse(c)}
                            className="skeuo-btn px-3.5 py-2.5 text-xs flex items-center gap-1.5"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Edit Course</span>
                          </button>
                          <button
                            onClick={() => { setCourseToDelete(c); setShowCourseDeleteModal(true); }}
                            className="skeuo-btn px-3.5 py-2.5 text-xs text-red-600 flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Course</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* VIEW B: CREATE NEW COURSE */}
          {courseView === 'create_course' && (
            <div className="max-w-2xl mx-auto skeuo-card p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-800">Create New Course</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Immediately publishes to Trainer and Student catalogs upon save</p>
                </div>
                <button onClick={() => setCourseView('list')} className="skeuo-btn w-9 h-9 flex items-center justify-center !rounded-full">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {createCourseError && (
                <div className="skeuo-inset p-3 text-xs font-bold text-red-600 border border-red-200">{createCourseError}</div>
              )}

              <form onSubmit={handleCreateCourseSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Course Name *</label>
                  <input
                    type="text"
                    value={newCourseName}
                    onChange={(e) => setNewCourseName(e.target.value)}
                    placeholder="Enter course name"
                    className="w-full skeuo-inset px-4 py-2.5 text-sm text-slate-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Category</label>
                  <select
                    value={newCourseCategory}
                    onChange={(e) => setNewCourseCategory(e.target.value)}
                    className="w-full skeuo-inset px-4 py-2.5 text-sm text-slate-800 focus:outline-none"
                  >
                    <option value="Data & Analytics">Data &amp; Analytics</option>
                    <option value="Databases">Databases</option>
                    <option value="Programming">Programming</option>
                    <option value="Cyber Security">Cyber Security</option>
                    <option value="Machine Learning">Machine Learning</option>
                    <option value="Cloud & DevOps">Cloud &amp; DevOps</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">Cohort Name :</label>
                    <input
                      type="text"
                      value={newCourseCohortName}
                      onChange={(e) => setNewCourseCohortName(e.target.value)}
                      placeholder="e.g. Cohort 2026-Alpha"
                      className="w-full skeuo-inset px-4 py-2.5 text-sm text-slate-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">Trainer's Name :</label>
                    {availableTrainers.length > 0 ? (
                      <select
                        value={newCourseTrainerId}
                        onChange={(e) => {
                          setNewCourseTrainerId(e.target.value);
                          const tr = availableTrainers.find(t => t.id === e.target.value);
                          setNewCourseTrainerName(tr?.displayName || '');
                        }}
                        className="w-full skeuo-inset px-4 py-2.5 text-sm text-slate-800 focus:outline-none"
                      >
                        <option value="">-- Select Trainer --</option>
                        {availableTrainers.map(t => (
                          <option key={t.id} value={t.id}>{t.displayName}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={newCourseTrainerName}
                        onChange={(e) => setNewCourseTrainerName(e.target.value)}
                        placeholder="Enter trainer name"
                        className="w-full skeuo-inset px-4 py-2.5 text-sm text-slate-800 focus:outline-none"
                      />
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Course Overview</label>
                  <textarea
                    rows={3}
                    value={newCourseDescription}
                    onChange={(e) => setNewCourseDescription(e.target.value)}
                    placeholder="Brief description of syllabus and practical learning outcomes..."
                    className="w-full skeuo-inset px-4 py-2.5 text-sm text-slate-800 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={() => setCourseView('list')} className="skeuo-btn px-4 py-2.5 text-sm">Cancel</button>
                  <button type="submit" className="skeuo-btn-primary px-5 py-2.5 text-sm">{"Save & Proceed →"}</button>
                </div>
              </form>
            </div>
          )}

          {/* VIEW C: COURSE SECTION MANAGEMENT & SECTION EDITOR */}
          {(courseView === 'section_list' || courseView === 'add_section' || courseView === 'edit_section') && selectedCourse && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-1.5">
                    <button onClick={() => setCourseView('list')} className="hover:text-rose-600 flex items-center gap-1 cursor-pointer">
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Courses</span>
                    </button>
                    <span>/</span>
                    <span className="text-slate-700">{selectedCourse.name}</span>
                    <span>/</span>
                    <span className="text-rose-600">Course Section Management</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-2xl font-extrabold text-slate-800 tracking-tight">{selectedCourse.name}</h2>
                    <span className="skeuo-pill px-3 py-1 rounded-full text-xs font-bold text-slate-700">
                      {sectionsList.length} Sections
                    </span>
                  </div>
                </div>
                <button onClick={handleOpenAddSection} className="skeuo-btn-primary px-5 py-2.5 text-sm flex items-center gap-2 self-start md:self-auto">
                  <Plus className="w-4 h-4" />
                  <span>+ Add Section</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Column: Existing Sections */}
                <div className="lg:col-span-5 skeuo-card p-5 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-white/70">
                    <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Curriculum Chapters</h3>
                    <span className="text-[11px] font-medium text-slate-400">{sectionsList.length} total</span>
                  </div>

                  {sectionsList.length === 0 ? (
                    <div className="skeuo-inset p-6 text-center text-xs text-slate-500">
                      No sections yet. Click <strong>+ Add Section</strong> to author Chapter 1.
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
                      {sectionsList.map(sec => {
                        const isSelected = selectedSection?.id === sec.id && (courseView === 'edit_section');
                        return (
                          <div
                            key={sec.id}
                            className={`p-4 rounded-2xl transition-all ${isSelected ? 'skeuo-tab-active ring-2 ring-rose-400/50' : 'skeuo-inset'}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1 min-w-0">
                                <div className="text-xs font-extrabold text-slate-800">{sec.orderIndex}. {sec.name}</div>
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500">
                                  <span className="text-emerald-700 font-semibold">{sec.learningMaterial ? 'Material Included' : 'No Notes'}</span>
                                  <span>&bull;</span>
                                  <span>{sec.attachments.length} Attachments</span>
                                  <span>&bull;</span>
                                  <span>{sec.links.length} Links</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  onClick={() => handleOpenEditSection(sec)}
                                  className="skeuo-btn w-8 h-8 flex items-center justify-center !rounded-lg text-indigo-600"
                                  title="Edit Content"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => { setSectionToDelete(sec); setShowSectionDeleteModal(true); }}
                                  className="skeuo-btn w-8 h-8 flex items-center justify-center !rounded-lg text-red-600"
                                  title="Delete Section"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Right Column: Rich Section Authoring & Editor Panel */}
                <div className="lg:col-span-7 skeuo-card p-6">
                  {courseView === 'section_list' ? (
                    <div className="py-16 text-center space-y-3">
                      <div className="w-14 h-14 rounded-2xl skeuo-inset mx-auto flex items-center justify-center">
                        <BookOpen className="w-6 h-6 text-rose-500" />
                      </div>
                      <p className="text-sm font-semibold text-slate-700">
                        Select a section on the left to edit, or click <strong>+ Add Section</strong>.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleSaveSectionSubmit} className="space-y-5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-extrabold text-slate-800">
                          {courseView === 'add_section' ? 'Add New Section' : 'Edit Section Content'}
                        </h3>
                        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full skeuo-pill text-slate-600">
                          Markdown &amp; Datasets
                        </span>
                      </div>

                      {sectionSaveError && (
                        <div className="skeuo-inset p-3 text-xs font-bold text-red-600">{sectionSaveError}</div>
                      )}

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">Section Title *</label>
                        <input
                          type="text"
                          value={sectionName}
                          onChange={(e) => setSectionName(e.target.value)}
                          placeholder="Enter section name"
                          className="w-full skeuo-inset px-4 py-2.5 text-sm font-medium text-slate-800 focus:outline-none"
                        />
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <label className="text-xs font-bold text-slate-600">Learning Material Rich-Text Editor</label>
                          <div className="flex items-center gap-1.5">
                            <button type="button" onClick={() => insertRichTag('**', '**')} className="skeuo-btn px-2 py-1 text-[10px]">Bold</button>
                            <button type="button" onClick={() => insertRichTag('\n## ', '')} className="skeuo-btn px-2 py-1 text-[10px]">H2</button>
                            <button type="button" onClick={() => insertRichTag('\n```sql\n', '\n```\n')} className="skeuo-btn px-2 py-1 text-[10px]">Code</button>
                            <div className="skeuo-inset p-1 rounded-xl flex gap-1 ml-1">
                              <button
                                type="button"
                                onClick={() => setMaterialEditorMode('write')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${materialEditorMode === 'write' ? 'skeuo-tab-active' : 'skeuo-tab-inactive'}`}
                              >
                                Edit Mode
                              </button>
                              <button
                                type="button"
                                onClick={() => setMaterialEditorMode('preview')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${materialEditorMode === 'preview' ? 'skeuo-tab-active' : 'skeuo-tab-inactive'}`}
                              >
                                Live Preview Mode
                              </button>
                            </div>
                          </div>
                        </div>
                        {materialEditorMode === 'write' ? (
                          <textarea
                            rows={7}
                            value={learningMaterial}
                            onChange={(e) => setLearningMaterial(e.target.value)}
                            className="w-full skeuo-inset p-4 text-xs font-mono text-slate-800 focus:outline-none leading-relaxed"
                          />
                        ) : (
                          <div
                            className="skeuo-inset p-4 min-h-[175px] max-h-[260px] overflow-y-auto md-preview"
                            dangerouslySetInnerHTML={{ __html: renderSimpleMarkdown(learningMaterial) }}
                          />
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">External Resource Links</label>
                        <div className="flex flex-wrap gap-2 mb-2">
                          <input
                            type="text"
                            value={newLinkTitle}
                            onChange={(e) => setNewLinkTitle(e.target.value)}
                            placeholder="Resource Title"
                            className="flex-1 min-w-[140px] skeuo-inset px-3 py-2 text-xs text-slate-800 focus:outline-none"
                          />
                          <input
                            type="url"
                            value={newLinkUrl}
                            onChange={(e) => setNewLinkUrl(e.target.value)}
                            placeholder="https://..."
                            className="flex-1 min-w-[160px] skeuo-inset px-3 py-2 text-xs text-slate-800 focus:outline-none"
                          />
                          <button type="button" onClick={handleAddLink} className="skeuo-btn px-3.5 py-2 text-xs">
                            Add Link
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {sectionLinks.map((lnk, idx) => (
                            <span key={lnk.id || idx} className="skeuo-pill px-3 py-1 rounded-full text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                              <LinkIcon className="w-3 h-3 text-indigo-600" />
                              <span>{lnk.title}</span>
                              <button
                                type="button"
                                onClick={() => setSectionLinks(sectionLinks.filter((_, i) => i !== idx))}
                                className="text-red-500 hover:text-red-700 ml-1 font-bold cursor-pointer"
                              >
                                &times;
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold text-slate-600">Private Storage File Upload Dropzone</label>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Max 20 MB per file (Zero-Cost Tier Safe)
                          </span>
                        </div>
                        <label className="skeuo-inset p-4 rounded-2xl border-2 border-dashed border-slate-300 flex flex-col items-center text-center cursor-pointer hover:border-rose-400 transition-colors">
                          <input
                            type="file"
                            className="hidden"
                            accept=".xlsx,.sql,.pbix,.pdf,.py"
                            onChange={handleFileUpload}
                          />
                          <UploadCloud className="w-6 h-6 text-rose-500 mb-1" />
                          <span className="text-xs font-semibold text-slate-700">
                            {isUploadingFile ? 'Uploading to Private Storage...' : 'Attach / Upload File (.xlsx, .sql, .pbix, .pdf, .py)'}
                          </span>
                        </label>
                        <div className="mt-2.5 space-y-1.5">
                          {sectionAttachments.map((att) => (
                            <div key={att.id} className="skeuo-inset px-3.5 py-2 rounded-xl flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2 font-semibold text-slate-700">
                                <Paperclip className="w-3.5 h-3.5 text-emerald-600" />
                                <span>{att.fileName}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setSectionAttachments(sectionAttachments.filter(a => a.id !== att.id))}
                                className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-3 pt-2">
                        <button type="button" onClick={() => setCourseView('section_list')} className="skeuo-btn px-4 py-2.5 text-sm">
                          Cancel
                        </button>
                        <button type="submit" className="skeuo-btn-primary px-5 py-2.5 text-sm flex items-center gap-2">
                          <Save className="w-4 h-4" />
                          <span>{"Submit & Save Section"}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: ACTIVE USERS — DIRECTORY, TRAINER ASSIGNMENT & ACCOUNT LOCK    */}
      {/* ===================================================================== */}
      {activeTab === 'users' && (
        <section className="space-y-6">
          {/* Pending Student Approvals Queue */}
          {pendingStudents.length > 0 && (
            <div className="skeuo-card p-5 border-2 border-amber-200 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-slate-800">
                    Pending Student Approvals ({pendingStudents.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Assign a Batch Name and Cohort, then click Accept to unlock courses and materials for the student.
                  </p>
                </div>
              </div>
              <div className="space-y-3">
                {pendingStudents.map(stu => (
                  <div key={stu.id} className="skeuo-inset p-4 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-800">{stu.displayName}</div>
                      <div className="text-xs text-slate-500">
                        {stu.email} {stu.phone ? `• ${stu.phone}` : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={pendingBatchDrafts[stu.id] || ''}
                        onChange={(e) => setPendingBatchDrafts(prev => ({ ...prev, [stu.id]: e.target.value }))}
                        placeholder="Batch Name (e.g. Batch-2026-A)"
                        className="skeuo-inset px-3 py-2 text-xs text-slate-800 w-44 focus:outline-none"
                      />
                      <select
                        value={pendingCohortIdDrafts[stu.id] || ''}
                        onChange={(e) => setPendingCohortIdDrafts(prev => ({ ...prev, [stu.id]: e.target.value }))}
                        className="skeuo-inset px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
                      >
                        <option value="">+ Create New Cohort</option>
                        {cohortsList.map(c => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                      {!pendingCohortIdDrafts[stu.id] && (
                        <input
                          type="text"
                          value={pendingCohortNameDrafts[stu.id] || ''}
                          onChange={(e) => setPendingCohortNameDrafts(prev => ({ ...prev, [stu.id]: e.target.value }))}
                          placeholder="New Cohort Name"
                          className="skeuo-inset px-3 py-2 text-xs text-slate-800 w-40 focus:outline-none"
                        />
                      )}
                      <button
                        disabled={approvalBusyId === stu.id}
                        onClick={() => void handleApprovePendingStudent(stu)}
                        className="skeuo-btn-primary px-4 py-2 text-xs disabled:opacity-60"
                      >
                        {approvalBusyId === stu.id ? 'Saving...' : 'Accept & Assign'}
                      </button>
                      <button
                        disabled={approvalBusyId === stu.id}
                        onClick={() => void handleRejectPendingStudent(stu)}
                        className="skeuo-btn px-3 py-2 text-xs text-red-600 disabled:opacity-60"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Pending Course Enrollment & Drop Requests */}
          {pendingEnrollmentRequests.length > 0 && (
            <div className="skeuo-card p-5 border-2 border-indigo-200 space-y-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-800">
                  Student Course Enrollment &amp; Drop Requests ({pendingEnrollmentRequests.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Students cannot enroll in or drop courses without Administrator approval.
                </p>
              </div>
              <div className="space-y-2.5">
                {pendingEnrollmentRequests.map(req => {
                  const isDrop = req.status === 'drop_requested';
                  return (
                    <div key={req.id} className="skeuo-inset p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            isDrop ? 'bg-red-100 text-red-700' : 'bg-indigo-100 text-indigo-700'
                          }`}>
                            {isDrop ? 'Course Drop Request' : 'Course Enroll Request'}
                          </span>
                          <span className="font-bold text-slate-800">{req.studentName}</span>
                          <span className="text-slate-500">({req.studentEmail})</span>
                        </div>
                        <div className="mt-1 text-slate-600">
                          Course: <strong>{req.courseName}</strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          disabled={enrollmentReqBusyId === req.id}
                          onClick={() => void handleDecideEnrollmentRequest(req, true)}
                          className="skeuo-btn-primary px-3.5 py-1.5 text-xs disabled:opacity-60"
                        >
                          {isDrop ? 'Approve Drop' : 'Approve Enroll'}
                        </button>
                        <button
                          disabled={enrollmentReqBusyId === req.id}
                          onClick={() => void handleDecideEnrollmentRequest(req, false)}
                          className="skeuo-btn px-3 py-1.5 text-xs text-red-600 disabled:opacity-60"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-800 tracking-tight">{"Active Users, Trainer Assignment & Account Lock Control"}</h2>
              <p className="text-sm text-slate-500 mt-1">
                Newly registered students appear automatically. Assign trainers, inspect submissions/results, and lock or unlock accounts in real time.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearchQuery}
                  onChange={(e) => { setUserSearchQuery(e.target.value); setUserCurrentPage(1); }}
                  placeholder="Search name or email..."
                  className="w-full skeuo-inset pl-10 pr-4 py-2.5 text-xs font-medium text-slate-800 focus:outline-none"
                />
              </div>
              <select
                value={userCourseFilter}
                onChange={(e) => { setUserCourseFilter(e.target.value); setUserCurrentPage(1); }}
                className="skeuo-inset px-3.5 py-2.5 text-xs font-semibold text-slate-700 focus:outline-none"
              >
                <option value="all">All Enrolled Courses</option>
                {coursesList.map(c => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Role Filter Capsules */}
          <div className="flex flex-wrap items-center gap-2.5">
            {[
              { key: 'all' as const, label: `All Users (${roleCounts.all})` },
              { key: 'students' as const, label: `Students (${roleCounts.students})` },
              { key: 'teachers' as const, label: `Teachers / Evaluators (${roleCounts.teachers})` },
            ].map(r => (
              <button
                key={r.key}
                onClick={() => { setUserRoleFilter(r.key); setUserCurrentPage(1); }}
                className={`px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  userRoleFilter === r.key ? 'skeuo-pill-active' : 'skeuo-pill text-slate-600 hover:text-slate-900'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {/* Master User Data Table */}
          <div className="skeuo-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-white/30">
                    <th className="py-3.5 px-5">User Identity</th>
                    <th className="py-3.5 px-4">Email Address</th>
                    <th className="py-3.5 px-4">System Role</th>
                    <th className="py-3.5 px-4">Course Name</th>
                    <th className="py-3.5 px-4">Assigned Trainer / Track</th>
                    <th className="py-3.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/60 text-xs sm:text-sm">
                  {usersData.users.map(u => (
                    <tr key={u.id} className="hover:bg-white/40 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div className="relative w-10 h-10 rounded-full skeuo-pill flex items-center justify-center font-bold text-xs text-slate-700 shrink-0">
                            {u.displayName.split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase()}
                            {u.isOnline && <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white absolute -bottom-0.5 -right-0.5" title="Online Now" />}
                          </div>
                          <div>
                            <div className="font-bold text-slate-800">{u.displayName}</div>
                            <div className="text-[11px] font-semibold text-slate-400">
                              {u.registrationDate} {u.isCustomAccount ? '• Newly Registered' : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                          <span>{u.email}</span>
                          <button
                            onClick={() => { navigator.clipboard?.writeText(u.email); showToast(`Copied ${u.email}`); }}
                            className="text-slate-400 hover:text-rose-500 cursor-pointer"
                            title="Copy Email"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          u.role === 'admin'
                            ? 'bg-amber-200/60 text-amber-900'
                            : u.role === 'trainer' || u.role === 'reviewer'
                            ? 'bg-orange-100 text-orange-800'
                            : 'bg-indigo-100 text-indigo-800'
                        }`}>
                          {u.roleLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {u.role === 'student' ? (
                          u.enrolledCourses.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {u.enrolledCourses.map((cn, idx) => (
                                <span key={idx} className="skeuo-pill px-2 py-0.5 rounded-full text-[11px] font-bold text-indigo-700">
                                  {cn}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">No Courses Assigned</span>
                          )
                        ) : (
                          <span className="text-xs font-medium text-slate-500">All Active Courses</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {u.role === 'student' ? (
                          u.assignedTrainerName ? (
                            <span className="skeuo-pill px-2.5 py-1 rounded-full text-[11px] font-bold text-emerald-700">
                              {u.assignedTrainerName}
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                              Unassigned
                            </span>
                          )
                        ) : (
                          <span className="text-xs font-medium text-slate-500">{u.associatedCourse}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenInspectUser(u)}
                            className="skeuo-btn px-3.5 py-1.5 text-xs font-bold text-slate-700"
                          >
                            Inspect &amp; Manage
                          </button>
                          {u.role === 'student' && (
                            <button
                              onClick={() => setAccountToRemove({
                                id: u.id,
                                displayName: u.displayName,
                                email: u.email,
                                role: u.role,
                              })}
                              className="skeuo-btn px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"
                              title="Permanently remove student"
                              aria-label={`Permanently remove student ${u.displayName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-4 border-t border-white/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white/20">
              <span className="text-xs font-semibold text-slate-600">
                Page {usersData.currentPage} of {usersData.totalPages} • Showing {usersData.users.length} of {usersData.totalMatching} users
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={usersData.currentPage <= 1}
                  onClick={() => setUserCurrentPage(p => Math.max(1, p - 1))}
                  className="skeuo-btn px-3.5 py-1.5 text-xs disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  disabled={usersData.currentPage >= usersData.totalPages}
                  onClick={() => setUserCurrentPage(p => Math.min(usersData.totalPages, p + 1))}
                  className="skeuo-btn px-3.5 py-1.5 text-xs disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 4B: TRAINERS — ADMIN-ONLY TRAINER PROVISIONING                    */}
      {/* ===================================================================== */}
      {activeTab === 'trainers' && (
        <section className="space-y-6">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-800 tracking-tight">Trainer Account Management</h2>
            <p className="text-sm text-slate-500 mt-1">
              Add Trainer accounts using the email ID provided by the trainer. Trainers must change their temporary password on first login.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleProvisionTrainer} className="skeuo-card p-6 space-y-4">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">
                Add New Trainer
              </h3>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Trainer Full Name</label>
                <input
                  type="text"
                  name="new-trainer-name"
                  autoComplete="off"
                  required
                  value={trainerFullName}
                  onChange={(e) => setTrainerFullName(e.target.value)}
                  placeholder="e.g. Ananya Rao"
                  className="w-full skeuo-inset px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Trainer Email ID</label>
                <input
                  type="email"
                  name="new-trainer-email"
                  autoComplete="off"
                  required
                  value={trainerEmail}
                  onChange={(e) => setTrainerEmail(e.target.value)}
                  placeholder="trainer@domain.com"
                  className="w-full skeuo-inset px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Assign Cohort</label>
                <select
                  value={trainerCohortId}
                  onChange={(e) => setTrainerCohortId(e.target.value)}
                  className="w-full skeuo-inset px-3.5 py-2.5 text-xs font-semibold text-slate-700 focus:outline-none"
                >
                  <option value="">+ Create New Cohort</option>
                  {cohortsList.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              {!trainerCohortId && (
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">New Cohort Name</label>
                  <input
                    type="text"
                    value={trainerNewCohortName}
                    onChange={(e) => setTrainerNewCohortName(e.target.value)}
                    placeholder="e.g. Cohort 2026-Alpha"
                    className="w-full skeuo-inset px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Batch Name</label>
                <input
                  type="text"
                  value={trainerBatchName}
                  onChange={(e) => setTrainerBatchName(e.target.value)}
                  placeholder="e.g. Batch-2026-A"
                  className="w-full skeuo-inset px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-600">Temporary Password</label>
                  <button
                    type="button"
                    onClick={() => setTrainerTempPassword(`Trn@${Math.random().toString(36).slice(-6)}9!`)}
                    className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Generate Strong
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={trainerTempPassword}
                  onChange={(e) => setTrainerTempPassword(e.target.value)}
                  placeholder="Min 8 chars (share with trainer)"
                  className="w-full skeuo-inset px-3.5 py-2.5 text-xs font-mono text-slate-800 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={trainerProvisioning}
                className="w-full skeuo-btn-primary py-2.5 text-xs disabled:opacity-60"
              >
                {trainerProvisioning ? 'Creating Trainer in Supabase...' : 'Create Trainer Account'}
              </button>
            </form>

            <div className="lg:col-span-2 skeuo-card overflow-hidden">
              <div className="px-5 py-4 border-b border-white/70 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Provisioned Trainers ({allTrainersList.length})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-white/30">
                      <th className="py-3 px-5">Trainer</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Cohort / Batch</th>
                      <th className="py-3 px-4">Password Status</th>
                      <th className="py-3 px-5 text-right">Account</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/60 text-xs">
                    {allTrainersList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          No trainers provisioned yet. Use the form on the left to add a trainer.
                        </td>
                      </tr>
                    ) : (
                      allTrainersList.map(tr => {
                        const cohortLabel = cohortsList.find(c => c.id === tr.cohortId)?.name;
                        return (
                        <tr key={tr.id} className="hover:bg-white/40 transition-colors">
                          <td className="py-3.5 px-5 font-bold text-slate-800">{tr.displayName}</td>
                          <td className="py-3.5 px-4 text-slate-600">{tr.email}</td>
                          <td className="py-3.5 px-4 text-slate-700 font-semibold">
                            {cohortLabel || tr.batchName ? (
                              <span>
                                {cohortLabel || 'Cohort'} {tr.batchName ? `• ${tr.batchName}` : ''}
                              </span>
                            ) : (
                              <span className="text-slate-400">Unassigned</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              tr.mustChangePassword
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}>
                              {tr.mustChangePassword ? 'Must Change on First Login' : 'Password Active'}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <div className="flex items-center justify-end gap-2">
                            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              tr.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                            }`}>
                              {tr.isActive ? 'Active' : 'Locked'}
                            </span>
                            <button
                              onClick={() => setAccountToRemove({
                                id: tr.id,
                                displayName: tr.displayName,
                                email: tr.email,
                                role: tr.role,
                              })}
                              className="skeuo-btn px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"
                              title="Permanently remove trainer"
                              aria-label={`Permanently remove trainer ${tr.displayName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: REPORTS & SUPERUSER SUBMISSIONS / ASSESSMENTS ARCHIVE          */}
      {/* ===================================================================== */}
      {activeTab === 'reports' && (
        <section className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-800 tracking-tight">
                Institutional Performance, Submissions &amp; Examination Reports Archive
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Verified cross-cohort examination results, trainer-authored activities, live student submissions, and telemetry
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 no-print">
              <button
                onClick={() => setShowCreateExamReportModal(true)}
                className="skeuo-btn px-4 py-2 text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-rose-500" />
                <span>+ Create Report</span>
              </button>
              <button
                onClick={handleExportCsv}
                className="skeuo-btn px-4 py-2 text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>Export CSV Report</span>
              </button>
              <button
                onClick={() => window.print()}
                className="skeuo-btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Official Archive</span>
              </button>
            </div>
          </div>

          {/* 4 Top Institutional Health Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="skeuo-card p-5 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-500">Total Examinations &amp; Assignments</div>
                <div className="text-2xl font-extrabold text-slate-800 mt-1">{allExamsList.length + allAssignmentsList.length}</div>
                <div className="text-[11px] font-semibold text-emerald-600 mt-0.5">{allExamsList.length} Exams • {allAssignmentsList.length} Labs</div>
              </div>
              <div className="w-12 h-12 rounded-2xl skeuo-inset flex items-center justify-center">
                <ClipboardCheck className="w-5 h-5 text-rose-500" />
              </div>
            </div>
            <div className="skeuo-card p-5 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-500">Total Student Submissions</div>
                <div className="text-2xl font-extrabold text-slate-800 mt-1">{allExamSubmissions.length + allAssignSubmissions.length}</div>
                <div className="text-[11px] font-semibold text-slate-500 mt-0.5">Live Synchronized Records</div>
              </div>
              <div className="w-12 h-12 rounded-2xl skeuo-inset flex items-center justify-center">
                <GraduationCap className="w-5 h-5 text-amber-600" />
              </div>
            </div>
            <div className="skeuo-card p-5 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-500">Institutional Pass Rate</div>
                <div className="text-2xl font-extrabold text-emerald-600 mt-1">{institutionalPassRate}</div>
                <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">Passed Threshold</div>
              </div>
              <div className="w-12 h-12 rounded-2xl skeuo-inset flex items-center justify-center">
                <Award className="w-5 h-5 text-emerald-600" />
              </div>
            </div>
            <div className="skeuo-card p-5 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-500">Average Examination Score</div>
                <div className="text-2xl font-extrabold text-slate-800 mt-1">{avgExamScoreInstitutional}%</div>
                <div className="text-[11px] font-semibold text-fuchsia-600 mt-0.5">Cross-Cohort Mean</div>
              </div>
              <div className="w-12 h-12 rounded-2xl skeuo-inset flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-fuchsia-600" />
              </div>
            </div>
          </div>

          {/* Sub-View Switcher inside Reports Tab */}
          <div className="skeuo-inset p-1.5 inline-flex flex-wrap gap-1.5 no-print">
            {[
              { id: 'examinations' as const, label: `Examination Reports Archive (${examReportsList.length})` },
              { id: 'submissions' as const, label: `All Student Submissions & Results (${allExamSubmissions.length + allAssignSubmissions.length})` },
              { id: 'activities' as const, label: `All Assessments & Assignments (${allExamsList.length + allAssignmentsList.length})` },
              { id: 'progress' as const, label: `Student Progress Telemetry (${studentReports.length})` },
            ].map(sv => (
              <button
                key={sv.id}
                onClick={() => setReportsSubView(sv.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                  reportsSubView === sv.id ? 'skeuo-tab-active' : 'skeuo-tab-inactive'
                }`}
              >
                {sv.label}
              </button>
            ))}
          </div>

          {/* SUB-VIEW 1: SHARED EXAMINATION REPORTS ARCHIVE */}
          {reportsSubView === 'examinations' && (
            <div className="skeuo-card overflow-hidden">
              <div className="px-5 py-4 border-b border-white/70 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Examination Reports Archive</h3>
                <span className="text-xs font-medium text-slate-500">Shared live with Trainer Reports Ledger</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-white/30">
                      <th className="py-3.5 px-5">Report / Exam Title</th>
                      <th className="py-3.5 px-4">Course Name</th>
                      <th className="py-3.5 px-4">Date</th>
                      <th className="py-3.5 px-4">Candidates</th>
                      <th className="py-3.5 px-4">Turnout %</th>
                      <th className="py-3.5 px-4">Pass Rate</th>
                      <th className="py-3.5 px-4">Avg Score</th>
                      <th className="py-3.5 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/60 text-xs sm:text-sm">
                    {examReportsList.map(rep => {
                      const turnoutPct = rep.totalStudents > 0 ? Math.round((rep.submittedCount / rep.totalStudents) * 100) : 0;
                      return (
                        <tr key={rep.id} className="hover:bg-white/40 transition-colors">
                          <td className="py-3.5 px-5 font-bold text-slate-800">{rep.reportTitle}</td>
                          <td className="py-3.5 px-4 text-xs font-medium text-slate-600">{rep.courseName}</td>
                          <td className="py-3.5 px-4 text-xs font-semibold text-slate-500">{rep.examinationDate}</td>
                          <td className="py-3.5 px-4 text-xs font-bold text-slate-700">{rep.submittedCount} / {rep.totalStudents}</td>
                          <td className="py-3.5 px-4 text-xs font-bold text-indigo-700">{turnoutPct}%</td>
                          <td className="py-3.5 px-4">
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">{rep.passPercentage}%</span>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-extrabold text-slate-800">{rep.averageMarks}</td>
                          <td className="py-3.5 px-5 text-right space-x-2">
                            <button
                              onClick={() => setSelectedExamReport(rep)}
                              className="skeuo-btn px-3 py-1.5 text-xs text-rose-600"
                            >
                              View Cohort Ledger &rarr;
                            </button>
                            <button
                              onClick={() => exportReportToCsv(rep)}
                              className="skeuo-btn px-2.5 py-1.5 text-xs text-emerald-700"
                            >
                              CSV
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUB-VIEW 2: ALL STUDENT SUBMISSIONS & RESULTS (CENTRALIZED SHARED QUEUE) */}
          {reportsSubView === 'submissions' && (
            <div className="skeuo-card overflow-hidden">
              <div className="px-5 py-4 border-b border-white/70 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Centralized Student Submissions &amp; Results ({allExamSubmissions.length + allAssignSubmissions.length})
                </h3>
                <span className="text-xs font-medium text-slate-500">Same live backend store as Trainer Submissions</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-white/30">
                      <th className="py-3.5 px-5">Student</th>
                      <th className="py-3.5 px-4">Course</th>
                      <th className="py-3.5 px-4">Assessment / Assignment</th>
                      <th className="py-3.5 px-4">Trainer</th>
                      <th className="py-3.5 px-4">Submitted File / Type</th>
                      <th className="py-3.5 px-4">Status &amp; Marks</th>
                      <th className="py-3.5 px-5 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/60 text-xs sm:text-sm">
                    {allAssignSubmissions.map(sub => (
                      <tr key={sub.id} className="hover:bg-white/40 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="font-bold text-slate-800">{sub.studentName}</div>
                          <div className="text-[11px] text-slate-500">{sub.studentEmail}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-600">{sub.courseName}</td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase mr-1.5">Assignment</span>
                          <span className="font-semibold text-slate-800">{sub.assignmentTitle}</span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">{sub.assignedTrainerName || 'Assigned Trainer'}</td>
                        <td className="py-3.5 px-4 font-mono text-xs text-indigo-700">{sub.fileName}</td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            sub.evaluationStatus === 'evaluated' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {sub.evaluationStatus === 'evaluated' ? `Evaluated (${sub.obtainedMarks ?? 0}/${sub.maxMarks})` : 'Pending Grading'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            onClick={() => setInspectSubmissionModal({ kind: 'assignment', assignSub: sub })}
                            className="skeuo-btn px-3 py-1.5 text-xs text-rose-600"
                          >
                            View File &amp; Feedback
                          </button>
                        </td>
                      </tr>
                    ))}
                    {allExamSubmissions.map(sub => (
                      <tr key={sub.id} className="hover:bg-white/40 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="font-bold text-slate-800">{sub.studentName}</div>
                          <div className="text-[11px] text-slate-500">{sub.studentEmail}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-600">{sub.courseName}</td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold uppercase mr-1.5">Assessment</span>
                          <span className="font-semibold text-slate-800">{sub.examinationTitle}</span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">{sub.assignedTrainerName || 'Course Trainer'}</td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{sub.answers.length} MCQ Responses</td>
                        <td className="py-3.5 px-4">
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">
                            {sub.obtainedMarks} / {sub.totalMarks} ({sub.percentage}%)
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            onClick={() => setInspectSubmissionModal({ kind: 'exam', examSub: sub })}
                            className="skeuo-btn px-3 py-1.5 text-xs text-indigo-700"
                          >
                            View Script &amp; Result
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUB-VIEW 3: ALL ASSESSMENTS & ASSIGNMENTS CREATED BY TRAINERS */}
          {reportsSubView === 'activities' && (
            <div className="skeuo-card overflow-hidden">
              <div className="px-5 py-4 border-b border-white/70 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  All Assessments &amp; Assignments Monitor ({allExamsList.length + allAssignmentsList.length})
                </h3>
                <span className="text-xs font-medium text-slate-500">Created by Trainers/Evaluators • Real-Time Synced</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-white/30">
                      <th className="py-3.5 px-5">Type</th>
                      <th className="py-3.5 px-4">Title &amp; Instructions</th>
                      <th className="py-3.5 px-4">Trainer / Author</th>
                      <th className="py-3.5 px-4">Course</th>
                      <th className="py-3.5 px-4">Deadline / Window</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-5 text-right">Submissions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/60 text-xs sm:text-sm">
                    {allExamsList.map(ex => {
                      const cnt = allExamSubmissions.filter(s => s.examinationId === ex.id).length;
                      return (
                        <tr key={ex.id} className="hover:bg-white/40 transition-colors">
                          <td className="py-3.5 px-5">
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-indigo-100 text-indigo-700">Assessment</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-800">{ex.title}</div>
                            <div className="text-[11px] text-slate-500 line-clamp-1">{ex.instructions}</div>
                            <div className="flex flex-wrap gap-1.5 mt-1">
                              <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold">{ex.durationMinutes} mins</span>
                              <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold">
                                {(ex.proctoringConfig?.cameraMonitoringEnabled ?? true) ? 'Camera Monitor ON' : 'Camera OFF'}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Max {ex.proctoringConfig?.maxWarnings ?? 3} Warnings ({ex.proctoringConfig?.headMovementSensitivity || 'medium'})
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-semibold text-slate-700">{ex.trainerName}</td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">{ex.courseName}</td>
                          <td className="py-3.5 px-4 text-xs font-medium text-slate-600">{ex.scheduledDate} • {ex.startTime}</td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${ex.status === 'draft' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>
                              {ex.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right space-y-1">
                            <div className="font-bold text-slate-700">{cnt} turned in</div>
                            <button
                              onClick={() => {
                                const pc = ex.proctoringConfig || DEFAULT_PROCTORING_CONFIG;
                                setEditingAssessmentSettings({
                                  exam: ex,
                                  durationMinutes: ex.durationMinutes,
                                  cameraMonitoringEnabled: pc.cameraMonitoringEnabled,
                                  deviceDetectionEnabled: pc.deviceDetectionEnabled ?? true,
                                  fullscreenMonitoringEnabled: pc.fullscreenMonitoringEnabled,
                                  maxWarnings: pc.maxWarnings,
                                  headMovementSensitivity: pc.headMovementSensitivity,
                                  autoSubmitOnWarningLimit: pc.autoSubmitOnWarningLimit,
                                });
                              }}
                              className="skeuo-btn px-2.5 py-1 text-[10px] text-rose-600"
                            >
                              Edit Duration &amp; Proctoring
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {allAssignmentsList.map(asg => {
                      const cnt = allAssignSubmissions.filter(s => s.assignmentId === asg.id).length;
                      return (
                        <tr key={asg.id} className="hover:bg-white/40 transition-colors">
                          <td className="py-3.5 px-5">
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800">Assignment</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-800">{asg.title}</div>
                            <div className="text-[11px] text-slate-500 line-clamp-1">{asg.instructions}</div>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-semibold text-slate-700">{asg.trainerName}</td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">{asg.courseName}</td>
                          <td className="py-3.5 px-4 text-xs font-medium text-slate-600">Due: {asg.dueDate}</td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${asg.status === 'draft' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>
                              {asg.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right font-bold text-slate-700">{cnt} uploaded</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUB-VIEW 4: STUDENT TELEMETRY & PROGRESS */}
          {reportsSubView === 'progress' && (
            <div className="space-y-4">
              <div className="skeuo-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="text"
                    value={reportSearchQuery}
                    onChange={(e) => setReportSearchQuery(e.target.value)}
                    placeholder="Filter student telemetry..."
                    className="skeuo-inset px-3.5 py-2 text-xs text-slate-800 focus:outline-none"
                  />
                  <select
                    value={reportCourseFilter}
                    onChange={(e) => setReportCourseFilter(e.target.value)}
                    className="skeuo-inset px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
                  >
                    <option value="all">All Courses</option>
                    {coursesList.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                  <select
                    value={reportStatusFilter}
                    onChange={(e) => setReportStatusFilter(e.target.value)}
                    className="skeuo-inset px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
                  >
                    <option value="all">Completion Status: All</option>
                    <option value="Completed">Completed</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Not Started">Not Started</option>
                  </select>
                </div>
                {reportMetrics && (
                  <div className="text-xs font-bold text-slate-600">
                    Avg Progress: <span className="text-emerald-700">{reportMetrics.averageProgress}%</span> • Active Today: {reportMetrics.totalActiveToday}
                  </div>
                )}
              </div>

              <div className="skeuo-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-white/30">
                        <th className="py-3.5 px-5 cursor-pointer" onClick={() => { setReportSortBy('name'); setReportSortOrder(o => o === 'asc' ? 'desc' : 'asc'); }}>Student Name</th>
                        <th className="py-3.5 px-4">Enrolled Course</th>
                        <th className="py-3.5 px-4">Completion Status</th>
                        <th className="py-3.5 px-4">Sections</th>
                        <th className="py-3.5 px-4 cursor-pointer" onClick={() => { setReportSortBy('progress'); setReportSortOrder(o => o === 'asc' ? 'desc' : 'asc'); }}>Overall Progress</th>
                        <th className="py-3.5 px-5 text-right">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/60 text-xs sm:text-sm">
                      {studentReports.map(sr => (
                        <tr key={sr.id} className="hover:bg-white/40 transition-colors">
                          <td className="py-3.5 px-5 font-bold text-slate-800">{sr.name}</td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">{sr.enrolledCourse}</td>
                          <td className="py-3.5 px-4">
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700">{sr.completionStatus}</span>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-bold text-slate-700">{sr.sectionsCompleted} / {sr.totalSections}</td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <div className="skeuo-progress-track w-28 !h-2.5">
                                <div className="skeuo-progress-fill" style={{ width: `${sr.progressPercent}%`, background: 'linear-gradient(90deg, #34D399 0%, #059669 100%)' }} />
                              </div>
                              <span className="text-xs font-extrabold text-slate-800">{sr.progressPercent}%</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <button onClick={() => setSelectedStudentDetail(sr)} className="skeuo-btn px-3 py-1.5 text-xs text-rose-600">
                              Inspect Transcript
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* MODALS & DRAWERS                                                      */}
      {/* ===================================================================== */}

      {/* Edit Course & Availability Modal */}
      {courseToEdit && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="skeuo-card w-full max-w-lg p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-800">Edit Course &amp; Availability</h3>
              <button onClick={() => setCourseToEdit(null)} className="skeuo-btn w-8 h-8 flex items-center justify-center !rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditCourseSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Course Title</label>
                <input
                  type="text"
                  required
                  value={editCourseName}
                  onChange={(e) => setEditCourseName(e.target.value)}
                  className="w-full skeuo-inset px-4 py-2.5 text-sm text-slate-800 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Category</label>
                  <select
                    value={editCourseCategory}
                    onChange={(e) => setEditCourseCategory(e.target.value)}
                    className="w-full skeuo-inset px-3 py-2.5 text-sm text-slate-800 focus:outline-none"
                  >
                    <option value="Data & Analytics">Data &amp; Analytics</option>
                    <option value="Databases">Databases</option>
                    <option value="Programming">Programming</option>
                    <option value="Cyber Security">Cyber Security</option>
                    <option value="Machine Learning">Machine Learning</option>
                    <option value="Cloud & DevOps">Cloud &amp; DevOps</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Availability</label>
                  <select
                    value={editCourseStatus}
                    onChange={(e) => setEditCourseStatus(e.target.value as 'active' | 'draft' | 'archived')}
                    className="w-full skeuo-inset px-3 py-2.5 text-sm text-slate-800 focus:outline-none"
                  >
                    <option value="active">Active (Published)</option>
                    <option value="draft">Draft (Hidden)</option>
                    <option value="archived">Archived (Deactivated)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Cohort Name :</label>
                  <input
                    type="text"
                    value={editCourseCohortName}
                    onChange={(e) => setEditCourseCohortName(e.target.value)}
                    placeholder="e.g. Cohort 2026-Alpha"
                    className="w-full skeuo-inset px-3 py-2 text-sm text-slate-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Trainer's Name :</label>
                  {availableTrainers.length > 0 ? (
                    <select
                      value={editCourseTrainerId}
                      onChange={(e) => {
                        setEditCourseTrainerId(e.target.value);
                        const tr = availableTrainers.find(t => t.id === e.target.value);
                        setEditCourseTrainerName(tr?.displayName || '');
                      }}
                      className="w-full skeuo-inset px-3 py-2 text-sm text-slate-800 focus:outline-none"
                    >
                      <option value="">-- Select Trainer --</option>
                      {availableTrainers.map(t => (
                        <option key={t.id} value={t.id}>{t.displayName}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={editCourseTrainerName}
                      onChange={(e) => setEditCourseTrainerName(e.target.value)}
                      placeholder="Enter trainer name"
                      className="w-full skeuo-inset px-3 py-2 text-sm text-slate-800 focus:outline-none"
                    />
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editCourseDescription}
                  onChange={(e) => setEditCourseDescription(e.target.value)}
                  className="w-full skeuo-inset px-4 py-2.5 text-sm text-slate-800 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setCourseToEdit(null)} className="skeuo-btn px-4 py-2 text-sm">Cancel</button>
                <button type="submit" className="skeuo-btn-primary px-5 py-2 text-sm">Save &amp; Sync Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Course Confirmation Modal */}
      {showCourseDeleteModal && courseToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="skeuo-card w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-extrabold text-slate-800">Delete Course Confirmation</h3>
            <p className="text-sm text-slate-600">
              Permanently delete <strong>{courseToDelete.name}</strong>? Course sections will be removed while existing historical reports remain archived.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setShowCourseDeleteModal(false)} className="skeuo-btn px-4 py-2 text-sm">Cancel</button>
              <button onClick={handleConfirmDeleteCourse} className="skeuo-btn-primary px-5 py-2 text-sm">Delete Course</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Section Confirmation Modal */}
      {showSectionDeleteModal && sectionToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="skeuo-card w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-extrabold text-slate-800">Delete Section Confirmation</h3>
            <p className="text-sm text-slate-600">Are you sure you want to delete section <strong>{sectionToDelete.name}</strong>?</p>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setShowSectionDeleteModal(false)} className="skeuo-btn px-4 py-2 text-sm">Cancel</button>
              <button onClick={handleConfirmDeleteSection} className="skeuo-btn-primary px-5 py-2 text-sm">Delete Section</button>
            </div>
          </div>
        </div>
      )}

      {accountToRemove && (
        <div className="fixed inset-0 z-[60] bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="skeuo-card w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-extrabold text-red-800">Permanently Remove Account?</h3>
            <p className="text-sm text-slate-700">
              Remove {accountToRemove.role === 'trainer' ? 'Trainer' : 'Student'}{' '}
              <strong>{accountToRemove.displayName}</strong> ({accountToRemove.email})?
            </p>
            <p className="text-xs text-red-700 font-semibold">
              This permanently deletes their sign-in and profile. Their student attempts, appeals, reviews, and related personal records will also be deleted. This cannot be undone.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setAccountToRemove(null)}
                disabled={accountRemovalBusy}
                className="skeuo-btn px-4 py-2 text-sm disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleConfirmRemoveAccount()}
                disabled={accountRemovalBusy}
                className="skeuo-btn-primary px-5 py-2 text-sm !bg-red-700 disabled:opacity-50"
              >
                {accountRemovalBusy ? 'Removing…' : 'Permanently Remove'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* User Inspection, Trainer Assignment & Lock/Unlock Drawer */}
      {selectedInspectUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex justify-end">
          <div className="skeuo-shell !rounded-r-none w-full max-w-lg h-full overflow-y-auto p-6 space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-white/70">
              <h3 className="text-base font-extrabold text-slate-800">Account Superuser Management</h3>
              <button onClick={() => setSelectedInspectUser(null)} className="skeuo-btn w-8 h-8 flex items-center justify-center !rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="skeuo-card p-4 flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-extrabold text-lg shrink-0" style={{ background: 'linear-gradient(135deg, #FF9E44 0%, #FF5E62 52%, #D946EF 100%)' }}>
                {selectedInspectUser.displayName.split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-base font-extrabold text-slate-800 truncate">{selectedInspectUser.displayName}</div>
                <div className="text-xs text-slate-500 truncate">{selectedInspectUser.email}</div>
                <div className="text-[11px] font-bold text-slate-400 mt-0.5">
                  {selectedInspectUser.roleLabel} • Registered {selectedInspectUser.registrationDate}
                </div>
              </div>
            </div>

            {/* Multi-Course Assignment Control (Students) */}
            {selectedInspectUser.role === 'student' && (
              <div className="skeuo-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Assign Courses (Multiple Allowed)</span>
                  </h4>
                  <span className="text-[11px] font-semibold text-slate-400">Admin Exclusive</span>
                </div>
                <p className="text-xs text-slate-500">
                  Select one or more courses to enroll this student directly.
                </p>
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {coursesList.filter(c => c.status === 'active').map(c => {
                    const checked = assignCourseIdsDraft.includes(c.id);
                    return (
                      <label key={c.id} className="skeuo-inset px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setAssignCourseIdsDraft(prev => Array.from(new Set([...prev, c.id])));
                            } else {
                              setAssignCourseIdsDraft(prev => prev.filter(id => id !== c.id));
                            }
                          }}
                        />
                        <span className="flex-1 truncate">{c.name}</span>
                        {c.cohortName && <span className="text-[10px] text-slate-400">{c.cohortName}</span>}
                      </label>
                    );
                  })}
                </div>
                <button
                  disabled={assigningCoursesBusy}
                  onClick={() => void handleSaveStudentCourses()}
                  className="w-full skeuo-btn-primary py-2 text-xs disabled:opacity-60"
                >
                  {assigningCoursesBusy ? 'Saving Courses...' : `Save Assigned Courses (${assignCourseIdsDraft.length})`}
                </button>
              </div>
            )}

            {/* Trainer Assignment Control (Students) */}
            {selectedInspectUser.role === 'student' && (
              <div className="skeuo-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-rose-500" />
                    <span>Admin Trainer Assignment</span>
                  </h4>
                  <span className="text-[11px] font-semibold text-slate-400">Admin Exclusive</span>
                </div>
                <p className="text-xs text-slate-500">
                  Assign an available Trainer/Evaluator to guide this student and receive their academic submissions.
                </p>
                <div className="flex items-center gap-2">
                  <select
                    value={assignTrainerDraft}
                    onChange={(e) => setAssignTrainerDraft(e.target.value)}
                    className="flex-1 skeuo-inset px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none"
                  >
                    <option value="">-- Unassigned --</option>
                    {availableTrainers.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.displayName} ({t.role})
                      </option>
                    ))}
                  </select>
                  <button onClick={handleSaveTrainerAssignment} className="skeuo-btn-primary px-4 py-2 text-xs">
                    Assign Trainer
                  </button>
                </div>
              </div>
            )}

            {/* Trainer Cohort & Activity Summary (Trainers/Reviewers) */}
            {(selectedInspectUser.role === 'trainer' || selectedInspectUser.role === 'reviewer') && (
              <div className="skeuo-card p-4 space-y-2.5 text-xs">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Trainer Activity Summary</h4>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="skeuo-inset p-2.5">
                    <div className="font-extrabold text-slate-800">
                      {allRegisteredAccounts.filter(a => a.assignedTrainerId === selectedInspectUser.id).length}
                    </div>
                    <div className="text-[10px] text-slate-500">Assigned Students</div>
                  </div>
                  <div className="skeuo-inset p-2.5">
                    <div className="font-extrabold text-slate-800">
                      {allExamsList.filter(e => e.trainerId === selectedInspectUser.id).length}
                    </div>
                    <div className="text-[10px] text-slate-500">Question Sets</div>
                  </div>
                  <div className="skeuo-inset p-2.5">
                    <div className="font-extrabold text-slate-800">
                      {allAssignmentsList.filter(a => a.trainerId === selectedInspectUser.id).length}
                    </div>
                    <div className="text-[10px] text-slate-500">Assignments</div>
                  </div>
                </div>
              </div>
            )}

            {/* Recent Submissions & Results for Inspected User */}
            {selectedInspectUser.role === 'student' && (
              <div className="skeuo-card p-4 space-y-2.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Student Submissions &amp; Results History
                </h4>
                {(() => {
                  const stuExamSubs = allExamSubmissions.filter(
                    s => s.studentId === selectedInspectUser.id || s.studentEmail.toLowerCase() === selectedInspectUser.email.toLowerCase()
                  );
                  const stuAssignSubs = allAssignSubmissions.filter(
                    s => s.studentId === selectedInspectUser.id || s.studentEmail.toLowerCase() === selectedInspectUser.email.toLowerCase()
                  );
                  if (stuExamSubs.length === 0 && stuAssignSubs.length === 0) {
                    return <p className="text-xs text-slate-500">No submissions or exam attempts recorded yet.</p>;
                  }
                  return (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {stuExamSubs.map(s => (
                        <div key={s.id} className="skeuo-inset p-3 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold text-slate-800">{s.examinationTitle}</div>
                            <div className="text-[11px] text-slate-500">{s.courseName}</div>
                          </div>
                          <span className="font-extrabold text-emerald-700">{s.obtainedMarks}/{s.totalMarks} ({s.percentage}%)</span>
                        </div>
                      ))}
                      {stuAssignSubs.map(s => (
                        <div key={s.id} className="skeuo-inset p-3 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold text-slate-800">{s.assignmentTitle}</div>
                            <div className="text-[11px] text-slate-500">{s.fileName}</div>
                          </div>
                          <span className="font-bold text-indigo-700">
                            {s.evaluationStatus === 'evaluated' ? `${s.obtainedMarks}/${s.maxMarks}` : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Account Lock / Unlock Enforcement */}
            <div className="skeuo-card p-4 space-y-3 border border-rose-200/60">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-500" />
                  <span>Account Access Lock Control</span>
                </h4>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${selectedInspectUser.isLocked ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                  {selectedInspectUser.isLocked ? 'LOCKED' : 'ACTIVE'}
                </span>
              </div>
              {!selectedInspectUser.isLocked && selectedInspectUser.role !== 'admin' && (
                <input
                  type="text"
                  value={lockReasonDraft}
                  onChange={(e) => setLockReasonDraft(e.target.value)}
                  placeholder="Optional lock reason (e.g., pending fee verification)..."
                  className="w-full skeuo-inset px-3 py-2 text-xs text-slate-800 focus:outline-none"
                />
              )}
              <button
                disabled={selectedInspectUser.role === 'admin'}
                onClick={() => handleToggleAccountLock(selectedInspectUser)}
                className={`w-full py-2.5 text-xs font-bold flex items-center justify-center gap-2 rounded-xl cursor-pointer disabled:opacity-40 ${
                  selectedInspectUser.isLocked ? 'skeuo-btn text-emerald-700' : 'skeuo-btn text-red-600'
                }`}
              >
                {selectedInspectUser.isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{selectedInspectUser.isLocked ? 'Unlock Account & Restore Access' : 'Lock Account & Restrict Access'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cohort Breakdown & Student Transcript Drawer */}
      {selectedExamReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex justify-end">
          <div className="skeuo-shell !rounded-r-none w-full max-w-3xl h-full overflow-y-auto p-6 space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-white/70">
              <div>
                <h3 className="text-lg font-extrabold text-slate-800">{selectedExamReport.reportTitle}</h3>
                <p className="text-xs text-slate-500">{selectedExamReport.courseName} • {selectedExamReport.examinationDate}</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => exportReportToCsv(selectedExamReport)} className="skeuo-btn px-3 py-1.5 text-xs">CSV</button>
                <button onClick={() => setSelectedExamReport(null)} className="skeuo-btn w-8 h-8 flex items-center justify-center !rounded-full">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="skeuo-card p-4 text-center">
                <div className="text-xs text-slate-500">Turnout</div>
                <div className="text-lg font-extrabold text-indigo-700">{selectedExamReport.submittedCount} / {selectedExamReport.totalStudents}</div>
              </div>
              <div className="skeuo-card p-4 text-center">
                <div className="text-xs text-slate-500">Pass Rate</div>
                <div className="text-lg font-extrabold text-emerald-700">{selectedExamReport.passPercentage}%</div>
              </div>
              <div className="skeuo-card p-4 text-center">
                <div className="text-xs text-slate-500">Avg Marks</div>
                <div className="text-lg font-extrabold text-slate-800">{selectedExamReport.averageMarks}</div>
              </div>
            </div>

            <div className="skeuo-card overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/80 text-[10px] font-bold uppercase tracking-wider text-slate-500 bg-white/30">
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-3">Marks</th>
                    <th className="py-3 px-3">Percentage</th>
                    <th className="py-3 px-3">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/60">
                  {selectedExamReport.studentRows.map(st => (
                    <tr key={st.studentId}>
                      <td className="py-3 px-4 font-bold text-slate-800">{st.studentName}</td>
                      <td className="py-3 px-3 font-extrabold text-slate-800">{st.marksObtained} / {st.totalMarks}</td>
                      <td className="py-3 px-3">{st.percentage}%</td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-full font-bold ${st.result === 'Pass' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                          {st.result}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Admin Create Report Modal */}
      {showCreateExamReportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="skeuo-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-800">Generate Official Archive Report</h3>
              <button onClick={() => setShowCreateExamReportModal(false)} className="skeuo-btn w-8 h-8 flex items-center justify-center !rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleGenerateExamReport} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Course *</label>
                <select value={reportFormCourseId} onChange={(e) => setReportFormCourseId(e.target.value)} className="w-full skeuo-inset px-3 py-2 text-xs text-slate-800" required>
                  <option value="">-- Select Course --</option>
                  {coursesList.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Examination *</label>
                <select value={reportFormExamId} onChange={(e) => setReportFormExamId(e.target.value)} className="w-full skeuo-inset px-3 py-2 text-xs text-slate-800" required>
                  <option value="">-- Select Examination --</option>
                  {allExamsList.map(ex => <option key={ex.id} value={ex.id}>{ex.title}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Date</label>
                <input type="date" value={reportFormDate} onChange={(e) => setReportFormDate(e.target.value)} className="w-full skeuo-inset px-3 py-2 text-xs text-slate-800" required />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreateExamReportModal(false)} className="skeuo-btn px-4 py-2 text-xs">Cancel</button>
                <button type="submit" className="skeuo-btn-primary px-5 py-2 text-xs">Generate &amp; Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Submission File & Script Inspector Modal */}
      {inspectSubmissionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="skeuo-card w-full max-w-2xl p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-800">
                {inspectSubmissionModal.kind === 'assignment'
                  ? `Submitted Assignment File — ${inspectSubmissionModal.assignSub.assignmentTitle}`
                  : `Examination Script — ${inspectSubmissionModal.examSub.examinationTitle}`}
              </h3>
              <button onClick={() => setInspectSubmissionModal(null)} className="skeuo-btn w-8 h-8 flex items-center justify-center !rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>
            {inspectSubmissionModal.kind === 'assignment' ? (
              <div className="space-y-3 text-xs">
                <div className="skeuo-inset p-4 space-y-1">
                  <div><strong>Student:</strong> {inspectSubmissionModal.assignSub.studentName} ({inspectSubmissionModal.assignSub.studentEmail})</div>
                  <div><strong>Submitted File:</strong> <span className="font-mono text-indigo-700">{inspectSubmissionModal.assignSub.fileName}</span></div>
                  <div><strong>Submitted At:</strong> {new Date(inspectSubmissionModal.assignSub.submittedAt).toLocaleString()}</div>
                  <div><strong>Notes:</strong> {inspectSubmissionModal.assignSub.notes || 'None'}</div>
                </div>
                <div className="skeuo-inset p-4">
                  <div className="font-bold text-slate-700 mb-1">Trainer Evaluation &amp; Feedback</div>
                  <div>Status: <strong>{inspectSubmissionModal.assignSub.evaluationStatus}</strong></div>
                  {inspectSubmissionModal.assignSub.obtainedMarks !== undefined && (
                    <div>Marks: <strong>{inspectSubmissionModal.assignSub.obtainedMarks} / {inspectSubmissionModal.assignSub.maxMarks}</strong></div>
                  )}
                  <p className="mt-1 text-slate-600">{inspectSubmissionModal.assignSub.feedback}</p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="skeuo-inset p-4 flex flex-wrap justify-between gap-2">
                  <div>
                    <div><strong>Candidate:</strong> {inspectSubmissionModal.examSub.studentName}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Start: {new Date(inspectSubmissionModal.examSub.startedAt).toLocaleString()} • End: {new Date(inspectSubmissionModal.examSub.submittedAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div><strong>Score:</strong> {inspectSubmissionModal.examSub.obtainedMarks} / {inspectSubmissionModal.examSub.totalMarks} ({inspectSubmissionModal.examSub.percentage}%)</div>
                    <div className="text-[11px] font-bold text-rose-700 mt-0.5">
                      Warnings: {inspectSubmissionModal.examSub.warningsCount ?? 0}/{inspectSubmissionModal.examSub.maxWarnings ?? 3} • Reason: {(inspectSubmissionModal.examSub.submissionReason || 'normal').replace('_', ' ')}
                    </div>
                  </div>
                </div>

                {/* Proctoring Violation Logs & Camera Snapshots */}
                {(() => {
                  const vioLogs = getViolationsByExamAndStudent(
                    inspectSubmissionModal.examSub.examinationId,
                    inspectSubmissionModal.examSub.studentId,
                    currentUser.role,
                    currentUser.id
                  );
                  return (
                    <div className="skeuo-card p-4 space-y-2.5 border border-rose-200/70">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold uppercase tracking-wider text-slate-700">
                          Proctoring Violation History &amp; Camera Snapshots ({vioLogs.length})
                        </span>
                      </div>
                      {vioLogs.length === 0 ? (
                        <p className="text-emerald-700 font-semibold">Clean examination attempt — 0 proctoring violations recorded.</p>
                      ) : (
                        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                          {vioLogs.map(v => (
                            <div key={v.id} className="skeuo-inset p-3 space-y-1.5">
                              <div className="flex justify-between font-bold">
                                <span className="text-red-700">Warning {v.warningNumber}/{v.maxWarnings} • {v.source.toUpperCase()} ({v.violationType === 'phone_detected' ? 'Phone Detected' : v.violationType === 'unauthorized_device' ? 'Unauthorized Device' : v.violationType})</span>
                                <span className="font-mono text-slate-500">{v.dateStr} {v.timeStr}</span>
                              </div>
                              <div className="text-slate-700">{v.description}</div>
                              {v.snapshotDataUrl && (
                                <img src={v.snapshotDataUrl} alt={`Violation ${v.warningNumber}`} className="w-40 rounded-lg border border-slate-300 mt-1" />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
                {inspectSubmissionModal.examSub.answers.map((ans, idx) => (
                  <div key={ans.questionId} className="skeuo-inset p-3 space-y-1">
                    <div className="font-bold text-slate-800">Q{idx + 1}. {ans.questionText}</div>
                    <div className="flex justify-between text-slate-600">
                      <span>Selected: <strong>{ans.selectedOptionLabel || 'Unanswered'}</strong> • Correct Key: <strong>{ans.correctOptionLabel}</strong></span>
                      <span className="font-bold text-emerald-700">{ans.marksObtained} / {ans.marksAssigned}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Student Progress Detail Modal */}
      {selectedStudentDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="skeuo-card w-full max-w-lg p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-800">{selectedStudentDetail.name}</h3>
                <p className="text-xs text-slate-500">{selectedStudentDetail.email} • {selectedStudentDetail.enrolledCourse}</p>
              </div>
              <button onClick={() => setSelectedStudentDetail(null)} className="skeuo-btn w-8 h-8 flex items-center justify-center !rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              {selectedStudentDetail.sectionsBreakdown.map(sb => (
                <div key={sb.sectionNumber} className="skeuo-inset p-3 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">{sb.sectionNumber}. {sb.title}</span>
                  <span className={`font-bold ${sb.isCompleted ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {sb.isCompleted ? 'Completed' : 'Pending'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Admin Edit Assessment Duration & Proctoring Configuration Modal */}
      {editingAssessmentSettings && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="skeuo-card w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-800">Configure Assessment Duration &amp; Proctoring</h3>
              <button onClick={() => setEditingAssessmentSettings(null)} className="skeuo-btn w-8 h-8 flex items-center justify-center !rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 font-semibold">{editingAssessmentSettings.exam.title}</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await updateAssessmentSettings(
                  editingAssessmentSettings.exam.id,
                  {
                    durationMinutes: editingAssessmentSettings.durationMinutes,
                    proctoringConfig: {
                      cameraMonitoringEnabled: editingAssessmentSettings.cameraMonitoringEnabled,
                      deviceDetectionEnabled: editingAssessmentSettings.deviceDetectionEnabled,
                      fullscreenMonitoringEnabled: editingAssessmentSettings.fullscreenMonitoringEnabled,
                      maxWarnings: editingAssessmentSettings.maxWarnings,
                      headMovementSensitivity: editingAssessmentSettings.headMovementSensitivity,
                      autoSubmitOnWarningLimit: editingAssessmentSettings.autoSubmitOnWarningLimit,
                    },
                  },
                  currentUser.role
                );
                if (res.error) {
                  showToast(res.error, 'error');
                  return;
                }
                showToast(`Updated proctoring & duration settings for "${editingAssessmentSettings.exam.title}"!`);
                setEditingAssessmentSettings(null);
                await loadCentralizedOperations();
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Duration (Minutes)</label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={editingAssessmentSettings.durationMinutes}
                    onChange={(e) => setEditingAssessmentSettings(prev => prev ? { ...prev, durationMinutes: Number(e.target.value) } : null)}
                    className="w-full skeuo-inset px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Max Warnings Allowed</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={editingAssessmentSettings.maxWarnings}
                    onChange={(e) => setEditingAssessmentSettings(prev => prev ? { ...prev, maxWarnings: Math.max(1, Number(e.target.value)) } : null)}
                    className="w-full skeuo-inset px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Head Movement Sensitivity</label>
                <select
                  value={editingAssessmentSettings.headMovementSensitivity}
                  onChange={(e) => setEditingAssessmentSettings(prev => prev ? { ...prev, headMovementSensitivity: e.target.value as ProctoringSensitivity } : null)}
                  className="w-full skeuo-inset px-3 py-2 text-xs font-bold"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingAssessmentSettings.cameraMonitoringEnabled}
                    onChange={(e) => setEditingAssessmentSettings(prev => prev ? { ...prev, cameraMonitoringEnabled: e.target.checked } : null)}
                  />
                  <span>Enable Camera-Based Face &amp; Head Monitoring</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingAssessmentSettings.deviceDetectionEnabled}
                    onChange={(e) => setEditingAssessmentSettings(prev => prev ? { ...prev, deviceDetectionEnabled: e.target.checked } : null)}
                  />
                  <span>Enable Phone &amp; Unauthorized Device Detection</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingAssessmentSettings.fullscreenMonitoringEnabled}
                    onChange={(e) => setEditingAssessmentSettings(prev => prev ? { ...prev, fullscreenMonitoringEnabled: e.target.checked } : null)}
                  />
                  <span>Enable Browser Fullscreen Monitoring</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingAssessmentSettings.autoSubmitOnWarningLimit}
                    onChange={(e) => setEditingAssessmentSettings(prev => prev ? { ...prev, autoSubmitOnWarningLimit: e.target.checked } : null)}
                  />
                  <span>Auto-submit when shared warning limit is reached</span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingAssessmentSettings(null)} className="skeuo-btn px-4 py-2 text-xs">Cancel</button>
                <button type="submit" className="skeuo-btn-primary px-5 py-2 text-xs">Save Settings</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Master Exam Schedule Editor Modal */}
      {showExamScheduleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="skeuo-card w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-800">Configure Official Examination Window</h3>
              <button onClick={() => setShowExamScheduleModal(false)} className="skeuo-btn w-8 h-8 flex items-center justify-center !rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveExamSchedule} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Exam Title</label>
                <input type="text" value={editExamTitle} onChange={(e) => setEditExamTitle(e.target.value)} className="w-full skeuo-inset px-3 py-2 text-xs" required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Date</label>
                  <input type="date" value={editExamDate} onChange={(e) => setEditExamDate(e.target.value)} className="w-full skeuo-inset px-3 py-2 text-xs" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Start Time</label>
                  <input type="time" value={editExamTime} onChange={(e) => setEditExamTime(e.target.value)} className="w-full skeuo-inset px-3 py-2 text-xs" required />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Course</label>
                  <input type="text" value={editExamCourse} onChange={(e) => setEditExamCourse(e.target.value)} className="w-full skeuo-inset px-3 py-2 text-xs" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Duration (Mins)</label>
                  <input type="number" min={10} max={240} value={editExamDuration} onChange={(e) => setEditExamDuration(Number(e.target.value))} className="w-full skeuo-inset px-3 py-2 text-xs" required />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Instructions</label>
                <textarea rows={2} value={editExamInstructions} onChange={(e) => setEditExamInstructions(e.target.value)} className="w-full skeuo-inset px-3 py-2 text-xs" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowExamScheduleModal(false)} className="skeuo-btn px-4 py-2 text-xs">Cancel</button>
                <button type="submit" className="skeuo-btn-primary px-5 py-2 text-xs">Save &amp; Broadcast Window</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
