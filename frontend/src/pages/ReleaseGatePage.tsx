import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, AlertTriangle, ShieldCheck, Lock, Unlock, ArrowRight } from 'lucide-react';
import { useSession } from '../context/SessionContext';
import { releaseService } from '../services/releaseService';
import { StudentAttempt } from '../types';
import { ActiveReviewerOption, ProctoringAssignmentCandidate, reviewService } from '../services/reviewService';

export const ReleaseGatePage: React.FC = () => {
  const { recordAdminAction, userState } = useSession();
  const [attempts, setAttempts] = useState<StudentAttempt[]>([]);
  const [reviewers, setReviewers] = useState<ActiveReviewerOption[]>([]);
  const [proctoringCandidates, setProctoringCandidates] = useState<ProctoringAssignmentCandidate[]>([]);
  const [releasedAlert, setReleasedAlert] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyAttemptId, setBusyAttemptId] = useState<string | null>(null);
  const [assigningAttemptId, setAssigningAttemptId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAttempts = useCallback(async () => {
    setError(null);
    try {
      const [queue, reviewerOptions, proctoringQueue] = await Promise.all([
        releaseService.getReleaseCandidates(),
        reviewService.getActiveReviewerOptions(),
        reviewService.getProctoringAssignmentCandidates(),
      ]);
      setAttempts(queue);
      setReviewers(reviewerOptions);
      setProctoringCandidates(proctoringQueue);
    } catch {
      setError('The release queue could not be loaded. Verify the backend connection and admin access.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAttempts(); }, [loadAttempts]);

  const handleReleaseAttempt = async (attemptId: string) => {
    setBusyAttemptId(attemptId);
    setError(null);
    try {
      await releaseService.executeRelease(attemptId);
      recordAdminAction('release');
      await loadAttempts();
      setReleasedAlert(true);
      setTimeout(() => setReleasedAlert(false), 3000);
    } catch {
      setError('The server rejected this release. Confirm grading and integrity review are complete.');
    } finally {
      setBusyAttemptId(null);
    }
  };

  const handleReviewerAssignment = async (attemptId: string, reviewerId: string) => {
    setAssigningAttemptId(attemptId);
    setError(null);
    try {
      await reviewService.assignAttemptToReviewer(attemptId, reviewerId || null);
      await loadAttempts();
    } catch {
      setError('Reviewer assignment was rejected by the server. Verify the active reviewer and attempt.');
    } finally {
      setAssigningAttemptId(null);
    }
  };

  const handleProctoringReviewerAssignment = async (attemptId: string, reviewerId: string) => {
    setAssigningAttemptId(attemptId);
    setError(null);
    try {
      await reviewService.assignAttemptToReviewer(attemptId, reviewerId || null, true);
      await loadAttempts();
    } catch {
      setError('Proctoring reviewer assignment was rejected by the server. Verify the active reviewer and attempt.');
    } finally {
      setAssigningAttemptId(null);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900">
            Administrative Governance
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            Two-Gate Result Release Control
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Enforce the mandatory two-gate release policy: Gate 1 (Rubric Marking Complete) and Gate 2 (Integrity Flags Resolved).
          </p>
        </div>
      </div>

      {releasedAlert && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 rounded-xl text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Results released! Student dashboards and transcripts updated with official percentages.</span>
        </div>
      )}
      {error && <div role="alert" className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs">{error}</div>}

      {/* Two-Gate Policy Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-1">
          <div className="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-white">
            <span className="w-5 h-5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-mono text-xs">1</span>
            <span>Gate 1: Academic Grading Complete</span>
          </div>
          <p className="text-2xs text-slate-500 dark:text-slate-400 leading-relaxed">
            All objective questions auto-marked by server, and all theory short-answer and practical uploads evaluated by assigned trainers using rubrics.
          </p>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-1">
          <div className="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-white">
            <span className="w-5 h-5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-mono text-xs">2</span>
            <span>Gate 2: Integrity Clearance</span>
          </div>
          <p className="text-2xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Clean attempts (0 flags) clear automatically. Flagged attempts require human review determination and written reasoning before release.
          </p>
        </div>
      </div>

      {/* Attempts Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Cohort 2026-Alpha Examination Submissions
          </h2>
          <span className="text-2xs font-mono text-slate-400">Total: {attempts.length} Candidates</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 font-mono text-2xs uppercase">
              <tr>
                <th className="p-3.5 pl-5">Candidate</th>
                <th className="p-3.5">Gate 1: Grading</th>
                <th className="p-3.5">Gate 2: Integrity</th>
                <th className="p-3.5">Assigned Reviewer</th>
                <th className="p-3.5">Earned Marks</th>
                <th className="p-3.5">Release Status</th>
                <th className="p-3.5 pr-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <tr><td colSpan={7} className="p-8 text-center text-slate-500">Loading release queue…</td></tr> : attempts.map((att) => {
                const gate1Passed = att.gradingStatus === 'marked';
                const gate2Passed = att.reviewStatus === 'cleared' || att.reviewStatus === 'not_flagged';
                const canRelease = gate1Passed && gate2Passed && !att.isReleased;

                return (
                  <tr key={att.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/60 transition border-b border-slate-100 dark:border-slate-800">
                    <td className="p-3.5 pl-5">
                      <p className="font-bold text-slate-900 dark:text-white">{att.studentName}</p>
                      <p className="text-2xs font-mono text-slate-400 dark:text-slate-500">{att.id.substring(0, 13)}...</p>
                    </td>

                    <td className="p-3.5">
                      {gate1Passed ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold text-2xs">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Complete
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold text-2xs">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> Partially Marked
                        </span>
                      )}
                    </td>

                    <td className="p-3.5">
                      {gate2Passed ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold text-2xs">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Cleared
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-semibold text-2xs">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" /> Review Required
                        </span>
                      )}
                    </td>

                    <td className="p-3.5 min-w-48">
                      {att.reviewStatus === 'not_flagged' ? (
                        <span className="text-2xs text-slate-500">Not required</span>
                      ) : (
                        <select
                          aria-label={`Reviewer for attempt ${att.id}`}
                          value={att.assignedReviewerId || ''}
                          disabled={assigningAttemptId === att.id || reviewers.length === 0}
                          onChange={(event) => { void handleReviewerAssignment(att.id, event.target.value); }}
                          className="max-w-52 rounded-lg border border-slate-300 bg-white p-2 text-2xs disabled:opacity-50"
                        >
                          <option value="">Unassigned</option>
                          {reviewers.map((reviewer) => <option key={reviewer.id} value={reviewer.id}>{reviewer.displayName}</option>)}
                        </select>
                      )}
                    </td>

                    <td className="p-3.5 font-mono text-slate-700 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white">{att.totalEarnedMarks?.toFixed(2) || '—'}</strong> / {att.totalMaxMarks} ({att.percentage?.toFixed(1)}%)
                    </td>

                    <td className="p-3.5">
                      {att.isReleased ? (
                        <span className="px-2.5 py-0.5 rounded-full font-semibold text-2xs bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          Released to Student
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full font-semibold text-2xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          Masked / Unreleased
                        </span>
                      )}
                    </td>

                    <td className="p-3.5 pr-5 text-right">
                      {att.isReleased ? (
                        <span className="text-2xs font-mono text-slate-400">Published</span>
                      ) : (
                        <button
                          onClick={() => { void handleReleaseAttempt(att.id); }}
                          disabled={!canRelease || busyAttemptId === att.id}
                          className={`px-3 py-1.5 rounded-lg text-2xs font-semibold flex items-center gap-1.5 ml-auto transition active:scale-95 ${
                            canRelease
                              ? 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer shadow-2xs'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed'
                          }`}
                        >
                          <Unlock className="w-3 h-3" />
                          <span>{busyAttemptId === att.id ? 'Releasing…' : 'Release Result'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">Proctoring review assignments</h2>
          <p className="text-2xs text-slate-500 mt-1">Only attempts with recorded monitoring events appear here.</p>
        </div>
        {proctoringCandidates.length === 0 ? (
          <p className="p-5 text-xs text-slate-500">No proctoring attempts with review events.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200 dark:border-slate-800 font-mono text-2xs uppercase">
                <tr><th className="p-3.5">Attempt</th><th className="p-3.5">Student ID</th><th className="p-3.5">Status</th><th className="p-3.5">Assigned Reviewer</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {proctoringCandidates.map((candidate) => (
                  <tr key={candidate.attemptId}>
                    <td className="p-3.5 font-mono text-2xs">{candidate.attemptId}</td>
                    <td className="p-3.5 font-mono text-2xs">{candidate.studentId}</td>
                    <td className="p-3.5">{candidate.status}</td>
                    <td className="p-3.5">
                      <select aria-label={`Proctoring reviewer for attempt ${candidate.attemptId}`}
                        value={candidate.assignedReviewerId || ''}
                        disabled={assigningAttemptId === candidate.attemptId || reviewers.length === 0}
                        onChange={(event) => { void handleProctoringReviewerAssignment(candidate.attemptId, event.target.value); }}
                        className="max-w-56 rounded-lg border border-slate-300 bg-white p-2 text-2xs disabled:opacity-50">
                        <option value="">Unassigned</option>
                        {reviewers.map((reviewer) => <option key={reviewer.id} value={reviewer.id}>{reviewer.displayName}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
