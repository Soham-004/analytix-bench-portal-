import React, { useEffect, useState } from 'react';
import { Award, ArrowRight, AlertCircle, CheckCircle, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSession } from '../context/SessionContext';
import { getAllSubmissions, StudentExamSubmission } from '../services/examinationService';

export const ResultsPage: React.FC = () => {
  const { currentUser } = useSession();
  const [submissions, setSubmissions] = useState<StudentExamSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!currentUser) {
      setSubmissions([]);
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    setError(null);
    void getAllSubmissions({ studentId: currentUser.id })
      .then(rows => { if (active) setSubmissions(rows); })
      .catch(() => { if (active) setError('Your released results could not be loaded. Please try again later.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [currentUser?.id]);

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div>
        <span className="text-2xs font-mono font-bold uppercase tracking-wider px-3 py-1 rounded-full border" style={{ backgroundColor: '#3A2418', color: '#D5C4AE', borderColor: 'rgba(168,132,98,.4)' }}>
          Official Academic Results
        </span>
        <h1 className="text-2xl sm:text-3xl font-black mt-2" style={{ color: '#D5C4AE' }}>Assessment Results &amp; Feedback</h1>
        <p className="text-xs max-w-2xl mt-1 opacity-90" style={{ color: '#D5C4AE' }}>
          Results appear here after the assessment release policy allows your account to view them.
        </p>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl border flex items-center gap-2 text-sm" style={{ backgroundColor: '#3A2418', color: '#FCA5A5', borderColor: '#7F1D1D' }}>
          <AlertCircle className="w-4 h-4 shrink-0" />{error}
        </div>
      )}

      {loading ? (
        <div className="p-10 rounded-3xl border text-center" style={{ backgroundColor: '#3A2418', color: '#D5C4AE', borderColor: 'rgba(168,132,98,.35)' }}>
          <Clock className="w-6 h-6 mx-auto mb-3 animate-pulse" />Loading released results…
        </div>
      ) : submissions.length === 0 ? (
        <div className="p-8 sm:p-12 rounded-3xl border text-center space-y-4 shadow-xl" style={{ backgroundColor: '#3A2418', color: '#D5C4AE', borderColor: 'rgba(168,132,98,.35)' }}>
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto border" style={{ backgroundColor: '#1A120E', borderColor: 'rgba(168,132,98,.4)' }}>
            <Award className="w-7 h-7" style={{ color: '#D5C4AE' }} />
          </div>
          <div>
            <h2 className="text-lg font-bold">No Results Available Yet</h2>
            <p className="text-xs max-w-md mx-auto mt-1 leading-relaxed opacity-85">Complete an assigned assessment and check back after its release window.</p>
          </div>
          <Link to="/student/assessments" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs border" style={{ backgroundColor: '#6B4A2E', color: '#D5C4AE', borderColor: '#A88462' }}>
            View assigned assessments <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {submissions.map(result => (
            <article key={result.attemptId} className="p-6 sm:p-8 rounded-3xl border shadow-xl space-y-5" style={{ backgroundColor: '#3A2418', color: '#D5C4AE', borderColor: 'rgba(168,132,98,.35)' }}>
              <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b" style={{ borderColor: 'rgba(168,132,98,.25)' }}>
                <div>
                  <span className="text-2xs font-mono font-bold px-2.5 py-0.5 rounded-md border uppercase" style={{ backgroundColor: '#1A120E', borderColor: 'rgba(168,132,98,.4)' }}>Released Result</span>
                  <h2 className="text-xl font-bold mt-2">{result.examinationTitle}</h2>
                  <p className="text-xs opacity-80 mt-1">{result.courseName} · Submitted {result.submittedAt ? new Date(result.submittedAt).toLocaleString() : '—'}</p>
                </div>
                <div className="text-left sm:text-right">
                  <span className="text-2xs font-mono uppercase tracking-wider block opacity-80">Score</span>
                  <p className="text-3xl font-extrabold font-mono">{result.percentage.toFixed(2)}%</p>
                  <p className="text-xs flex sm:justify-end items-center gap-1 opacity-80"><CheckCircle className="w-3.5 h-3.5" /> {result.obtainedMarks.toFixed(2)} / {result.totalMarks.toFixed(2)} marks</p>
                </div>
              </header>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl border" style={{ backgroundColor: '#1A120E', borderColor: 'rgba(107,74,46,.6)' }}>Correct <strong className="block text-base mt-1">{result.correctCount}</strong></div>
                <div className="p-3 rounded-xl border" style={{ backgroundColor: '#1A120E', borderColor: 'rgba(107,74,46,.6)' }}>Incorrect <strong className="block text-base mt-1">{result.incorrectCount}</strong></div>
                <div className="p-3 rounded-xl border" style={{ backgroundColor: '#1A120E', borderColor: 'rgba(107,74,46,.6)' }}>Unanswered <strong className="block text-base mt-1">{result.unansweredCount}</strong></div>
                <div className="p-3 rounded-xl border" style={{ backgroundColor: '#1A120E', borderColor: 'rgba(107,74,46,.6)' }}>Status <strong className="block text-base mt-1 capitalize">{result.evaluationStatus}</strong></div>
              </div>
              {result.answers.length > 0 && (
                <details className="rounded-xl border p-4" style={{ backgroundColor: '#1A120E', borderColor: 'rgba(168,132,98,.35)' }}>
                  <summary className="cursor-pointer font-semibold text-sm">View released question feedback</summary>
                  <ol className="mt-4 space-y-3 list-decimal list-inside">
                    {result.answers.map(answer => (
                      <li key={answer.questionId} className="text-xs leading-relaxed">
                        {answer.questionText} <span className="opacity-80">· {answer.marksObtained} / {answer.marksAssigned} marks</span>
                        {answer.overrideReason && <p className="ml-5 mt-1 opacity-80">Marking note: {answer.overrideReason}</p>}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
