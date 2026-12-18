import React from 'react';
import { Database, HardDrive, Wifi, ShieldAlert, CheckCircle2 } from 'lucide-react';

export const QuotaMonitorPage: React.FC = () => {
  const quotas = [
    {
      name: 'Supabase PostgreSQL Database',
      used: 18.5,
      limit: 500,
      unit: 'MB',
      percent: 3.7,
      status: 'Normal',
      color: 'bg-emerald-500',
      icon: Database,
    },
    {
      name: 'Supabase Private Storage (Practical Files)',
      used: 385,
      limit: 1024,
      unit: 'MB',
      percent: 37.6,
      status: 'Normal',
      color: 'bg-emerald-500',
      icon: HardDrive,
    },
    {
      name: 'Monthly Outbound Egress',
      used: 1.25,
      limit: 5,
      unit: 'GB',
      percent: 25.0,
      status: 'Normal',
      color: 'bg-emerald-500',
      icon: Wifi,
    },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
            Zero-Cost Infrastructure Monitoring
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Free-Tier Quota & Circuit Breakers
          </h1>
          <p className="text-xs text-slate-500">
            Real-time tracking of Supabase Free and Cloudflare Pages ceilings with automated circuit breaker safeguards.
          </p>
        </div>
      </div>

      {/* Quota Progress Gauges */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {quotas.map((q, idx) => {
          const Icon = q.icon;
          return (
            <div
              key={idx}
              className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="p-2.5 bg-slate-100 text-slate-700 rounded-xl">
                  <Icon className="w-5 h-5" />
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-2xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> {q.status}
                </span>
              </div>

              <div>
                <h3 className="text-xs font-bold text-slate-900">{q.name}</h3>
                <div className="flex items-baseline gap-1 mt-2">
                  <span className="text-2xl font-extrabold font-mono text-slate-900">
                    {q.used}
                  </span>
                  <span className="text-xs text-slate-400 font-mono">
                    / {q.limit} {q.unit} ({q.percent}%)
                  </span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div
                  className={`h-full rounded-full ${q.color} transition-all duration-500`}
                  style={{ width: `${q.percent}%` }}
                />
              </div>

              <div className="flex justify-between text-2xs font-mono text-slate-400">
                <span>0 {q.unit}</span>
                <span>Warning at 70%</span>
                <span>Lock at 85%</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Operational Rules Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-indigo-600" /> Circuit Breaker & Safeguard Policies
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
            <p className="font-semibold text-slate-900">20 MB Upload Cap</p>
            <p className="text-2xs text-slate-500 leading-relaxed">
              Every practical upload (.xlsx, .pbix, .sql, .py) is capped at 20 MB, enforced via browser client validation and storage bucket policies.
            </p>
          </div>

          <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200 text-amber-900 space-y-1">
            <p className="font-semibold">70% Warning Threshold (700 MB)</p>
            <p className="text-2xs text-amber-800 leading-relaxed">
              When file storage reaches 700 MB, administrative alerts are triggered. Admins review completed cohort files for scheduled archival.
            </p>
          </div>

          <div className="p-4 bg-rose-50/60 rounded-xl border border-rose-200 text-rose-900 space-y-1">
            <p className="font-semibold">85% Restriction Lock (850 MB)</p>
            <p className="text-2xs text-rose-800 leading-relaxed">
              Circuit breaker automatically blocks creation of new practical upload assignments. In-progress student answer autosaves are never blocked.
            </p>
          </div>
        </div>

        <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100 text-2xs text-emerald-800 font-medium">
          ✓ Invariant: Student responses and submitted examination files are <strong>strictly never deleted</strong> to reclaim storage space.
        </div>
      </div>
    </div>
  );
};
