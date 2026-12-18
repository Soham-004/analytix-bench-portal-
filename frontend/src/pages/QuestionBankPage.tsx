import React, { useState } from 'react';
import { Database, Plus, Search, Filter, CheckCircle2, FileText, ArrowRight } from 'lucide-react';
import { MOCK_QUESTIONS } from '../services/mockData';
import { DomainSubject } from '../types';

export const QuestionBankPage: React.FC = () => {
  const [questions, setQuestions] = useState(MOCK_QUESTIONS);
  const [filterSubject, setFilterSubject] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);

  // New question form state
  const [newSubject, setNewSubject] = useState<DomainSubject>('excel');
  const [newTopic, setNewTopic] = useState('');
  const [newPrompt, setNewPrompt] = useState('');
  const [newMarks, setNewMarks] = useState(5);
  const [newType, setNewType] = useState('mcq_single');

  const filtered = questions.filter((q) => {
    const matchesSubject = filterSubject === 'all' || q.subject === filterSubject;
    const matchesSearch = q.prompt.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          q.topic.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSubject && matchesSearch;
  });

  const handleCreateQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrompt || !newTopic) return;

    const newQ = {
      id: `cccccccc-cccc-cccc-cccc-${Date.now().toString().slice(-12)}`,
      questionId: `bbbbbbbb-bbbb-bbbb-bbbb-${Date.now().toString().slice(-12)}`,
      versionNumber: 1,
      subject: newSubject,
      topic: newTopic,
      type: newType as any,
      prompt: newPrompt,
      marks: newMarks,
      difficulty: 'medium' as const,
      isPublished: true,
      options: [
        { id: 'opt_a', label: 'Option A' },
        { id: 'opt_b', label: 'Option B' },
      ],
    };

    setQuestions([newQ, ...questions]);
    setShowNewModal(false);
    setNewPrompt('');
    setNewTopic('');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
            Versioned Content Repository
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Question Bank Manager
          </h1>
          <p className="text-xs text-slate-500">
            Author and version questions across Excel, SQL, Power BI, and Python. Published versions are permanently frozen for existing attempts.
          </p>
        </div>

        <button
          onClick={() => setShowNewModal(true)}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" /> Author New Question
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search questions by prompt keyword or topic..."
            className="w-full pl-9 pr-4 py-2 bg-white rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
          >
            <option value="all">All Domains (Excel, SQL, PBI, Py)</option>
            <option value="excel">Excel</option>
            <option value="sql">SQL</option>
            <option value="power_bi">Power BI</option>
            <option value="python">Python</option>
          </select>
        </div>
      </div>

      {/* Questions List */}
      <div className="space-y-3">
        {filtered.map((q) => (
          <div
            key={q.id}
            className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs hover:border-slate-300 transition space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-2xs font-mono font-bold uppercase bg-slate-100 text-slate-700">
                  {q.subject.replace('_', ' ')}
                </span>
                <span className="text-xs font-bold text-slate-900">{q.topic}</span>
                <span className="text-2xs font-mono px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">
                  v{q.versionNumber}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-2xs font-mono px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Published & Frozen
                </span>
                <span className="font-mono text-xs font-bold text-indigo-700">
                  {q.marks} Marks
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed line-clamp-2">
              {q.prompt}
            </p>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-2xs text-slate-400 font-mono">
              <span className="capitalize">Type: {q.type.replace('_', ' ')}</span>
              <span>Difficulty: {q.difficulty}</span>
              <span>ID: {q.id.substring(0, 13)}...</span>
            </div>
          </div>
        ))}
      </div>

      {/* New Question Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateQuestion}
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in fade-in"
          >
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Database className="w-5 h-5 text-indigo-600" />
              <h3 className="font-bold text-slate-900 text-base">Author New Question</h3>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-2xs font-semibold text-slate-700">Subject Domain:</label>
                <select
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value as DomainSubject)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200"
                >
                  <option value="excel">Excel</option>
                  <option value="sql">SQL</option>
                  <option value="power_bi">Power BI</option>
                  <option value="python">Python</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-2xs font-semibold text-slate-700">Question Type:</label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200"
                >
                  <option value="mcq_single">Single Choice MCQ</option>
                  <option value="mcq_multi">Multi-Select MCQ</option>
                  <option value="short_answer">Short Answer / Code</option>
                  <option value="practical_upload">Practical File Upload</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-2xs font-semibold text-slate-700">Topic Area:</label>
              <input
                type="text"
                required
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="e.g. Dynamic Arrays / Window Functions"
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-2xs font-semibold text-slate-700">Question Prompt:</label>
              <textarea
                rows={3}
                required
                value={newPrompt}
                onChange={(e) => setNewPrompt(e.target.value)}
                placeholder="Enter prompt instructions for candidate..."
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-2xs font-semibold text-slate-700">Marks:</label>
              <input
                type="number"
                min={1}
                max={50}
                value={newMarks}
                onChange={(e) => setNewMarks(Number(e.target.value))}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl cursor-pointer shadow-xs"
              >
                Publish Version 1.0
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
