// ==============================================================================
// Mock Data Store: Realistic Pilot Data for Verification & Development
// Project: Student Assessment Platform (DataSpace Academy)
// ==============================================================================

import { 
  UserProfile, Cohort, QuestionVersion, AssessmentVersion, 
  Assignment, StudentAttempt, QuestionResponse, MonitoringEventItem,
  AppealItem
} from '../types';

export const MOCK_USERS: Record<string, UserProfile> = {
  student: {
    id: '44444444-4444-4444-4444-444444444441',
    displayName: 'Arjun Sharma',
    email: 'arjun.sharma@student.dataspace.academy',
    role: 'student',
    isActive: true,
    createdAt: '2026-11-01T10:00:00Z',
  },
  trainer: {
    id: '22222222-2222-2222-2222-222222222222',
    displayName: 'Trainer Ananya Rao',
    email: 'trainer@dataspace.academy',
    role: 'trainer',
    isActive: true,
    createdAt: '2026-10-15T09:00:00Z',
  },
  reviewer: {
    id: '33333333-3333-3333-3333-333333333333',
    displayName: 'Reviewer Rajesh Kumar',
    email: 'reviewer@dataspace.academy',
    role: 'reviewer',
    isActive: true,
    createdAt: '2026-10-15T09:00:00Z',
  },
  admin: {
    id: '11111111-1111-1111-1111-111111111111',
    displayName: 'Admin Vikram Seth',
    email: 'admin@dataspace.academy',
    role: 'admin',
    isActive: true,
    createdAt: '2026-10-01T08:00:00Z',
  },
};

export const MOCK_COHORTS: Cohort[] = [
  {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    name: 'Cohort 2026-Alpha (Data Analytics)',
    description: 'Pilot adult learner cohort covering Excel, SQL, Power BI, and Python.',
    isActive: true,
    memberCount: 20,
  },
  {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-bbbbbbbbbbbb',
    name: 'Cohort 2026-Beta (Evening Batch)',
    description: 'Upcoming cohort starting December 2026.',
    isActive: true,
    memberCount: 15,
  },
];

