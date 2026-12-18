import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, XCircle, Sparkles, RefreshCw, HelpCircle } from 'lucide-react';
import { MOCK_QUESTIONS } from '../services/mockData';
import { useSession } from '../context/SessionContext';

export const PracticePlayer: React.FC = () => {
  const { incrementPractice } = useSession();
  const { subject } = useParams<{ subject: string }>();

  // Filter practice questions for selected subject
  const questions = MOCK_QUESTIONS.filter((q) => !subject || q.subject === subject);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [score, setScore] = useState(0);

  const currentQ = questions[currentIndex] || MOCK_QUESTIONS[0];
  const isCorrect = selectedOption === 'opt_b'; // Sample expected key for mock MCQs

  const handleSelectOption = (optId: string) => {
    if (showExplanation) return;
    setSelectedOption(optId);
  };

  const handleCheckAnswer = () => {
    setShowExplanation(true);
    incrementPractice(subject || 'excel');
    if (selectedOption === 'opt_b') {
      setScore((s) => s + currentQ.marks);
    }
  };

  const handleNext = () => {
    setSelectedOption(null);
    setShowExplanation(false);
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((i) => i + 1);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-in fade-in duration-300">
      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
        <Link
          to="/student/practice"
          className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Catalogue
        </Link>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-2xs font-mono font-bold uppercase bg-indigo-50 text-indigo-700">
            Practice Session: {subject?.toUpperCase() || 'EXCEL'}
          </span>
          <span className="text-xs text-slate-400 font-mono">
            {currentIndex + 1} / {questions.length}
          </span>
        </div>
      </div>

      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <span className="text-2xs font-mono uppercase tracking-wider text-slate-500 font-bold">
            Topic: {currentQ.topic}
          </span>
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono">
            {currentQ.marks} Practice Marks
          </span>
        </div>

        <div className="text-sm font-medium text-slate-900 leading-relaxed">
          {currentQ.prompt}
        </div>

        {/* Options */}
        <div className="space-y-2.5">
          {currentQ.options?.map((opt) => {
            const isChosen = selectedOption === opt.id;
            let optStyle = 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50';

            if (showExplanation) {
              if (opt.id === 'opt_b') {
                optStyle = 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold ring-1 ring-emerald-500';
              } else if (isChosen) {
                optStyle = 'bg-rose-50 border-rose-400 text-rose-900 line-through';
              }
            } else if (isChosen) {
              optStyle = 'bg-indigo-50 border-indigo-600 text-indigo-950 ring-1 ring-indigo-600 font-semibold';
            }

            return (
              <button
                type="button"
                key={opt.id}
                onClick={() => handleSelectOption(opt.id)}
                className={`w-full p-4 rounded-xl border text-left text-xs sm:text-sm flex items-center justify-between transition cursor-pointer ${optStyle}`}
              >
                <span>{opt.label}</span>
                {showExplanation && opt.id === 'opt_b' && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                {showExplanation && isChosen && opt.id !== 'opt_b' && (
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Explanation Card */}
        {showExplanation && (
          <div className={`p-4 rounded-xl border text-xs leading-relaxed space-y-1.5 animate-in fade-in ${
            isCorrect ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-amber-50/70 border-amber-200 text-amber-900'
          }`}>
            <div className="font-bold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>{isCorrect ? 'Correct! Detailed Explanation:' : 'Incorrect. Solution Breakdown:'}</span>
            </div>
            <p className="text-2xs">
              {currentQ.subject === 'excel' && 'XLOOKUP accepts separate lookup_array and return_array ranges, allowing lookups to the left and right natively without indexing offsets.'}
              {currentQ.subject === 'sql' && 'DENSE_RANK() generates continuous ranking integers without skipping ranking numbers when tie values occur.'}
              {currentQ.subject === 'power_bi' && 'CALCULATE() evaluates an expression under modified filter context parameters.'}
              {currentQ.subject === 'python' && 'df.fillna(df.median(numeric_only=True)) performs vectorized median replacement column by column.'}
            </p>
          </div>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <span className="text-2xs text-slate-400 font-mono">
            Ungraded Practice Session • No attempt limit
          </span>

          {!showExplanation ? (
            <button
              onClick={handleCheckAnswer}
              disabled={!selectedOption}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-semibold text-xs rounded-xl transition cursor-pointer shadow-xs"
            >
              Check Answer
            </button>
          ) : (
            <button
              onClick={handleNext}
              className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-xs"
            >
              <span>{currentIndex < questions.length - 1 ? 'Next Question' : 'Complete Practice'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
