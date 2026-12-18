import React, { useState } from 'react';
import { Users, Plus, ShieldCheck, UserPlus, Clock } from 'lucide-react';
import { MOCK_COHORTS, MOCK_USERS } from '../services/mockData';

export const UserCohortPage: React.FC = () => {
  const [cohorts] = useState(MOCK_COHORTS);
  const [showAccommodationModal, setShowAccommodationModal] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState('Arjun Sharma');
  const [timeMultiplier, setTimeMultiplier] = useState(1.25);
  const [cameraExempt, setCameraExempt] = useState(false);
  const [accommodationSaved, setAccommodationSaved] = useState(false);

  const handleSaveAccommodation = (e: React.FormEvent) => {
    e.preventDefault();
    setAccommodationSaved(true);
    setTimeout(() => {
      setAccommodationSaved(false);
      setShowAccommodationModal(false);
    }, 2000);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
            Cohort Administration
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Users, Cohorts & Accommodations
          </h1>
          <p className="text-xs text-slate-500">
            Manage student batch enrollments and configure individualized accommodations (extra time, camera exemptions).
          </p>
        </div>

        <button
          onClick={() => setShowAccommodationModal(true)}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-xs"
        >
          <Clock className="w-4 h-4" /> Grant Student Accommodation
        </button>
      </div>

      {accommodationSaved && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs flex items-center gap-2 font-medium">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Accommodation recorded. Extra time multiplier will apply automatically during attempt initialization.</span>
        </div>
      )}

      {/* Cohorts Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Enrolled Student Cohorts
          </h2>
        </div>

        <div className="p-6 space-y-4">
          {cohorts.map((c) => (
            <div key={c.id} className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-bold text-slate-900 text-sm">{c.name}</span>
                <p className="text-2xs text-slate-500 mt-0.5">{c.description}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-2xs px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 font-semibold">
                  {c.memberCount} Adult Learners
                </span>
                <span className="px-2.5 py-1 rounded-full text-2xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Active
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Accommodation Modal */}
      {showAccommodationModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAccommodation}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in"
          >
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Clock className="w-5 h-5 text-indigo-600" />
              <h3 className="font-bold text-slate-900 text-base">Grant Student Accommodation</h3>
            </div>

            <div className="space-y-1">
              <label className="block text-2xs font-semibold text-slate-700">Target Student:</label>
              <select
                value={selectedStudent}
                onChange={(e) => setSelectedStudent(e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200"
              >
                <option value="Arjun Sharma">Arjun Sharma (arjun.sharma@student.dataspace.academy)</option>
                <option value="Priya Patel">Priya Patel (priya.patel@student.dataspace.academy)</option>
                <option value="Rohit Verma">Rohit Verma (rohit.verma@student.dataspace.academy)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-2xs font-semibold text-slate-700">Time Multiplier:</label>
              <select
                value={timeMultiplier}
                onChange={(e) => setTimeMultiplier(Number(e.target.value))}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 font-mono"
              >
                <option value={1.0}>1.00x (Standard 120 Minutes)</option>
                <option value={1.25}>1.25x (+25% Extra Time = 150 Minutes)</option>
                <option value={1.5}>1.50x (+50% Extra Time = 180 Minutes)</option>
                <option value={2.0}>2.00x (Double Time = 240 Minutes)</option>
              </select>
            </div>

            <div className="pt-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cameraExempt}
                  onChange={(e) => setCameraExempt(e.target.checked)}
                  className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                />
                <span>Camera Requirement Waiver (Hardware / Disability Exemption)</span>
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowAccommodationModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl cursor-pointer shadow-xs"
              >
                Save Accommodation
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