export const MOCK_QUESTIONS: QuestionVersion[] = [
  {
    id: 'cccccccc-cccc-cccc-cccc-cccccccc0001',
    questionId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001',
    versionNumber: 1,
    subject: 'excel',
    topic: 'Lookup Functions',
    type: 'mcq_single',
    prompt: 'Which Excel formula allows searching to the left of the lookup column without requiring column reordering or helper columns?',
    options: [
      { id: 'opt_a', label: '=VLOOKUP(lookup_value, table_array, col_index, FALSE)' },
      { id: 'opt_b', label: '=XLOOKUP(lookup_value, lookup_array, return_array)' },
      { id: 'opt_c', label: '=HLOOKUP(lookup_value, table_array, row_index)' },
      { id: 'opt_d', label: '=CONCATENATE(lookup_value, return_array)' },
    ],
    marks: 5,
    difficulty: 'beginner',
    isPublished: true,
  },
  {
    id: 'cccccccc-cccc-cccc-cccc-cccccccc0002',
    questionId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0002',
    versionNumber: 1,
    subject: 'excel',
    topic: 'Financial Modeling',
    type: 'practical_upload',
    prompt: 'Download the quarterly financial model starter file. Build a 2-variable sensitivity summary matrix using INDEX/MATCH and calculate the projected 3-year IRR. Upload your completed .xlsx workbook.',
    datasetUrl: 'https://raw.githubusercontent.com/datasets/financial-starter.xlsx',
    marks: 25,
    difficulty: 'advanced',
    isPublished: true,
    rubric: [
      {
        criterion: 'Formula Architecture & Dynamic Lookups',
        maxMarks: 10,
        levels: [
          { level: 'Exemplary', marks: 10, descriptor: 'Flawless INDEX/MATCH or dynamic array formulas without static offsets.' },
          { level: 'Competent', marks: 6, descriptor: 'Working formulas but contains minor brittle range references.' },
          { level: 'Inadequate', marks: 0, descriptor: 'Produces #REF! or #N/A calculation errors.' },
        ],
      },
      {
        criterion: 'IRR & Sensitivity Matrix Execution',
        maxMarks: 10,
        levels: [
          { level: 'Accurate', marks: 10, descriptor: 'Both 3-year IRR and 2-way sensitivity table calculate dynamically.' },
          { level: 'Partial', marks: 5, descriptor: 'IRR accurate but sensitivity matrix is static.' },
          { level: 'Missing', marks: 0, descriptor: 'No sensitivity table constructed.' },
        ],
      },
      {
        criterion: 'Workbook Formatting & Professionalism',
        maxMarks: 5,
        levels: [
          { level: 'Polished', marks: 5, descriptor: 'Clean currency headers, proper number formatting, gridline controls.' },
          { level: 'Unformatted', marks: 2, descriptor: 'Raw unformatted decimals with overlapping column widths.' },
        ],
      },
    ],
  },
  {
    id: 'cccccccc-cccc-cccc-cccc-cccccccc0003',
    questionId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0003',
    versionNumber: 1,
    subject: 'sql',
    topic: 'Window Functions',
    type: 'mcq_single',
    prompt: 'Which SQL window function assigns consecutive ranks without skipping rank numbers when ties occur?',
    options: [
      { id: 'opt_a', label: 'RANK()' },
      { id: 'opt_b', label: 'DENSE_RANK()' },
      { id: 'opt_c', label: 'ROW_NUMBER()' },
      { id: 'opt_d', label: 'NTILE(4)' },
    ],
    marks: 5,
    difficulty: 'medium',
    isPublished: true,
  },
  {
    id: 'cccccccc-cccc-cccc-cccc-cccccccc0004',
    questionId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0004',
    versionNumber: 1,
    subject: 'sql',
    topic: 'Common Table Expressions & Ranking',
    type: 'short_answer',
    prompt: 'Write an ANSI SQL query using a CTE to find the top 2 customers with highest total order spending in each region from `customers (id, name, region_id)` and `orders (id, customer_id, order_total)`.',
    marks: 15,
    difficulty: 'advanced',
    isPublished: true,
    rubric: [
      {
        criterion: 'CTE & Join Syntax',
        maxMarks: 5,
        levels: [
          { level: 'Valid', marks: 5, descriptor: 'Correct WITH clause syntax and proper join between customers and orders.' },
          { level: 'Invalid', marks: 0, descriptor: 'Syntax error in CTE definition.' },
        ],
      },
      {
        criterion: 'Window Partition & Order',
        maxMarks: 5,
        levels: [
          { level: 'Correct', marks: 5, descriptor: 'DENSE_RANK() OVER (PARTITION BY region_id ORDER BY total DESC).' },
          { level: 'Partial', marks: 2, descriptor: 'Incorrect partition key.' },
        ],
      },
      {
        criterion: 'Outer Filter',
        maxMarks: 5,
        levels: [
          { level: 'Accurate', marks: 5, descriptor: 'WHERE rank <= 2 accurately filters top 2 per partition.' },
        ],
      },
    ],
  },
  {
    id: 'cccccccc-cccc-cccc-cccc-cccccccc0005',
    questionId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0005',
    versionNumber: 1,
    subject: 'power_bi',
    topic: 'DAX & Evaluation Context',
    type: 'mcq_single',
    prompt: 'In Power BI DAX, which function modifies or overrides existing filter context during measure calculation?',
    options: [
      { id: 'opt_a', label: 'SUMX()' },
      { id: 'opt_b', label: 'CALCULATE()' },
      { id: 'opt_c', label: 'RELATED()' },
      { id: 'opt_d', label: 'EARLIER()' },
    ],
    marks: 5,
    difficulty: 'beginner',
    isPublished: true,
  },
  {
    id: 'cccccccc-cccc-cccc-cccc-cccccccc0006',
    questionId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0006',
    versionNumber: 1,
    subject: 'power_bi',
    topic: 'Star Schema & Time Intelligence',
    type: 'practical_upload',
    prompt: 'Build an interactive customer retention dashboard (.pbix). Design a Star Schema with a Date dimension, formulate Month-over-Month Growth % using DAX, and configure cross-filtering. Upload your .pbix file.',
    marks: 25,
    difficulty: 'advanced',
    isPublished: true,
    rubric: [
      {
        criterion: 'Star Schema Data Modeling',
        maxMarks: 10,
        levels: [
          { level: 'Clean Model', marks: 10, descriptor: 'Single-direction 1:M relationships connected to dedicated Date dimension.' },
          { level: 'Bidirectional / Flawed', marks: 4, descriptor: 'Bi-directional relationships or unmodeled single table.' },
        ],
      },
      {
        criterion: 'DAX MoM Growth Formulation',
        maxMarks: 10,
        levels: [
          { level: 'Correct DAX', marks: 10, descriptor: 'Accurate CALCULATE, DATEADD, and DIVIDE with zero-division handling.' },
          { level: 'Partial', marks: 5, descriptor: 'Fails at boundary periods or returns blank.' },
        ],
      },
      {
        criterion: 'Report Interactivity',
        maxMarks: 5,
        levels: [
          { level: 'High Quality', marks: 5, descriptor: 'Cohesive theme, tooltips, slicers, and clear chart typography.' },
        ],
      },
    ],
  },
  {
    id: 'cccccccc-cccc-cccc-cccc-cccccccc0007',
    questionId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0007',
    versionNumber: 1,
    subject: 'python',
    topic: 'Pandas Missing Values',
    type: 'mcq_single',
    prompt: 'In Pandas, what is the most concise and vectorized syntax to impute missing values with the median of each column?',
    options: [
      { id: 'opt_a', label: 'df.fillna(df.median(numeric_only=True))' },
      { id: 'opt_b', label: 'for c in df: df[c].replace(np.nan, df[c].mean())' },
      { id: 'opt_c', label: 'df.dropna(how="any")' },
      { id: 'opt_d', label: 'df.interpolate(method="polynomial")' },
    ],
    marks: 5,
    difficulty: 'beginner',
    isPublished: true,
  },
  {
    id: 'cccccccc-cccc-cccc-cccc-cccccccc0008',
    questionId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0008',
    versionNumber: 1,
    subject: 'python',
    topic: 'Data Cleaning Functions',
    type: 'short_answer',
    prompt: 'Write a Python function `clean_transaction_data(df)` that strips column whitespace, parses `transaction_date` to datetime, filters out rows with `amount <= 0` or null, and returns the sorted dataframe.',
    marks: 15,
    difficulty: 'medium',
    isPublished: true,
    rubric: [
      {
        criterion: 'Column Strip & Date Parse',
        maxMarks: 5,
        levels: [{ level: 'Pass', marks: 5, descriptor: 'Correct str.strip() and pd.to_datetime()' }],
      },
      {
        criterion: 'Filter & Sort',
        maxMarks: 5,
        levels: [{ level: 'Pass', marks: 5, descriptor: 'Filters amount > 0 and sort_values(by="transaction_date")' }],
      },
      {
        criterion: 'Function Signature & Return',
        maxMarks: 5,
        levels: [{ level: 'Pass', marks: 5, descriptor: 'Returns clean DataFrame object' }],
      },
    ],
  },
];

