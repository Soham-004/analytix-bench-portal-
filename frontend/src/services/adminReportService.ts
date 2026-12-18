// ==============================================================================
// Admin Active Users & Reports Analytics Service (Fail-Closed & RLS-Enforced)
// Project: Analytix Bench Portal (EdTech Management Platform)
// ==============================================================================

import { UserRole } from '../types';
import { fetchAllAccountsFromSupabase } from './sessionService';
import { supabase, assertSupabaseConfigured } from './supabase';

export interface ActiveUserRecord {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  associatedCourse: string;
  associatedCourseId?: string;
  enrolledCourses: string[];
  enrolledCourseIds: string[];
  accountStatus: 'Active' | 'Idle' | 'Suspended';
  isLocked?: boolean;
  isCustomAccount?: boolean;
  assignedTrainerId?: string;
  assignedTrainerName?: string;
  isOnline: boolean;
  lastActive: string;
  lastActiveIso: string;
  registrationDate: string;
  registrationDateIso: string;
  avatarUrl?: string;
  sessionCount: number;
}

export interface StudentReportRecord {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  enrolledCourse: string;
  enrolledCourseId: string;
  registrationDate: string;
  registrationDateIso: string;
  completionStatus: 'Completed' | 'In Progress' | 'Not Started';
  sectionsCompleted: number;
  totalSections: number;
  progressPercent: number;
  lastActivity: string;
  lastActivityIso: string;
  cohort: string;
  practiceSolvedCount: number;
  assessmentsAttemptedCount: number;
  averageScore?: number;
  sectionsBreakdown: Array<{
    sectionNumber: number;
    title: string;
    isCompleted: boolean;
    completedAt?: string;
  }>;
}

export interface ReportMetrics {
  totalStudents: number;
  totalActiveToday: number;
  averageProgress: number;
  courseDistribution: Array<{
    courseName: string;
    studentCount: number;
    completionRate: number;
    color: string;
  }>;
}

