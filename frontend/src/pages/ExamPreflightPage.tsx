import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { CameraPreflight } from '../components/CameraPreflight';
import { ArrowRight, ArrowLeft, ShieldCheck, Clock, Award, AlertCircle } from 'lucide-react';
import { ExaminationSet, getExaminationById } from '../services/examinationService';

export const ExamPreflightPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [isReady, setIsReady] = useState(false);
  const [exam, setExam] = useState<ExaminationSet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!id) {
      setError('Assessment not found.');
      setLoading(false);
      return () => { active = false; };
    }
    void getExaminationById(id)
      .then(result => {
        if (!active) return;
        if (!result || result.status === 'draft' || result.questions.length === 0) setError('This assessment is not available to your account.');
        else setExam(result);
      })
      .catch(() => { if (active) setError('This assessment is not available to your account.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  if (loading) return <div className="p-8 text-center" style={{ color: '#D5C4AE' }}>Verifying assessment access…</div>;
  if (error || !exam) return <div role="alert" className="max-w-xl mx-auto p-6 rounded-2xl border flex items-center gap-3" style={{ backgroundColor: '#3A2418', color: '#FCA5A5', borderColor: '#7F1D1D' }}><AlertCircle />{error || 'Assessment not found.'}</div>;

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in duration-300">
      <div className="text-center space-y-2">
        <span className="text-2xs font-mono font-bold uppercase tracking-wider px-3 py-1 rounded-full border inline-block" style={{ backgroundColor: 'rgba(58,36,24,.8)', color: '#D5C4AE', borderColor: 'rgba(168,132,98,.4)' }}>Examination Preflight Verification</span>
        <h1 className="text-2xl sm:text-3xl font-black" style={{ color: '#D5C4AE' }}>{exam.title}</h1>
        <p className="text-sm opacity-80" style={{ color: '#D5C4AE' }}>{exam.courseName}</p>
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs" style={{ color: '#D5C4AE' }}>
          <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{exam.durationMinutes} minutes</span>
          <span>•</span><span className="flex items-center gap-1"><Award className="w-3.5 h-3.5" />{exam.totalMarks} marks</span>
          <span>•</span><span className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" />Server-timed attempt</span>
        </div>
      </div>
      {exam.instructions && <p className="p-4 rounded-xl border text-sm" style={{ backgroundColor: '#3A2418', color: '#D5C4AE', borderColor: 'rgba(168,132,98,.35)' }}>{exam.instructions}</p>}
      <CameraPreflight onPreflightComplete={setIsReady} />
      <div className="flex items-center justify-between pt-2">
        <button onClick={() => navigate('/student/assessments')} className="px-4 py-2 font-bold text-xs rounded-xl flex items-center gap-1.5 border" style={{ backgroundColor: '#3A2418', borderColor: 'rgba(168,132,98,.35)', color: '#D5C4AE' }}><ArrowLeft className="w-3.5 h-3.5" /> Back to Assessments</button>
        <button onClick={() => navigate(`/student/attempts/${exam.id}/player`)} disabled={!isReady || exam.status === 'completed'} className="px-6 py-2.5 font-bold text-xs rounded-xl flex items-center gap-2 border disabled:opacity-40" style={{ backgroundColor: '#6B4A2E', borderColor: '#A88462', color: '#D5C4AE' }}><span>Continue to secure exam</span><ArrowRight className="w-4 h-4" /></button>
      </div>
    </div>
  );
};