export const MOCK_ASSESSMENT_VERSION: AssessmentVersion = {
  id: 'eeeeeeee-eeee-eeee-eeee-eeeeeeee0001',
  assessmentId: 'dddddddd-dddd-dddd-dddd-dddddddd0001',
  title: 'Data Analytics Comprehensive Assessment (Excel, SQL, Power BI, Python)',
  subject: 'excel',
  versionNumber: 1,
  durationMinutes: 120,
  totalMarks: 100,
  passPercentage: 60,
  practicalMinimumPercentage: 50,
  instructions: 'This formal assessment consists of 4 objective MCQs (20 marks), 2 short-answer problems (25 marks), and 2 practical upload tasks (50 marks). Camera monitoring will verify your active attendance. Answers autosave continuously with server acknowledgment.',
  requiresCamera: true,
  isPublished: true,
  questions: MOCK_QUESTIONS.map((q, idx) => ({
    questionVersionId: q.id,
    displayOrder: idx + 1,
    marksAllocated: q.marks,
    question: q,
  })),
};

export const MOCK_ASSIGNMENTS: Assignment[] = [
  {
    id: 'ffffffff-ffff-ffff-ffff-ffffffff0001',
    assessmentVersionId: 'eeeeeeee-eeee-eeee-eeee-eeeeeeee0001',
    assessmentTitle: 'Data Analytics Comprehensive Assessment (Excel, SQL, Power BI, Python)',
    subject: 'excel',
    cohortId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    cohortName: 'Cohort 2026-Alpha (Data Analytics)',
    windowStart: '2026-11-15T00:00:00Z',
    windowEnd: '2026-11-30T23:59:59Z',
    attemptLimit: 1,
    durationMinutes: 120,
    totalMarks: 100,
    requiresCamera: true,
  },
];

export const MOCK_STUDENT_ATTEMPTS: StudentAttempt[] = [
  {
    id: '99999999-9999-9999-9999-999999999991',
    assignmentId: 'ffffffff-ffff-ffff-ffff-ffffffff0001',
    studentId: '44444444-4444-4444-4444-444444444441',
    studentName: 'Arjun Sharma',
    assessmentVersionId: 'eeeeeeee-eeee-eeee-eeee-eeeeeeee0001',
    assessmentTitle: 'Data Analytics Comprehensive Assessment',
    startedAt: '2026-11-18T10:00:00Z',
    deadlineAt: '2026-11-18T12:00:00Z',
    submittedAt: '2026-11-18T11:45:00Z',
    status: 'submitted',
    gradingStatus: 'marked',
    reviewStatus: 'cleared',
    isReleased: true,
    releasedAt: '2026-11-18T16:00:00Z',
    totalEarnedMarks: 82.5,
    totalMaxMarks: 100,
    percentage: 82.5,
    isPassed: true,
  },
  {
    id: '99999999-9999-9999-9999-999999999992',
    assignmentId: 'ffffffff-ffff-ffff-ffff-ffffffff0001',
    studentId: '44444444-4444-4444-4444-444444444442',
    studentName: 'Priya Patel',
    assessmentVersionId: 'eeeeeeee-eeee-eeee-eeee-eeeeeeee0001',
    assessmentTitle: 'Data Analytics Comprehensive Assessment',
    startedAt: '2026-11-18T10:05:00Z',
    deadlineAt: '2026-11-18T12:05:00Z',
    submittedAt: '2026-11-18T11:58:00Z',
    status: 'submitted',
    gradingStatus: 'partially_marked',
    reviewStatus: 'flagged_pending_review',
    isReleased: false,
    totalEarnedMarks: 65.0,
    totalMaxMarks: 100,
    percentage: 65.0,
    isPassed: true,
  },
];