export async function getActiveUsers(filters: {
  roleFilter?: 'all' | 'teachers' | 'students' | 'admin' | string;
  courseFilter?: string;
  searchQuery?: string;
  page?: number;
  pageSize?: number;
}): Promise<{
  users: ActiveUserRecord[];
  totalMatching: number;
  totalPages: number;
  currentPage: number;
}> {
  const [accounts, enrollmentsRes] = await Promise.all([
    fetchAllAccountsFromSupabase(),
    supabase
      .from('student_enrollments')
      .select('student_id, course_id, status, courses(name)')
      .eq('status', 'enrolled'),
  ]);

  const enrollmentsByStudent = new Map<string, Array<{ courseId: string; courseName: string }>>();
  (enrollmentsRes.data || []).forEach((row: any) => {
    const cName = row.courses?.name;
    if (!row.student_id || !row.course_id || !cName) return;
    const list = enrollmentsByStudent.get(row.student_id) || [];
    list.push({ courseId: row.course_id, courseName: cName });
    enrollmentsByStudent.set(row.student_id, list);
  });

  const allUserRecords: ActiveUserRecord[] = accounts.map((acc) => {
    const isLocked = !acc.isActive || acc.status === 'locked';
    const roleLabel =
      acc.role === 'admin' ? 'System Administrator' :
      acc.role === 'trainer' ? 'Lead Trainer & Evaluator' :
      acc.role === 'reviewer' ? 'Audit & Integrity Reviewer' : 'Student Learner';

    const studentEnrolls = enrollmentsByStudent.get(acc.id) || [];
    const enrolledCourses = studentEnrolls.map(e => e.courseName);
    const enrolledCourseIds = studentEnrolls.map(e => e.courseId);

    return {
      id: acc.id,
      displayName: acc.displayName,
      email: acc.email,
      role: acc.role,
      roleLabel,
      associatedCourse:
        acc.role === 'student'
          ? (enrolledCourses.length > 0 ? enrolledCourses.join(', ') : 'No Courses Assigned')
          : 'All Active Courses',
      enrolledCourses,
      enrolledCourseIds,
      accountStatus: isLocked ? 'Suspended' : 'Active',
      isLocked,
      isCustomAccount: false,
      assignedTrainerId: acc.assignedTrainerId,
      assignedTrainerName: acc.assignedTrainerName,
      isOnline: !isLocked,
      lastActive: isLocked ? 'Account Locked' : 'Active',
      lastActiveIso: acc.createdAt,
      registrationDate: new Date(acc.createdAt).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
      registrationDateIso: acc.createdAt,
      avatarUrl: acc.avatarUrl,
      sessionCount: 1,
    };
  });

  let filtered = allUserRecords;

  if (filters.roleFilter && filters.roleFilter !== 'all') {
    if (filters.roleFilter === 'teachers') {
      filtered = filtered.filter(u => u.role === 'trainer' || u.role === 'reviewer');
    } else if (filters.roleFilter === 'students') {
      filtered = filtered.filter(u => u.role === 'student');
    } else {
      filtered = filtered.filter(u => u.role === filters.roleFilter);
    }
  }

  if (filters.courseFilter && filters.courseFilter !== 'all') {
    filtered = filtered.filter(u =>
      u.role !== 'student' ||
      u.enrolledCourses.some(cn => cn.toLowerCase() === filters.courseFilter?.toLowerCase()) ||
      u.associatedCourse.toLowerCase().includes(filters.courseFilter?.toLowerCase() || '')
    );
  }

  if (filters.searchQuery && filters.searchQuery.trim()) {
    const q = filters.searchQuery.toLowerCase().trim();
    filtered = filtered.filter(u =>
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  }

  const page = filters.page || 1;
  const pageSize = filters.pageSize || 6;
  const totalMatching = filtered.length;
  const totalPages = Math.ceil(totalMatching / pageSize) || 1;
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  return {
    users: paginated,
    totalMatching,
    totalPages,
    currentPage: page,
  };
}

export async function getStudentReports(filters: {
  courseFilter?: string;
  statusFilter?: string;
  searchQuery?: string;
  sortBy?: 'name' | 'progress' | 'lastActivity' | 'registrationDate';
  sortOrder?: 'asc' | 'desc';
}): Promise<StudentReportRecord[]> {
  assertSupabaseConfigured('student reports query');

  const { data: profiles, error: pErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('role', 'student');

  if (pErr) throw new Error(pErr.message);

  const { data: enrollments } = await supabase
    .from('student_enrollments')
    .select('student_id, course_id, courses(name)');

  const { data: progressRows } = await supabase
    .from('student_section_progress')
    .select('student_id, section_id, is_completed, completed_at');

  const { data: attemptRows } = await supabase
    .from('examination_attempts')
    .select('student_id, percentage, status');

  let list: StudentReportRecord[] = (profiles || []).map((stu: any) => {
    const stuEnroll = (enrollments || []).find((e: any) => e.student_id === stu.id);
    const stuProg = (progressRows || []).filter((p: any) => p.student_id === stu.id);
    const completedCount = stuProg.filter((p: any) => p.is_completed).length;
    const totalSections = Math.max(stuProg.length, 1);
    const progressPercent = Math.round((completedCount / totalSections) * 100);
    const stuAttempts = (attemptRows || []).filter((a: any) => a.student_id === stu.id);
    const evaluated = stuAttempts.filter((a: any) => a.status === 'evaluated');
    const averageScore = evaluated.length > 0
      ? Math.round((evaluated.reduce((s: number, a: any) => s + Number(a.percentage || 0), 0) / evaluated.length) * 10) / 10
      : undefined;

    const completionStatus: 'Completed' | 'In Progress' | 'Not Started' =
      completedCount === 0 ? 'Not Started' : progressPercent >= 100 ? 'Completed' : 'In Progress';

    return {
      id: stu.id,
      name: stu.display_name,
      email: stu.email,
      avatarUrl: stu.avatar_url || undefined,
      enrolledCourse: stuEnroll?.courses?.[0]?.name || 'Unenrolled',
      enrolledCourseId: stuEnroll?.course_id || '',
      registrationDate: new Date(stu.created_at).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
      registrationDateIso: stu.created_at,
      completionStatus,
      sectionsCompleted: completedCount,
      totalSections: stuProg.length,
      progressPercent,
      lastActivity: new Date(stu.updated_at || stu.created_at).toLocaleDateString(),
      lastActivityIso: stu.updated_at || stu.created_at,
      cohort: 'Supabase Cohort',
      practiceSolvedCount: 0,
      assessmentsAttemptedCount: stuAttempts.length,
      averageScore,
      sectionsBreakdown: stuProg.map((p: any, idx: number) => ({
        sectionNumber: idx + 1,
        title: `Section ${idx + 1}`,
        isCompleted: p.is_completed,
        completedAt: p.completed_at || undefined,
      })),
    };
  });

  if (filters.courseFilter && filters.courseFilter !== 'all') {
    list = list.filter(s =>
      s.enrolledCourse.toLowerCase() === filters.courseFilter?.toLowerCase() ||
      s.enrolledCourseId === filters.courseFilter
    );
  }
  if (filters.statusFilter && filters.statusFilter !== 'all') {
    list = list.filter(s => s.completionStatus.toLowerCase() === filters.statusFilter?.toLowerCase());
  }
  if (filters.searchQuery && filters.searchQuery.trim()) {
    const q = filters.searchQuery.toLowerCase().trim();
    list = list.filter(s => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q));
  }

  const sortBy = filters.sortBy || 'progress';
  const sortOrder = filters.sortOrder || 'desc';
  list.sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
    else if (sortBy === 'progress') cmp = a.progressPercent - b.progressPercent;
    else if (sortBy === 'lastActivity') cmp = new Date(a.lastActivityIso).getTime() - new Date(b.lastActivityIso).getTime();
    else if (sortBy === 'registrationDate') cmp = new Date(a.registrationDateIso).getTime() - new Date(b.registrationDateIso).getTime();
    return sortOrder === 'desc' ? -cmp : cmp;
  });

  return list;
}

export function getReportMetrics(): ReportMetrics {
  return {
    totalStudents: 0,
    totalActiveToday: 0,
    averageProgress: 0,
    courseDistribution: [],
  };
}

export function exportStudentReportsCsv(students: StudentReportRecord[]): void {
  const headers = [
    'Student Name',
    'Email Address',
    'Enrolled Course',
    'Registration Date',
    'Completion Status',
    'Sections Completed',
    'Total Sections',
    'Overall Progress (%)',
    'Last Activity',
    'Cohort',
    'Practice Solved',
    'Assessments Attempted',
    'Average Score'
  ];

  const rows = students.map(s => [
    `"${s.name.replace(/"/g, '""')}"`,
    `"${s.email.replace(/"/g, '""')}"`,
    `"${s.enrolledCourse.replace(/"/g, '""')}"`,
    `"${s.registrationDate}"`,
    `"${s.completionStatus}"`,
    s.sectionsCompleted,
    s.totalSections,
    `${s.progressPercent}%`,
    `"${s.lastActivity}"`,
    `"${s.cohort}"`,
    s.practiceSolvedCount,
    s.assessmentsAttemptedCount,
    s.averageScore !== undefined ? `${s.averageScore}%` : 'N/A'
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `analytix_bench_student_reports_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
