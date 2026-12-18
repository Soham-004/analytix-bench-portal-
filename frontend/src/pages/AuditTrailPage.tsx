import React from 'react';
import { Shield, Clock, FileText, CheckCircle2 } from 'lucide-react';

export const AuditTrailPage: React.FC = () => {
  const auditRecords = [
    {
      id: 'aud-001',
      actorRole: 'admin',
      action: 'RELEASE_RESULTS',
      target: 'Attempt: 99999999-9999...9991 (Arjun Sharma)',
      occurredAt: '2026-11-18T16:00:00Z',
      details: 'Gate 1 (Rubric 82.50%) & Gate 2 (Integrity Cleared) verified.',
    },
    {
      id: 'aud-002',
      actorRole: 'reviewer',
      action: 'SUBMIT_MONITORING_DETERMINATION',
      target: 'Attempt: 99999999-9999...9991 (Arjun Sharma)',
      occurredAt: '2026-11-18T15:30:00Z',
      details: 'Decision: CLEARED. Reason: Routine movement and Excel window focus.',
    },
    {
      id: 'aud-003',
      actorRole: 'trainer',
      action: 'SUBMIT_RUBRIC_GRADES',
      target: 'Attempt: 99999999-9999...9991 (Arjun Sharma)',
      occurredAt: '2026-11-18T14:15:00Z',
      details: 'Evaluated Excel and SQL practicals. Total rubric marks: 62.5 / 80.',
    },
    {
      id: 'aud-004',
      actorRole: 'student',
      action: 'SUBMIT_ASSESSMENT',
      target: 'Attempt: 99999999-9999...9991',
      occurredAt: '2026-11-18T11:45:00Z',
      details: 'Receipt: REC-2026-482910. 8/8 questions answered. 1 practical file.',
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="pb-4 border-b border-slate-200">
        <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-700">
          Security & Compliance
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
          System Audit Trail
        </h1>
        <p className="text-xs text-slate-500">
          Append-only immutable record of all administrative, marking, integrity, and result publication operations.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-mono text-2xs uppercase">
              <tr>
                <th className="p-3.5 pl-5">Timestamp (UTC)</th>
                <th className="p-3.5">Actor Role</th>
                <th className="p-3.5">Action</th>
                <th className="p-3.5">Target Entity</th>
                <th className="p-3.5 pr-5">Operational Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {auditRecords.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/60 transition text-2xs">
                  <td className="p-3.5 pl-5 text-slate-500 whitespace-nowrap">
                    {new Date(r.occurredAt).toLocaleString()}
                  </td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded uppercase font-bold bg-slate-100 text-slate-700">
                      {r.actorRole}
                    </span>
                  </td>
                  <td className="p-3.5 font-bold text-indigo-700">
                    {r.action}
                  </td>
                  <td className="p-3.5 text-slate-800">
                    {r.target}
                  </td>
                  <td className="p-3.5 pr-5 text-slate-500 font-sans">
                    {r.details}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
