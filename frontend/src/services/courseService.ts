// ==============================================================================
// Course & Section Management Service
// Project: Analytix Bench Portal (EdTech Management Platform)
// ==============================================================================

import { supabase, isConfigured, assertSupabaseConfigured } from './supabase';

export interface SectionLink {
  id: string;
  title: string;
  url: string;
}

export interface SectionAttachment {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  filePath: string;
  fileUrl?: string;
  uploadedAt: string;
}

export interface CourseSection {
  id: string;
  courseId: string;
  name: string;
  orderIndex: number;
  learningMaterial: string; // Rich-text formatted HTML / Markdown
  links: SectionLink[];
  attachments: SectionAttachment[];
  createdAt: string;
  updatedAt: string;
}

export interface Course {
  id: string;
  name: string;
  slug: string;
  category: string;
  description: string;
  status: 'active' | 'draft' | 'archived';
  cohortName?: string;
  trainerId?: string;
  trainerName?: string;
  sectionCount: number;
  createdAt: string;
  updatedAt: string;
}

export type EnrollmentStatus = 'enroll_requested' | 'enrolled' | 'drop_requested' | 'completed' | 'dropped';

export interface StudentEnrollmentRecord {
  id: string;
  studentId: string;
  studentName?: string;
  studentEmail?: string;
  courseId: string;
  courseName?: string;
  status: EnrollmentStatus;
  enrolledAt: string;
  updatedAt: string;
}

const COURSES_STORAGE_KEY = 'axiom_admin_courses_v2';
const SECTIONS_STORAGE_KEY = 'axiom_admin_sections_v2';

// ------------------------------------------------------------------------------
// Role-Based Access Control (RBAC) Guard for Course Mutations (Fail-Closed)
// ------------------------------------------------------------------------------
export function assertAdminCoursePermission(explicitRole?: string): string | null {
  if (!explicitRole || explicitRole !== 'admin') {
    return 'Forbidden: Course creation, editing, availability changes, and deletion are restricted exclusively to Administrators.';
  }
  return null;
}

async function verifyDatabaseAdminRole(): Promise<string | null> {
  if (!isConfigured) {
    return 'Service Unavailable: Supabase configuration is missing for course administration.';
  }
  const { data: userData, error: authErr } = await supabase.auth.getUser();
  if (authErr || !userData.user) {
    return 'Authentication required: Active session missing or expired.';
  }
  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', userData.user.id)
    .single();
  if (profErr || !profile || !profile.is_active || profile.role !== 'admin') {
    return 'Forbidden: Database verification confirmed Administrator privileges are required.';
  }
  return null;
}

// ------------------------------------------------------------------------------
// Seed Courses & Realistic Sections
// ------------------------------------------------------------------------------
const SEED_COURSES: Course[] = [
  {
    id: 'course-data-analytics',
    name: 'MS Data Analytics',
    slug: 'ms-data-analytics',
    category: 'Relational DB & BI',
    description: 'Industry-Ready MS Data Analytics training manual covering Excel, SQL, Power BI, Python, Statistics, and Business Strategy.',
    status: 'active',
    sectionCount: 8,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'course-cyber-security',
    name: 'Cyber Security',
    slug: 'cyber-security',
    category: 'Information Security & Defensive Ops',
    description: 'Network security, penetration testing fundamentals, SIEM event analysis, and proctored compliance standards.',
    status: 'active',
    sectionCount: 4,
    createdAt: '2026-10-05T09:30:00Z',
    updatedAt: '2026-11-20T14:15:00Z',
  },
  {
    id: 'course-data-science',
    name: 'Data Science',
    slug: 'data-science',
    category: 'Statistical Modeling & Data Mining',
    description: 'Applied statistical modeling, hypothesis testing, predictive analytics, and automated feature engineering pipelines.',
    status: 'active',
    sectionCount: 5,
    createdAt: '2026-10-10T11:00:00Z',
    updatedAt: '2026-11-22T10:45:00Z',
  },
  {
    id: 'course-machine-learning',
    name: 'Machine Learning',
    slug: 'machine-learning',
    category: 'Deep Learning & Predictive Systems',
    description: 'Supervised and unsupervised algorithms, hyperparameter tuning, neural networks, and model containerization.',
    status: 'active',
    sectionCount: 4,
    createdAt: '2026-10-12T13:20:00Z',
    updatedAt: '2026-11-24T16:00:00Z',
  },
  {
    id: 'course-cloud-devops',
    name: 'Cloud Computing & DevOps',
    slug: 'cloud-computing-devops',
    category: 'Cloud Infrastructure & SRE',
    description: 'Architecting resilient AWS cloud infrastructure, Docker microservices, Kubernetes orchestration, and automated Terraform CI/CD pipelines.',
    status: 'active',
    sectionCount: 4,
    createdAt: '2026-10-15T10:00:00Z',
    updatedAt: '2026-11-25T12:00:00Z',
  },
];

