import React, { useState } from 'react';
import { BookOpen, CheckCircle2, AlertTriangle, Plus, Trash2, Camera, Shield, Save } from 'lucide-react';
import { MOCK_QUESTIONS } from '../services/mockData';

export const AssessmentBuilderPage: React.FC = () => {
  const [title, setTitle] = useState('Data Analytics Comprehensive Assessment 2026');
  const [duration, setDuration] = useState(120);
  const [passThreshold, setPassThreshold] = useState(60);
  const [practicalMin, setPracticalMin] = useState(50);
  const [requiresCamera, setRequiresCamera] = useState(true);
  const [selectedQuestions, setSelectedQuestions] = useState(MOCK_QUESTIONS);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const totalMarks = selectedQuestions.reduce((acc, q) => acc + q.marks, 0);

  const handleSaveAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-300">
      <div className="pb-4 border-b border-slate-200">
        <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
          Assessment Blueprint Engine
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
          Assessment Builder
        </h1>
        <p className="text-xs text-slate-500">
          Assemble versioned examination blueprints with duration, pass criteria, and monitoring requirements.
        </p>
      </div>

      {savedSuccess && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Assessment version created and frozen. Ready for cohort assignment by Administrator.</span>
        </div>
      )}

      <form onSubmit={handleSaveAssessment} className="space-y-6">
        {/* Core Parameters */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900">1. Blueprint Configuration</h2>

          <div className="space-y-1">
            <label className="block text-2xs font-semibold text-slate-700">Assessment Title:</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full text-xs p-3 rounded-xl border border-slate-200 font-semibold focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="block text-2xs font-semibold text-slate-700">Duration (Minutes):</label>
              <input
                type="number"
                min={15}
                max={300}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-2xs font-semibold text-slate-700">Pass Threshold (%):</label>
              <input
                type="number"
                min={30}
                max={100}
                value={passThreshold}
                onChange={(e) => setPassThreshold(Number(e.target.value))}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-2xs font-semibold text-slate-700">Practical Minimum (%):</label>
              <input
                type="number"
                min={0}
                max={100}
                value={practicalMin}
                onChange={(e) => setPracticalMin(Number(e.target.value))}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 font-mono"
              />
            </div>
          </div>

          <div className="pt-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={requiresCamera}
                onChange={(e) => setRequiresCamera(e.target.checked)}
                className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
              />
              <span className="flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-indigo-600" />
                Mandate Camera Preflight & Local Event Monitoring
              </span>
            </label>
          </div>
        </div>

        {/* Questions Blueprint List */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">2. Bundled Questions ({selectedQuestions.length} Items)</h2>
              <p className="text-2xs text-slate-500">Standard 100 marks blueprint (20 MCQ, 30 Short Answer, 50 Practical).</p>
            </div>
            <div className="text-right">
              <span className="text-2xs font-mono uppercase text-slate-400">Total Blueprint Marks</span>
              <p className="text-lg font-bold font-mono text-indigo-700">{totalMarks.toFixed(2)} Marks</p>
            </div>
          </div>

          <div className="space-y-2">
            {selectedQuestions.map((q, idx) => (
              <div
                key={q.id}
                className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center font-mono text-2xs font-bold text-slate-600">
                    {idx + 1}
                  </span>
                  <div>
                    <span className="font-bold text-slate-900">{q.topic}</span>
                    <span className="text-2xs font-mono text-slate-400 ml-2 capitalize">
                      ({q.subject} • {q.type.replace('_', ' ')})
                    </span>
                  </div>
                </div>

                <span className="font-mono font-bold text-indigo-700">{q.marks}m</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl flex items-center gap-2 cursor-pointer shadow-sm transition"
          >
            <Save className="w-4 h-4" /> Save & Freeze Assessment Blueprint
          </button>
        </div>
      </form>
    </div>
  );
};
