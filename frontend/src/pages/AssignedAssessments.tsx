import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, Clock, ShieldCheck, AlertCircle } from 'lucide-react';
import { getAllExaminationSets, ExaminationSet } from '../services/examinationService';

export const AssignedAssessments: React.FC = () => {
  const [exams, setExams] = useState<ExaminationSet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getAllExaminationSets()
      .then(rows => { if (active) setExams(rows.filter(exam => exam.status !== 'draft')); })
      .catch(() => { if (active) setError('Assigned assessments could not be loaded. Check your enrollment and connection.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="pb-4 border-b" style={{ borderColor: 'rgba(168,132,98,.25)' }}>
        <span className="text-2xs font-mono font-bold uppercase tracking-wider px-3 py-1 rounded-full border" style={{ backgroundColor: 'rgba(58,36,24,.8)', color: '#D5C4AE', borderColor: 'rgba(168,132,98,.4)' }}>Official Examinations</span>
        <h1 className="text-2xl sm:text-3xl font-black mt-2" style={{ color: '#D5C4AE' }}>My Assigned Assessments</h1>
        <p className="text-xs max-w-2xl mt-1 opacity-85" style={{ color: '#D5C4AE' }}>Assessments are loaded from your authorized course enrollments.</p>
      </div>

      {error && <div role="alert" className="p-4 rounded-xl border flex items-center gap-2 text-sm" style={{ backgroundColor: '#3A2418', color: '#FCA5A5', borderColor: '#7F1D1D' }}><AlertCircle className="w-4 h-4" />{error}</div>}
      {loading && <p className="p-8 text-center rounded-2xl" style={{ backgroundColor: '#3A2418', color: '#D5C4AE' }}>Loading assessments…</p>}
      {!loading && !error && exams.length === 0 && <div className="p-8 text-center rounded-2xl border" style={{ backgroundColor: '#3A2418', color: '#D5C4AE', borderColor: 'rgba(168,132,98,.35)' }}>No published assessments are available for your enrollments.</div>}

      <div className="space-y-4">
        {exams.map(exam => (
          <article key={exam.id} className="p-6 sm:p-8 rounded-3xl border shadow-xl space-y-4" style={{ backgroundColor: '#3A2418', color: '#D5C4AE', borderColor: 'rgba(168,132,98,.35)' }}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'rgba(168,132,98,.25)' }}>
              <div>
                <span className="text-2xs font-mono uppercase">{exam.courseName}</span>
                <h2 className="text-xl font-bold mt-1">{exam.title}</h2>
                <p className="text-xs opacity-80 mt-1">{exam.scheduledDate} · {exam.startTime}</p>
              </div>
              <span className="px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 w-fit" style={{ backgroundColor: '#1A120E', borderColor: 'rgba(168,132,98,.5)' }}>
                <ShieldCheck className="w-3.5 h-3.5" /> {exam.status}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3.5 rounded-2xl border" style={{ backgroundColor: '#1A120E', borderColor: 'rgba(107,74,46,.55)' }}><Clock className="w-4 h-4 mb-1" />Duration<strong className="block mt-1">{exam.durationMinutes} minutes</strong></div>
              <div className="p-3.5 rounded-2xl border" style={{ backgroundColor: '#1A120E', borderColor: 'rgba(107,74,46,.55)' }}><Award className="w-4 h-4 mb-1" />Maximum marks<strong className="block mt-1">{exam.totalMarks}</strong></div>
              <div className="p-3.5 rounded-2xl border col-span-2 sm:col-span-1" style={{ backgroundColor: '#1A120E', borderColor: 'rgba(107,74,46,.55)' }}>Questions<strong className="block mt-1">{exam.questions.length} available after preflight</strong></div>
            </div>
            {exam.status === 'completed' ? <p className="text-xs opacity-80">This assessment window is closed.</p> : (
              <Link to={`/student/attempts/${exam.id}/preflight`} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs border" style={{ backgroundColor: '#6B4A2E', borderColor: '#A88462' }}>
                Complete preflight and launch <ArrowRight className="w-4 h-4" />
              </Link>
            )}
          </article>
        ))}
      </div>
    </div>
  );
};
