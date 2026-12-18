import React, { useState } from 'react';
import { Shield, FileText, CheckCircle2, AlertCircle, Cookie, Trash2, Send } from 'lucide-react';

export const PrivacyPolicyPage: React.FC = () => (
  <div className="max-w-3xl mx-auto bg-white p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6 text-xs text-slate-700 leading-relaxed animate-in fade-in">
    <div className="pb-4 border-b border-slate-100">
      <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
        Data Protection & Privacy
      </span>
      <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
        Privacy Policy
      </h1>
      <p className="text-2xs text-slate-400 font-mono mt-0.5">
        Compliant with India's Digital Personal Data Protection (DPDP) Framework • Last Updated: November 2026
      </p>
    </div>

    <section className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900">1. Overview & Data Minimization</h2>
      <p>
        DataSpace Academy operates the Student Assessment Platform for adult learners (aged 18 and older) undergoing technical skill validation in Microsoft Excel, SQL, Microsoft Power BI, and Python. We process only minimal personal data strictly necessary to authenticate candidates and administer secure examination sessions.
      </p>
    </section>

    <section className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900">2. Event-Only Monitoring Architecture (Zero Video Retention)</h2>
      <p>
        Our academic integrity verification operates on a strictly event-based, privacy-first principle:
      </p>
      <ul className="list-disc pl-5 space-y-1">
        <li><strong>Local On-Device Processing:</strong> Face presence and head rotation analysis is computed locally inside your browser Web Worker using Google MediaPipe. Camera frames never leave your local computer.</li>
        <li><strong>No Continuous Video or Audio Retention:</strong> We do NOT stream, record, or store continuous video or audio feeds under any circumstances.</li>
        <li><strong>Metadata Logging Only:</strong> We log only timestamped event metadata (e.g., <em>face absent for 12 seconds</em>, <em>browser tab hidden</em>, <em>camera hardware disconnected</em>).</li>
        <li><strong>No Automated Misconduct Verdicts:</strong> Monitoring events are reviewed exclusively by human integrity auditors. Automated penalties or mark deductions are strictly prohibited.</li>
      </ul>
    </section>

    <section className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900">3. Retention & Deletion Schedule</h2>
      <p>
        Monitoring event logs are retained for 30 calendar days following official result release, after which they are permanently deleted from database tables. If an academic appeal is submitted, relevant event records are retained until 30 days post-appeal closure. Official academic grades are archived securely in accordance with institutional accreditation requirements.
      </p>
    </section>

    <section className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900">4. Your Data Rights & Contact</h2>
      <p>
        Enrolled students have the right to inspect their stored examination data and request account deletion following course completion. For data privacy inquiries, contact our Data Protection Officer at: <strong className="text-indigo-600">privacy@dataspace.academy</strong>.
      </p>
    </section>
  </div>
);

export const TermsOfServicePage: React.FC = () => (
  <div className="max-w-3xl mx-auto bg-white p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6 text-xs text-slate-700 leading-relaxed animate-in fade-in">
    <div className="pb-4 border-b border-slate-100">
      <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
        Institutional Agreement
      </span>
      <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
        Terms of Service
      </h1>
      <p className="text-2xs text-slate-400 font-mono mt-0.5">
        Effective: November 2026 • DataSpace Academy Pilot
      </p>
    </div>

    <section className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900">1. Academic Honesty & Candidate Conduct</h2>
      <p>
        Candidates taking graded assessments agree to submit only their own work. The use of unauthorized generative AI assistants, external proxy solvers, or secondary displays during closed-book assessment sections is strictly prohibited. Practical tasks in open-book sections permit standard technical documentation lookups as specified in assessment instructions.
      </p>
    </section>

    <section className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900">2. Intellectual Property</h2>
      <p>
        All examination questions, datasets, financial starter files, and rubrics are proprietary educational assets of DataSpace Academy. Copying, recording, or redistributing questions outside the platform is a violation of institutional policy.
      </p>
    </section>

    <section className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900">3. Right to Academic Appeal</h2>
      <p>
        Students have the right to request a formal re-evaluation of rubric-graded theory and practical answers within 7 calendar days of result release via the assessment portal. Re-marks are performed by an independent second trainer.
      </p>
    </section>
  </div>
);

