import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import { ReviewDecision } from '../types';
import { AssignedProctoringReviewItem, reviewService } from '../services/reviewService';

export const ReviewerDashboard: React.FC = () => {
  const [items, setItems] = useState<AssignedProctoringReviewItem[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [decision, setDecision] = useState<ReviewDecision>('cleared');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const queue = await reviewService.getAssignedProctoringQueue();
      setItems(queue);
      setSelectedId((current) => queue.some((item) => item.attemptId === current)
        ? current
        : queue[0]?.attemptId || '');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load the assigned review queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadQueue(); }, [loadQueue]);

  const selected = items.find((item) => item.attemptId === selectedId);
  const selectedAttemptItems = items.filter((item) => item.attemptId === selectedId);

  const submitDecision = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || reason.trim().length < 10) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await reviewService.submitAssignedProctoringDecision({
        attemptId: selected.attemptId,
        decision,
        narrativeReason: reason,
      });
      setNotice('Review decision saved by the server.');
      setReason('');
      await loadQueue();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save the review decision.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="space-y-6 animate-in fade-in duration-300">
      <header className="clay-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700 font-mono">/reviewer</span>
            <h1 className="text-2xl font-extrabold text-indigo-950">Assigned Integrity Reviews</h1>
          </div>
          <p className="text-sm text-slate-600 mt-1">Only attempts assigned to your account are available for review.</p>
        </div>
        <button type="button" onClick={() => void loadQueue()} disabled={loading}
          className="clay-btn-secondary px-4 py-2 text-xs font-bold flex items-center gap-2 disabled:opacity-50">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh queue
        </button>
      </header>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div>}

      {loading ? (
        <div className="clay-card p-10 text-center text-sm text-slate-600">Loading assigned review records…</div>
      ) : items.length === 0 ? (
        <section className="clay-card p-10 text-center space-y-3">
          <ShieldAlert className="w-8 h-8 mx-auto text-indigo-600" />
          <h2 className="text-lg font-bold text-indigo-950">No assigned review records</h2>
          <p className="text-sm text-slate-600">When an administrator assigns a submitted attempt to you, its monitoring events will appear here.</p>
        </section>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-5 items-start">
          <section className="xl:col-span-2 clay-card p-4 space-y-3">
            <h2 className="font-bold text-indigo-950">Assigned attempts ({new Set(items.map((item) => item.attemptId)).size})</h2>
            {Array.from(new Map(items.map((item) => [item.attemptId, item])).values()).map((item) => (
              <button key={item.attemptId} type="button" onClick={() => { setSelectedId(item.attemptId); setReason(''); setNotice(''); }}
                className={`w-full rounded-xl border p-3 text-left ${selectedId === item.attemptId ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
                <span className="block text-xs font-semibold text-indigo-950">Attempt {item.attemptId}</span>
                <span className="block mt-1 text-[11px] text-slate-600">{new Date(item.occurredAt).toLocaleString()} · {item.warningNumber} warning(s)</span>
                {item.decision && <span className="inline-block mt-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">Reviewed: {item.decision.replace('_', ' ')}</span>}
              </button>
            ))}
          </section>

          <section className="xl:col-span-3 clay-card p-5 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-indigo-950">Monitoring timeline</h2>
              <p className="text-xs text-slate-500 break-all">Attempt {selectedId} · Examination {selected?.examinationId}</p>
            </div>
            <div className="space-y-2">
              {selectedAttemptItems.map((item) => (
                <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-3 flex gap-3">
                  <AlertTriangle className="w-4 h-4 mt-0.5 text-amber-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800">{item.violationType} · warning {item.warningNumber}</div>
                    <p className="text-xs text-slate-600 mt-1">{item.description}</p>
                    <time className="text-[11px] text-slate-500">{new Date(item.occurredAt).toLocaleString()}</time>
                  </div>
                </article>
              ))}
            </div>
            <form onSubmit={submitDecision} className="border-t border-slate-200 pt-4 space-y-3">
              <label className="block text-xs font-semibold text-slate-700" htmlFor="review-decision">Decision</label>
              <select id="review-decision" value={decision} onChange={(event) => setDecision(event.target.value as ReviewDecision)}
                className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm">
                <option value="cleared">Cleared — no confirmed violation</option>
                <option value="caution_noted">Caution noted</option>
                <option value="escalated">Escalate for further review</option>
              </select>
              <label className="block text-xs font-semibold text-slate-700" htmlFor="review-reason">Reason (at least 10 characters)</label>
              <textarea id="review-reason" value={reason} onChange={(event) => setReason(event.target.value)} minLength={10} required rows={3}
                className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm" />
              <button type="submit" disabled={saving || reason.trim().length < 10}
                className="clay-btn-primary px-4 py-2 text-xs font-bold disabled:opacity-50 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> {saving ? 'Saving…' : 'Save review decision'}
              </button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
};
