import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Download, Award, FileCode, Check } from 'lucide-react';
import { RubricMarkingForm } from '../components/RubricMarkingForm';
import { MOCK_STUDENT_ATTEMPTS, MOCK_QUESTIONS, MOCK_RESPONSES } from '../services/mockData';
import { useSession } from '../context/SessionContext';

export const MarkingWorkspacePage: React.FC = () => {
  const { recordTrainerMarked } = useSession();
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();

  const attempt = MOCK_STUDENT_ATTEMPTS.find((a) => a.id === attemptId) || MOCK_STUDENT_ATTEMPTS[0];
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>(MOCK_QUESTIONS[1].id); // Default to Excel Practical
  const [successAlert, setSuccessAlert] = useState(false);

  const selectedQuestion = MOCK_QUESTIONS.find((q) => q.id === selectedQuestionId) || MOCK_QUESTIONS[1];
  const currentResponse = MOCK_RESPONSES[selectedQuestion.id];

  const handleGradeSubmit = (earned: number, criterionScores: any[], feedback: string) => {
    recordTrainerMarked(attempt.id, attempt.studentName || 'Candidate', earned);
    setSuccessAlert(true);
    setTimeout(() => setSuccessAlert(false), 3000);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <button
          onClick={() => navigate('/trainer')}
          className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Marking Queue
        </button>

        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-slate-800">Candidate: {attempt.studentName}</span>
          <span className="text-2xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600">
            {attempt.assessmentTitle}
          </span>
        </div>
      </div>

      {successAlert && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Marks successfully committed to PostgreSQL database with audit trail revision logging.</span>
        </div>
      )}

      {/* Main Split Layout: Question Navigation + Candidate Work + Rubric */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Questions Selector (3 cols) */}
        <div className="lg:col-span-3 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            Assessment Items
          </h3>
          <div className="space-y-1.5">
            {MOCK_QUESTIONS.map((q, idx) => {
              const isSelected = q.id === selectedQuestionId;
              const isAuto = q.type === 'mcq_single' || q.type === 'mcq_multi';

              return (
                <button
                  key={q.id}
                  onClick={() => setSelectedQuestionId(q.id)}
                  className={`w-full p-3 rounded-xl border text-left text-xs transition cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'bg-indigo-50 border-indigo-600 ring-1 ring-indigo-600'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between font-medium">
                    <span className="text-slate-900">Q{idx + 1}: {q.topic}</span>
                    <span className="font-mono text-2xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {q.marks}m
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-2xs text-slate-500 mt-1">
                    <span className="capitalize">{q.subject}</span>
                    <span className={isAuto ? 'text-emerald-600 font-semibold' : 'text-indigo-600 font-semibold'}>
                      {isAuto ? 'Auto-Graded' : 'Rubric Evaluation'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Candidate Submission Viewport (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="text-2xs font-mono uppercase tracking-wider text-slate-500 font-bold">
                Candidate Work: {selectedQuestion.topic}
              </span>
              <span className="text-xs font-mono font-bold text-indigo-700">
                Max Marks: {selectedQuestion.marks}
              </span>
            </div>

            <div className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
              <strong className="block text-slate-900 mb-1">Prompt:</strong>
              {selectedQuestion.prompt}
            </div>

            {/* Candidate Response Render */}
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <FileCode className="w-4 h-4 text-indigo-600" /> Submitted Response:
              </h4>

              {selectedQuestion.type === 'practical_upload' && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-slate-900">{currentResponse?.payload.fileName || 'candidate_solution.xlsx'}</p>
                      <p className="text-2xs text-slate-400 font-mono">14.8 MB • SHA-256 Verified</p>
                    </div>
                    <button
                      type="button"
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Download File
                    </button>
                  </div>
                </div>
              )}

              {selectedQuestion.type === 'short_answer' && (
                <pre className="p-4 bg-slate-900 text-slate-100 rounded-xl text-xs font-mono overflow-x-auto leading-relaxed border border-slate-800">
                  {currentResponse?.payload.textAnswer || '-- No query submitted'}
                </pre>
              )}

              {selectedQuestion.type.startsWith('mcq') && (
                <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs text-emerald-900 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Auto-Graded by Server
                  </p>
                  <p className="text-2xs text-emerald-800">
                    Candidate selected correct option: <strong>{currentResponse?.payload.selectedOptions?.[0]}</strong>. Full 5.00 marks awarded.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Rubric Evaluation Panel (4 cols) */}
        <div className="lg:col-span-4">
          {selectedQuestion.rubric ? (
            <RubricMarkingForm
              rubric={selectedQuestion.rubric}
              maxMarks={selectedQuestion.marks}
              onSubmitGrade={handleGradeSubmit}
            />
          ) : (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center text-xs text-slate-500 space-y-2">
              <Award className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="font-medium text-slate-700">No Manual Rubric Required</p>
              <p className="text-2xs text-slate-400">
                This question is an objective MCQ evaluated automatically by trusted server functions.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
