import React, { useEffect, useState, Suspense, lazy } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, CheckCircle, ArrowRight } from 'lucide-react';
import { useSession } from '../context/SessionContext';
import { ExaminationSet, StudentExamSubmission, getExaminationById } from '../services/examinationService';

const ProctoredExamRunner = lazy(() =>
  import('../components/ProctoredExamRunner').then(m => ({ default: m.ProctoredExamRunner }))
);

export const ExamPlayerPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentUser } = useSession();
  const [exam, setExam] = useState<ExaminationSet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submission, setSubmission] = useState<StudentExamSubmission | null>(null);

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

  if (loading) return <div className="p-8 text-center" style={{ color: '#D5C4AE' }}>Loading secure assessment…</div>;
  if (error || !exam || !currentUser) return <div role="alert" className="max-w-xl mx-auto p-6 rounded-2xl border flex items-center gap-3" style={{ backgroundColor: '#3A2418', color: '#FCA5A5', borderColor: '#7F1D1D' }}><AlertCircle />{error || 'Assessment not found.'}</div>;

  if (submission) {
    return (
      <div className="max-w-xl mx-auto p-8 rounded-3xl border text-center space-y-4" style={{ backgroundColor: '#3A2418', color: '#D5C4AE', borderColor: 'rgba(168,132,98,.35)' }}>
        <CheckCircle className="w-12 h-12 mx-auto" />
        <h1 className="text-2xl font-bold">Assessment submitted</h1>
        <p className="text-sm">Your submission was recorded by the server. Results follow the assessment release policy.</p>
        <button onClick={() => navigate('/student/results')} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs border" style={{ backgroundColor: '#6B4A2E', borderColor: '#A88462' }}>View released results <ArrowRight className="w-4 h-4" /></button>
      </div>
    );
  }

  return (
    <Suspense fallback={<div className="p-8 text-center" style={{ color: '#D5C4AE' }}>Loading proctored assessment engine…</div>}>
      <ProctoredExamRunner
        exam={exam}
        sanitizedExam={exam}
        studentId={currentUser.id}
        studentName={currentUser.displayName}
        studentEmail={currentUser.email}
        onClose={() => navigate('/student/assessments')}
        onSubmitted={setSubmission}
      />
    </Suspense>
  );
};