const SEED_SECTIONS: Record<string, CourseSection[]> = {
  'course-data-analytics': [
    {
      id: 'sec-da-01',
      courseId: 'course-data-analytics',
      name: 'Section 1: Microsoft Excel — Beginner to Advanced',
      orderIndex: 1,
      learningMaterial: `<h3>Microsoft Excel — Beginner to Advanced</h3><p>Master enterprise spreadsheets, clean 10,000+ rows, write dynamic formulas, build PivotTables, and automate workflows with Power Query.</p><ul><li><strong>Module 1.1:</strong> Excel Fundamentals, Navigation & Logical Functions</li><li><strong>Module 1.2:</strong> Modern Lookups (XLOOKUP, INDEX/MATCH, Dynamic Arrays)</li><li><strong>Module 1.3:</strong> Power Query Data Transformation & Automation</li></ul>`,
      links: [
        { id: 'lnk-01', title: 'Microsoft Excel Documentation & Formula Reference', url: 'https://learn.microsoft.com/en-us/office/excel/' },
        { id: 'lnk-02', title: 'Excel Dynamic Arrays Training Guide', url: 'https://support.microsoft.com/en-us/office/dynamic-array-formulas' }
      ],
      attachments: [
        { id: 'att-01', fileName: 'ExcelSampleQuestionPaper.pdf', fileSize: 524288, mimeType: 'application/pdf', filePath: 'courses/da/ExcelSampleQuestionPaper.pdf', uploadedAt: '2026-11-20T08:00:00Z' },
        { id: 'att-02', fileName: 'Sales_Performance_Starter.xlsx', fileSize: 1048576, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', filePath: 'courses/da/Sales_Performance_Starter.xlsx', uploadedAt: '2026-11-20T08:05:00Z' }
      ],
      createdAt: '2026-10-01T08:30:00Z',
      updatedAt: '2026-11-25T14:00:00Z',
    },
    {
      id: 'sec-da-02',
      courseId: 'course-data-analytics',
      name: 'Section 2: Relational Databases & SQL Mastery',
      orderIndex: 2,
      learningMaterial: `<h3>Relational Databases & SQL Mastery</h3><p>Design normalized relational databases, execute complex multi-table JOINs, subqueries, and advanced window analytical functions (ROW_NUMBER, RANK, DENSE_RANK, LAG/LEAD).</p>`,
      links: [
        { id: 'lnk-03', title: 'PostgreSQL Official Documentation', url: 'https://www.postgresql.org/docs/' }
      ],
      attachments: [
        { id: 'att-03', fileName: 'SQLSampleQuestionPaper.pdf', fileSize: 614400, mimeType: 'application/pdf', filePath: 'courses/da/SQLSampleQuestionPaper.pdf', uploadedAt: '2026-11-21T09:00:00Z' }
      ],
      createdAt: '2026-10-02T09:00:00Z',
      updatedAt: '2026-11-25T14:10:00Z',
    },
    {
      id: 'sec-da-03',
      courseId: 'course-data-analytics',
      name: 'Section 3: Microsoft Power BI & Business Intelligence',
      orderIndex: 3,
      learningMaterial: `<h3>Microsoft Power BI & Business Intelligence</h3><p>Build enterprise star schemas, design robust DAX calculated measures (CALCULATE, FILTER, ALL, Time Intelligence), and publish interactive executive dashboards.</p>`,
      links: [
        { id: 'lnk-04', title: 'Power BI DAX Guide', url: 'https://dax.guide/' }
      ],
      attachments: [
        { id: 'att-04', fileName: 'Retail_Operations_Dashboard.pbix', fileSize: 3145728, mimeType: 'application/octet-stream', filePath: 'courses/da/Retail_Operations_Dashboard.pbix', uploadedAt: '2026-11-21T09:15:00Z' }
      ],
      createdAt: '2026-10-03T10:00:00Z',
      updatedAt: '2026-11-25T14:20:00Z',
    },
    {
      id: 'sec-da-04',
      courseId: 'course-data-analytics',
      name: 'Section 4: Python for Data Analysis',
      orderIndex: 4,
      learningMaterial: `<h3>Python for Data Analysis</h3><p>Leverage Pandas, NumPy, Matplotlib, and Seaborn to load, clean, wrangle, and visualize exploratory datasets from structured databases and REST APIs.</p>`,
      links: [
        { id: 'lnk-05', title: 'Pandas User Guide & API', url: 'https://pandas.pydata.org/docs/' }
      ],
      attachments: [
        { id: 'att-05', fileName: 'PythonSampleQuestionPaper.pdf', fileSize: 450560, mimeType: 'application/pdf', filePath: 'courses/da/PythonSampleQuestionPaper.pdf', uploadedAt: '2026-11-22T11:00:00Z' }
      ],
      createdAt: '2026-10-04T11:00:00Z',
      updatedAt: '2026-11-25T14:30:00Z',
    },
    {
      id: 'sec-da-05',
      courseId: 'course-data-analytics',
      name: 'Section 5: Applied Statistics & Experimentation',
      orderIndex: 5,
      learningMaterial: `<h3>Applied Statistics & Experimentation</h3><p>Probability distributions, hypothesis testing (Z-test, t-test, ANOVA, Chi-Square), A/B testing methodology, and statistical significance calculations for business decisions.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-05T12:00:00Z',
      updatedAt: '2026-11-25T14:40:00Z',
    },
    {
      id: 'sec-da-06',
      courseId: 'course-data-analytics',
      name: 'Section 6: Business Strategy, AI Tools & Consulting Frameworks',
      orderIndex: 6,
      learningMaterial: `<h3>Business Strategy, AI Tools & Consulting Frameworks</h3><p>Translating executive questions into quantitative analytics metrics, MECE problem decomposition, stakeholder presentations, and generative AI prompt engineering.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-06T13:00:00Z',
      updatedAt: '2026-11-25T14:50:00Z',
    },
    {
      id: 'sec-da-07',
      courseId: 'course-data-analytics',
      name: 'Section 7: Capstone Projects & Real-World Case Studies',
      orderIndex: 7,
      learningMaterial: `<h3>Capstone Projects & Real-World Case Studies</h3><p>End-to-end industry portfolio projects: E-Commerce Customer Lifetime Value (CLV), Supply Chain Logistics Analytics, and Financial Fraud Detection.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-07T14:00:00Z',
      updatedAt: '2026-11-25T15:00:00Z',
    },
    {
      id: 'sec-da-08',
      courseId: 'course-data-analytics',
      name: 'Section 8: Microsoft PL-300 Certification Checklist & Readiness',
      orderIndex: 8,
      learningMaterial: `<h3>Microsoft PL-300 Certification Checklist & Readiness</h3><p>Official exam domain matrix, practice questions, proctored trial exams, and mock interview preparations for junior data analyst roles.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-08T15:00:00Z',
      updatedAt: '2026-11-25T15:10:00Z',
    },
  ],
  'course-cyber-security': [
    {
      id: 'sec-cs-01',
      courseId: 'course-cyber-security',
      name: 'Section 1: Enterprise Network Architecture & Protocols',
      orderIndex: 1,
      learningMaterial: `<h3>Network Architecture & Protocols</h3><p>Deep packet inspection, TCP/IP handshake, subnetting, firewall configurations, and perimeter defenses.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-05T09:30:00Z',
      updatedAt: '2026-10-05T09:30:00Z',
    },
    {
      id: 'sec-cs-02',
      courseId: 'course-cyber-security',
      name: 'Section 2: Threat Vectors, Vulnerability Scanning & MITRE ATT&CK',
      orderIndex: 2,
      learningMaterial: `<h3>Threat Vectors & MITRE ATT&CK</h3><p>Tactics, techniques, and procedures (TTPs), CVE indexing, and automated vulnerability scanning.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-06T10:00:00Z',
      updatedAt: '2026-10-06T10:00:00Z',
    },
    {
      id: 'sec-cs-03',
      courseId: 'course-cyber-security',
      name: 'Section 3: Security Operations & SIEM Incident Response',
      orderIndex: 3,
      learningMaterial: `<h3>SIEM Incident Response</h3><p>Log aggregation, correlation rules, incident triage, and containment protocols in high-stakes environments.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-07T11:00:00Z',
      updatedAt: '2026-10-07T11:00:00Z',
    },
    {
      id: 'sec-cs-04',
      courseId: 'course-cyber-security',
      name: 'Section 4: Cloud Security & Proctored Compliance Verification',
      orderIndex: 4,
      learningMaterial: `<h3>Cloud Security & Compliance</h3><p>AWS/Azure identity access management (IAM), zero-trust architecture, and ISO 27001 audit standards.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-08T12:00:00Z',
      updatedAt: '2026-10-08T12:00:00Z',
    },
  ],
  'course-data-science': [
    {
      id: 'sec-ds-01',
      courseId: 'course-data-science',
      name: 'Section 1: Advanced Exploratory Data Analysis & Feature Engineering',
      orderIndex: 1,
      learningMaterial: `<h3>EDA & Feature Engineering</h3><p>Missing value imputation, categorical encoding, power transformations, and feature interactions.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-10T11:00:00Z',
      updatedAt: '2026-10-10T11:00:00Z',
    },
    {
      id: 'sec-ds-02',
      courseId: 'course-data-science',
      name: 'Section 2: Probability Distributions & Bayesian Inference',
      orderIndex: 2,
      learningMaterial: `<h3>Bayesian Inference</h3><p>Prior probabilities, likelihood estimation, posterior updates, and Markov Chain Monte Carlo fundamentals.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-11T12:00:00Z',
      updatedAt: '2026-10-11T12:00:00Z',
    },
    {
      id: 'sec-ds-03',
      courseId: 'course-data-science',
      name: 'Section 3: Predictive Regression & Classification Modeling',
      orderIndex: 3,
      learningMaterial: `<h3>Regression & Classification</h3><p>Linear, Ridge/Lasso, Logistic regression, Decision Trees, and evaluation metrics (ROC-AUC, F1-Score).</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-12T13:00:00Z',
      updatedAt: '2026-10-12T13:00:00Z',
    },
    {
      id: 'sec-ds-04',
      courseId: 'course-data-science',
      name: 'Section 4: Time Series Forecasting (ARIMA, Prophet)',
      orderIndex: 4,
      learningMaterial: `<h3>Time Series Forecasting</h3><p>Stationarity, seasonality decomposition, autocorrelation, ARIMA, SARIMAX, and Meta Prophet pipelines.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-13T14:00:00Z',
      updatedAt: '2026-10-13T14:00:00Z',
    },
    {
      id: 'sec-ds-05',
      courseId: 'course-data-science',
      name: 'Section 5: Model Deployment & Production REST Endpoints',
      orderIndex: 5,
      learningMaterial: `<h3>Model Deployment</h3><p>FastAPI serving, Docker containerization, batch scoring, and continuous data drift monitoring.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-14T15:00:00Z',
      updatedAt: '2026-10-14T15:00:00Z',
    },
  ],
  'course-machine-learning': [
    {
      id: 'sec-ml-01',
      courseId: 'course-machine-learning',
      name: 'Section 1: Supervised Learning & Ensemble Algorithms',
      orderIndex: 1,
      learningMaterial: `<h3>Ensemble Algorithms</h3><p>Random Forests, Gradient Boosting (XGBoost, LightGBM, CatBoost), and stacking architectures.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-12T13:20:00Z',
      updatedAt: '2026-10-12T13:20:00Z',
    },
    {
      id: 'sec-ml-02',
      courseId: 'course-machine-learning',
      name: 'Section 2: Unsupervised Learning & Dimensionality Reduction',
      orderIndex: 2,
      learningMaterial: `<h3>Dimensionality Reduction</h3><p>K-Means++, DBSCAN, PCA, t-SNE, and UMAP for customer segmentation and latent space extraction.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-13T14:00:00Z',
      updatedAt: '2026-10-13T14:00:00Z',
    },
    {
      id: 'sec-ml-03',
      courseId: 'course-machine-learning',
      name: 'Section 3: Deep Neural Networks & PyTorch Fundamentals',
      orderIndex: 3,
      learningMaterial: `<h3>Neural Networks with PyTorch</h3><p>Tensors, autograd, backpropagation, MLP architectures, convolutional feature maps, and regularization.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-14T15:00:00Z',
      updatedAt: '2026-10-14T15:00:00Z',
    },
    {
      id: 'sec-ml-04',
      courseId: 'course-machine-learning',
      name: 'Section 4: MLOps, Experiment Tracking & Automated CI/CD',
      orderIndex: 4,
      learningMaterial: `<h3>MLOps & CI/CD</h3><p>MLflow experiment tracking, model registry, automated regression testing, and production deployment.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-15T16:00:00Z',
      updatedAt: '2026-10-15T16:00:00Z',
    },
  ],
  'course-cloud-devops': [
    {
      id: 'sec-cd-01',
      courseId: 'course-cloud-devops',
      name: 'Section 1: AWS Core Infrastructure, VPC & Identity (IAM)',
      orderIndex: 1,
      learningMaterial: `<h3>AWS Infrastructure & IAM</h3><p>Virtual Private Cloud (VPC), public/private subnets, Internet Gateways, NAT Gateways, EC2 compute scaling, and Zero-Trust IAM roles.</p>`,
      links: [
        { id: 'lnk-cd-1', title: 'AWS Well-Architected Framework', url: 'https://aws.amazon.com/architecture/well-architected/' }
      ],
      attachments: [],
      createdAt: '2026-10-15T10:00:00Z',
      updatedAt: '2026-11-25T12:00:00Z',
    },
    {
      id: 'sec-cd-02',
      courseId: 'course-cloud-devops',
      name: 'Section 2: Docker Containerization & Multi-Stage Builds',
      orderIndex: 2,
      learningMaterial: `<h3>Docker Containerization</h3><p>Optimizing image layers, multi-stage production Dockerfiles, non-root user security, and multi-service Docker Compose networks.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-16T11:00:00Z',
      updatedAt: '2026-11-25T12:10:00Z',
    },
    {
      id: 'sec-cd-03',
      courseId: 'course-cloud-devops',
      name: 'Section 3: Kubernetes Cluster Architecture & Pod Orchestration',
      orderIndex: 3,
      learningMaterial: `<h3>Kubernetes Orchestration</h3><p>Control plane components, Deployments, ReplicaSets, ClusterIP & NodePort Services, Ingress NGINX, and Helm chart package management.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-17T12:00:00Z',
      updatedAt: '2026-11-25T12:20:00Z',
    },
    {
      id: 'sec-cd-04',
      courseId: 'course-cloud-devops',
      name: 'Section 4: Automated CI/CD Pipelines & Terraform Infrastructure-as-Code',
      orderIndex: 4,
      learningMaterial: `<h3>CI/CD Pipelines & Terraform IaC</h3><p>GitHub Actions workflow runners, automated linting & testing gates, Terraform state management, HCL modules, and blue-green deployments.</p>`,
      links: [],
      attachments: [],
      createdAt: '2026-10-18T13:00:00Z',
      updatedAt: '2026-11-25T12:30:00Z',
    },
  ],
};

// ------------------------------------------------------------------------------
// Internal Persistence Helpers
// ------------------------------------------------------------------------------
function loadStoredCourses(): Course[] {
  try {
    const raw = localStorage.getItem(COURSES_STORAGE_KEY);
    if (raw) {
      const parsed: Course[] = JSON.parse(raw);
      // Ensure seed courses are merged in if absent
      const existingIds = new Set(parsed.map(c => c.id));
      let hasMissing = false;
      for (const sc of SEED_COURSES) {
        if (!existingIds.has(sc.id)) {
          parsed.push(sc);
          hasMissing = true;
        }
      }
      if (hasMissing) {
        saveStoredCourses(parsed);
      }
      return parsed;
    }
  } catch {}
  saveStoredCourses(SEED_COURSES);
  return SEED_COURSES;
}

function saveStoredCourses(courses: Course[]) {
  try {
    localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(courses));
    window.dispatchEvent(new CustomEvent('axiom_admin_courses_updated', { detail: courses }));
  } catch {}
}

function loadStoredSections(): Record<string, CourseSection[]> {
  try {
    const raw = localStorage.getItem(SECTIONS_STORAGE_KEY);
    if (raw) {
      const parsed: Record<string, CourseSection[]> = JSON.parse(raw);
      let hasMissing = false;
      for (const [courseId, secList] of Object.entries(SEED_SECTIONS)) {
        if (!parsed[courseId] || parsed[courseId].length === 0) {
          parsed[courseId] = secList;
          hasMissing = true;
        }
      }
      if (hasMissing) {
        saveStoredSections(parsed);
      }
      return parsed;
    }
  } catch {}
  saveStoredSections(SEED_SECTIONS);
  return SEED_SECTIONS;
}

function saveStoredSections(sections: Record<string, CourseSection[]>) {
  try {
    localStorage.setItem(SECTIONS_STORAGE_KEY, JSON.stringify(sections));
    window.dispatchEvent(new CustomEvent('axiom_admin_sections_updated', { detail: sections }));
  } catch {}
}

// ------------------------------------------------------------------------------
// Public Course API
// ------------------------------------------------------------------------------

export async function getAllCourses(): Promise<Course[]> {
  assertSupabaseConfigured('courses query');
  const { data, error } = await supabase
    .from('courses')
    .select('*, course_sections(count)')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data || []).map((c: any) => ({
    id: c.id,
    name: c.name,
    slug: c.slug || c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    category: c.category || 'General',
    description: c.description || '',
    status: c.status || 'active',
    cohortName: c.cohort_name || undefined,
    trainerId: c.trainer_id || undefined,
    trainerName: c.trainer_name || undefined,
    sectionCount: c.course_sections?.[0]?.count ?? 0,
    createdAt: c.created_at,
    updatedAt: c.updated_at,
  }));
}

export async function getCourseById(courseId: string): Promise<Course | null> {
  const courses = await getAllCourses();
  return courses.find(c => c.id === courseId) || null;
}

export async function createCourse(
  name: string,
  description = '',
  category = 'Data & Analytics',
  actorRole?: string,
  meta?: { cohortName?: string; trainerId?: string; trainerName?: string }
): Promise<{ course: Course; error?: string }> {
  const permError = assertAdminCoursePermission(actorRole);
  if (permError) {
    return { course: null as any, error: permError };
  }
  const dbPermError = await verifyDatabaseAdminRole();
  if (dbPermError) {
    return { course: null as any, error: dbPermError };
  }

  const trimmedName = name.trim();
  if (!trimmedName || trimmedName.length < 2) {
    return { course: null as any, error: 'Course name is mandatory and must be at least 2 characters.' };
  }

  const courses = await getAllCourses();
  const exists = courses.some(c => c.name.toLowerCase() === trimmedName.toLowerCase());
  if (exists) {
    return { course: null as any, error: `A course named "${trimmedName}" already exists. Duplicate creation prevented.` };
  }

  const slug = trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const desc = description.trim() || `Comprehensive curriculum for ${trimmedName}.`;

  const { data, error } = await supabase
    .from('courses')
    .insert({
      name: trimmedName,
      slug,
      category,
      description: desc,
      status: 'active',
      cohort_name: meta?.cohortName?.trim() || null,
      trainer_id: meta?.trainerId || null,
      trainer_name: meta?.trainerName?.trim() || null,
    })
    .select()
    .single();

  if (error || !data) {
    return { course: null as any, error: error?.message || 'Failed to create course.' };
  }

  const newCourse: Course = {
    id: data.id,
    name: data.name,
    slug: data.slug || slug,
    category: data.category || category,
    description: data.description || desc,
    status: data.status || 'active',
    cohortName: data.cohort_name || undefined,
    trainerId: data.trainer_id || undefined,
    trainerName: data.trainer_name || undefined,
    sectionCount: 0,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };

  window.dispatchEvent(new CustomEvent('axiom_admin_courses_updated'));
  return { course: newCourse };
}

export async function updateCourse(courseId: string, updates: Partial<Course>, actorRole?: string): Promise<Course | null> {
  const permError = assertAdminCoursePermission(actorRole);
  if (permError) {
    throw new Error(permError);
  }
  const dbPermError = await verifyDatabaseAdminRole();
  if (dbPermError) {
    throw new Error(dbPermError);
  }

  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (updates.name !== undefined) {
    payload.name = updates.name.trim();
    payload.slug = updates.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  }
  if (updates.category !== undefined) payload.category = updates.category;
  if (updates.description !== undefined) payload.description = updates.description;
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.cohortName !== undefined) payload.cohort_name = updates.cohortName.trim() || null;
  if (updates.trainerId !== undefined) payload.trainer_id = updates.trainerId || null;
  if (updates.trainerName !== undefined) payload.trainer_name = updates.trainerName.trim() || null;

  const { data, error } = await supabase
    .from('courses')
    .update(payload)
    .eq('id', courseId)
    .select('*, course_sections(count)')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to update course.');
  }

  window.dispatchEvent(new CustomEvent('axiom_admin_courses_updated'));
  return {
    id: data.id,
    name: data.name,
    slug: data.slug,
    category: data.category,
    description: data.description,
    status: data.status,
    cohortName: data.cohort_name || undefined,
    trainerId: data.trainer_id || undefined,
    trainerName: data.trainer_name || undefined,
    sectionCount: data.course_sections?.[0]?.count ?? 0,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

export async function deleteCourse(courseId: string, actorRole?: string): Promise<boolean> {
  const permError = assertAdminCoursePermission(actorRole);
  if (permError) {
    throw new Error(permError);
  }
  const dbPermError = await verifyDatabaseAdminRole();
  if (dbPermError) {
    throw new Error(dbPermError);
  }

  const { error } = await supabase.from('courses').delete().eq('id', courseId);
  if (error) {
    throw new Error(error.message);
  }

  window.dispatchEvent(new CustomEvent('axiom_admin_courses_updated'));
  return true;
}

// ------------------------------------------------------------------------------
// Public Course Sections API
// ------------------------------------------------------------------------------

export async function getSectionsByCourseId(courseId: string): Promise<CourseSection[]> {
  assertSupabaseConfigured('course sections query');
  const { data, error } = await supabase
    .from('course_sections')
    .select(`
      *,
      section_materials(content_html),
      section_links(id, title, url, order_index),
      section_attachments(id, file_name, file_size, mime_type, file_path, created_at)
    `)
    .eq('course_id', courseId)
    .order('order_index', { ascending: true });

  if (error) throw new Error(error.message);

  return (data || []).map((sec: any) => ({
    id: sec.id,
    courseId: sec.course_id,
    name: sec.name,
    orderIndex: sec.order_index,
    learningMaterial: sec.section_materials?.content_html || '',
    links: (sec.section_links || []).map((l: any) => ({ id: l.id, title: l.title, url: l.url })),
    attachments: (sec.section_attachments || []).map((a: any) => ({
      id: a.id,
      fileName: a.file_name,
      fileSize: a.file_size,
      mimeType: a.mime_type,
      filePath: a.file_path,
      uploadedAt: a.created_at,
    })),
    createdAt: sec.created_at,
    updatedAt: sec.updated_at,
  }));
}

export async function getSectionById(courseId: string, sectionId: string): Promise<CourseSection | null> {
  const sections = await getSectionsByCourseId(courseId);
  return sections.find(s => s.id === sectionId) || null;
}

export interface SaveSectionPayload {
  id?: string;
  name: string;
  learningMaterial: string;
  links: Array<{ id?: string; title: string; url: string }>;
  attachments: Array<{
    id?: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
    filePath?: string;
    fileUrl?: string;
  }>;
}

export async function saveSection(courseId: string, payload: SaveSectionPayload, actorRole?: string): Promise<{ section: CourseSection; error?: string }> {
  const permError = assertAdminCoursePermission(actorRole);
  if (permError) {
    return { section: null as any, error: permError };
  }
  const dbPermError = await verifyDatabaseAdminRole();
  if (dbPermError) {
    return { section: null as any, error: dbPermError };
  }

  const trimmedName = payload.name.trim();
  if (!trimmedName) {
    return { section: null as any, error: 'Section name is mandatory.' };
  }

  const now = new Date().toISOString();
  let sectionRow: any;

  if (payload.id) {
    const { data, error } = await supabase
      .from('course_sections')
      .update({ name: trimmedName, updated_at: now })
      .eq('id', payload.id)
      .select()
      .single();
    if (error || !data) return { section: null as any, error: error?.message || 'Section not found.' };
    sectionRow = data;
  } else {
    const existing = await getSectionsByCourseId(courseId);
    const { data, error } = await supabase
      .from('course_sections')
      .insert({ course_id: courseId, name: trimmedName, order_index: existing.length + 1 })
      .select()
      .single();
    if (error || !data) return { section: null as any, error: error?.message || 'Failed to create section.' };
    sectionRow = data;
  }

  const { error: matErr } = await supabase
    .from('section_materials')
    .upsert({
      section_id: sectionRow.id,
      content_html: payload.learningMaterial || '',
      updated_at: now,
    });
  if (matErr) return { section: null as any, error: matErr.message };

  await supabase.from('section_links').delete().eq('section_id', sectionRow.id);
  if (payload.links.length > 0) {
    const { error: lnkErr } = await supabase.from('section_links').insert(
      payload.links.map((l, idx) => ({
        section_id: sectionRow.id,
        title: l.title.trim() || 'Reference Link',
        url: l.url.trim(),
        order_index: idx,
      }))
    );
    if (lnkErr) return { section: null as any, error: lnkErr.message };
  }

  window.dispatchEvent(new CustomEvent('axiom_admin_sections_updated'));
  const saved = await getSectionById(courseId, sectionRow.id);
  return { section: saved! };
}

export async function deleteSection(courseId: string, sectionId: string, actorRole?: string): Promise<boolean> {
  const permError = assertAdminCoursePermission(actorRole);
  if (permError) {
    throw new Error(permError);
  }
  const dbPermError = await verifyDatabaseAdminRole();
  if (dbPermError) {
    throw new Error(dbPermError);
  }

  const { error } = await supabase.from('course_sections').delete().eq('id', sectionId).eq('course_id', courseId);
  if (error) throw new Error(error.message);

  window.dispatchEvent(new CustomEvent('axiom_admin_sections_updated'));
  return true;
}

// ------------------------------------------------------------------------------
// Attachment Upload (Supabase Private Storage Only — Fail-Closed)
// ------------------------------------------------------------------------------
export async function uploadPrivateAttachment(file: File, courseId: string): Promise<SectionAttachment> {
  assertSupabaseConfigured('private attachment upload');
  const dbPermError = await verifyDatabaseAdminRole();
  if (dbPermError) {
    throw new Error(dbPermError);
  }

  const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `courses/${courseId}/${Date.now()}_${sanitizedName}`;

  const { error } = await supabase.storage
    .from('practical-uploads')
    .upload(filePath, file, { cacheControl: '3600', upsert: false });

  if (error) {
    throw new Error(`Private storage upload failed: ${error.message}`);
  }

  const { data: signedData } = await supabase.storage
    .from('practical-uploads')
    .createSignedUrl(filePath, 7200);

  return {
    id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    fileName: file.name,
    fileSize: file.size,
    mimeType: file.type || 'application/octet-stream',
    filePath,
    fileUrl: signedData?.signedUrl,
    uploadedAt: new Date().toISOString(),
  };
}

// ------------------------------------------------------------------------------
// Student Course Enrollments, Requests & Admin Approvals (Supabase Authoritative)
// ------------------------------------------------------------------------------

export async function getStudentEnrollments(studentId: string): Promise<StudentEnrollmentRecord[]> {
  assertSupabaseConfigured('student enrollments lookup');
  const { data, error } = await supabase
    .from('student_enrollments')
    .select('id, student_id, course_id, status, enrolled_at, updated_at, courses(name)')
    .eq('student_id', studentId);

  if (error) {
    throw new Error(error.message);
  }

  return (data || []).map((row: any) => ({
    id: row.id,
    studentId: row.student_id,
    courseId: row.course_id,
    courseName: row.courses?.name || undefined,
    status: row.status as EnrollmentStatus,
    enrolledAt: row.enrolled_at,
    updatedAt: row.updated_at,
  }));
}

export async function requestCourseEnrollment(studentId: string, courseId: string): Promise<{ ok: boolean; error?: string }> {
  assertSupabaseConfigured('course enrollment request');
  const { error } = await supabase
    .from('student_enrollments')
    .upsert(
      {
        student_id: studentId,
        course_id: courseId,
        status: 'enroll_requested',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'student_id,course_id' }
    );

  if (error) {
    return { ok: false, error: error.message };
  }
  window.dispatchEvent(new CustomEvent('axiom_admin_courses_updated'));
  return { ok: true };
}

export async function requestCourseDrop(studentId: string, courseId: string): Promise<{ ok: boolean; error?: string }> {
  assertSupabaseConfigured('course drop request');
  const { error } = await supabase
    .from('student_enrollments')
    .update({
      status: 'drop_requested',
      updated_at: new Date().toISOString(),
    })
    .eq('student_id', studentId)
    .eq('course_id', courseId)
    .eq('status', 'enrolled');

  if (error) {
    return { ok: false, error: error.message };
  }
  window.dispatchEvent(new CustomEvent('axiom_admin_courses_updated'));
  return { ok: true };
}

export async function getPendingEnrollmentRequests(): Promise<StudentEnrollmentRecord[]> {
  assertSupabaseConfigured('pending enrollment requests');
  const { data, error } = await supabase
    .from('student_enrollments')
    .select('id, student_id, course_id, status, enrolled_at, updated_at, courses(name), profiles!student_enrollments_student_id_fkey(display_name, email)')
    .in('status', ['enroll_requested', 'drop_requested'])
    .order('updated_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data || []).map((row: any) => ({
    id: row.id,
    studentId: row.student_id,
    studentName: row.profiles?.display_name || 'Student',
    studentEmail: row.profiles?.email || '',
    courseId: row.course_id,
    courseName: row.courses?.name || 'Course',
    status: row.status as EnrollmentStatus,
    enrolledAt: row.enrolled_at,
    updatedAt: row.updated_at,
  }));
}

export async function decideEnrollmentRequest(enrollmentId: string, approve: boolean): Promise<{ ok: boolean; error?: string }> {
  const dbPermError = await verifyDatabaseAdminRole();
  if (dbPermError) {
    return { ok: false, error: dbPermError };
  }
  const { error } = await supabase.rpc('admin_decide_enrollment_request', {
    p_enrollment_id: enrollmentId,
    p_approve: approve,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  window.dispatchEvent(new CustomEvent('axiom_admin_courses_updated'));
  window.dispatchEvent(new CustomEvent('ds_accounts_updated'));
  return { ok: true };
}

export async function assignCoursesToStudent(studentId: string, courseIds: string[]): Promise<{ ok: boolean; error?: string }> {
  const dbPermError = await verifyDatabaseAdminRole();
  if (dbPermError) {
    return { ok: false, error: dbPermError };
  }
  const { error } = await supabase.rpc('admin_assign_student_courses', {
    p_student_id: studentId,
    p_course_ids: courseIds,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  window.dispatchEvent(new CustomEvent('axiom_admin_courses_updated'));
  window.dispatchEvent(new CustomEvent('ds_accounts_updated'));
  return { ok: true };
}