export const MOCK_RESPONSES: Record<string, QuestionResponse> = {
  'cccccccc-cccc-cccc-cccc-cccccccc0001': {
    attemptId: '99999999-9999-9999-9999-999999999991',
    questionVersionId: 'cccccccc-cccc-cccc-cccc-cccccccc0001',
    revisionId: 3,
    payload: { selectedOptions: ['opt_b'] },
    savedAt: '2026-11-18T10:12:00Z',
  },
  'cccccccc-cccc-cccc-cccc-cccccccc0002': {
    attemptId: '99999999-9999-9999-9999-999999999991',
    questionVersionId: 'cccccccc-cccc-cccc-cccc-cccccccc0002',
    revisionId: 1,
    payload: {
      filePath: 'practical-uploads/99999999-9999-9999-9999-999999999991/financial_model_arjun.xlsx',
      fileName: 'financial_model_arjun.xlsx',
    },
    savedAt: '2026-11-18T10:45:00Z',
  },
  'cccccccc-cccc-cccc-cccc-cccccccc0003': {
    attemptId: '99999999-9999-9999-9999-999999999991',
    questionVersionId: 'cccccccc-cccc-cccc-cccc-cccccccc0003',
    revisionId: 2,
    payload: { selectedOptions: ['opt_b'] },
    savedAt: '2026-11-18T10:50:00Z',
  },
  'cccccccc-cccc-cccc-cccc-cccccccc0004': {
    attemptId: '99999999-9999-9999-9999-999999999991',
    questionVersionId: 'cccccccc-cccc-cccc-cccc-cccccccc0004',
    revisionId: 4,
    payload: {
      textAnswer: `WITH RankedCustomers AS (
    SELECT 
        c.id, 
        c.name, 
        c.region_id, 
        SUM(o.order_total) AS total_spent,
        DENSE_RANK() OVER (PARTITION BY c.region_id ORDER BY SUM(o.order_total) DESC) as regional_rank
    FROM customers c
    JOIN orders o ON c.id = o.customer_id
    GROUP BY c.id, c.name, c.region_id
)
SELECT id, name, region_id, total_spent, regional_rank
FROM RankedCustomers
WHERE regional_rank <= 2;`,
    },
    savedAt: '2026-11-18T11:15:00Z',
  },
};

export const MOCK_MONITORING_EVENTS: MonitoringEventItem[] = [
  {
    id: 'me-1',
    attemptId: '99999999-9999-9999-9999-999999999992',
    sequenceNumber: 1,
    eventType: 'tab_hidden',
    clientTimestamp: '2026-11-18T10:24:12Z',
    durationSeconds: 4.2,
    confidence: 1.0,
    metadata: { reason: 'Student switched to Excel desktop window' },
  },
  {
    id: 'me-2',
    attemptId: '99999999-9999-9999-9999-999999999992',
    sequenceNumber: 2,
    eventType: 'face_absent',
    clientTimestamp: '2026-11-18T11:05:00Z',
    durationSeconds: 12.5,
    confidence: 0.95,
    metadata: { reason: 'Face absent > 10 seconds' },
  },
  {
    id: 'me-3',
    attemptId: '99999999-9999-9999-9999-999999999992',
    sequenceNumber: 3,
    eventType: 'significant_movement',
    clientTimestamp: '2026-11-18T11:32:15Z',
    durationSeconds: 6.8,
    confidence: 0.88,
    metadata: { pitch: -28, yaw: 12 },
  },
];

export const MOCK_APPEALS: AppealItem[] = [
  {
    id: 'app-1',
    attemptId: '99999999-9999-9999-9999-999999999991',
    studentId: '44444444-4444-4444-4444-444444444441',
    studentName: 'Arjun Sharma',
    assessmentTitle: 'Data Analytics Comprehensive Assessment',
    reason: 'In Question 4 (SQL CTE), my query utilizes a subquery approach with DENSE_RANK() that produces mathematically identical output to the reference CTE. Requesting re-evaluation of the 3 partial credit marks.',
    status: 'submitted',
    submittedAt: '2026-11-18T18:00:00Z',
    previousMarks: 82.5,
  },
];