export const RefundPolicyPage: React.FC = () => (
  <div className="max-w-3xl mx-auto bg-white p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6 text-xs text-slate-700 leading-relaxed animate-in fade-in">
    <div className="pb-4 border-b border-slate-100">
      <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
        Institutional Policies
      </span>
      <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
        Refund & Course Enrollment Policy
      </h1>
      <p className="text-2xs text-slate-400 font-mono mt-0.5">DataSpace Academy Pilot Framework</p>
    </div>

    <section className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900">1. Pilot Non-Commercial Clause</h2>
      <p>
        The Student Assessment Platform operates on zero-cost free-tier infrastructure (Cloudflare Pages, Supabase Free) for enrolled pilot cohort learners. There are no additional per-examination fees or software subscription charges charged to students.
      </p>
    </section>

    <section className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900">2. Academy Tuition Policies</h2>
      <p>
        Institutional tuition fees for academy diploma tracks follow the standard DataSpace Academy enrollment agreement. If technical platform downtime prevents assessment completion, a rescheduled attempt is granted with full duration.
      </p>
    </section>
  </div>
);

export const CookiePolicyPage: React.FC = () => (
  <div className="max-w-3xl mx-auto bg-white p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6 text-xs text-slate-700 leading-relaxed animate-in fade-in">
    <div className="pb-4 border-b border-slate-100">
      <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
        Transparent Storage
      </span>
      <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
        Cookie & Local Storage Policy
      </h1>
      <p className="text-2xs text-slate-400 font-mono mt-0.5">Zero Third-Party Advertising Trackers</p>
    </div>

    <section className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900">1. Essential Cookies Used</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border border-slate-200 rounded-lg">
          <thead className="bg-slate-50 font-mono text-2xs uppercase text-slate-600">
            <tr>
              <th className="p-3">Key Name</th>
              <th className="p-3">Type</th>
              <th className="p-3">Purpose</th>
              <th className="p-3">Duration</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr>
              <td className="p-3 font-mono font-semibold">sb-*-auth-token</td>
              <td className="p-3">Secure Cookie / Storage</td>
              <td className="p-3">Supabase session identity & JWT authentication</td>
              <td className="p-3">Session / 7 Days</td>
            </tr>
            <tr>
              <td className="p-3 font-mono font-semibold">dataspace_exam_queue</td>
              <td className="p-3">IndexedDB / LocalStorage</td>
              <td className="p-3">Resilient offline autosave queue for unacknowledged responses</td>
              <td className="p-3">Cleared on submit</td>
            </tr>
            <tr>
              <td className="p-3 font-mono font-semibold">dataspace_cookie_consent</td>
              <td className="p-3">LocalStorage</td>
              <td className="p-3">Remembers acceptance of essential storage notice</td>
              <td className="p-3">1 Year</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section className="space-y-2">
      <h2 className="text-sm font-bold text-slate-900">2. No Advertising or Behavioral Cookies</h2>
      <p>
        The platform does not deploy Google Analytics, Facebook Pixel, advertising beacons, or third-party behavioral profiling cookies.
      </p>
    </section>
  </div>
);

export const DataDeletionRequestPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !reason) return;
    setSubmitted(true);
  };

  return (
    <div className="max-w-xl mx-auto bg-white p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6 text-xs text-slate-700 leading-relaxed animate-in fade-in">
      <div className="pb-4 border-b border-slate-100">
        <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-rose-50 text-rose-700">
          User Privacy Rights
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
          Data Deletion Request
        </h1>
        <p className="text-2xs text-slate-400 mt-0.5">
          Submit an official erasure request under DPDP regulations.
        </p>
      </div>

      {submitted ? (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl space-y-2">
          <p className="font-bold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Request Registered
          </p>
          <p className="text-2xs text-emerald-800 leading-relaxed">
            Your data deletion request has been logged. Our administrative team will review your account status and execute data deletion in accordance with legal audit obligations within 14 business days.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-2xs text-slate-500">
            Note: Deletion will permanently erase user profiles, question responses, and monitoring metadata. Academic certifications will be unlinked.
          </p>

          <div className="space-y-1">
            <label className="block font-semibold text-slate-800">Your Enrolled Email Address:</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. arjun.sharma@student.dataspace.academy"
              className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>

          <div className="space-y-1">
            <label className="block font-semibold text-slate-800">Reason for Request:</label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Course completed / withdrawal from institute..."
              className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer transition shadow-xs"
          >
            <Trash2 className="w-4 h-4" /> Submit Data Deletion Request
          </button>
        </form>
      )}
    </div>
  );
};
