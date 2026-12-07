// app/[slug]/admin/whatsapp/_history.tsx — Campaigns › History
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';

interface CampaignRow {
  _id: string;
  name: string;
  templateName: string;
  status: 'queued' | 'sending' | 'paused' | 'completed' | 'cancelled' | 'failed';
  isTest: boolean;
  error: string | null;
  createdAt: string;
  counts: Record<string, number>;
}

interface Problem { _id: string; waId: string; name: string | null; status: string; errorCode: string | null; errorMessage: string | null }

const STATUS_STYLE: Record<CampaignRow['status'], string> = {
  queued: 'bg-blue-50 text-blue-700',
  sending: 'bg-blue-50 text-blue-700',
  paused: 'bg-amber-50 text-amber-700',
  completed: 'bg-green-50 text-green-700',
  cancelled: 'bg-slate-100 text-slate-600',
  failed: 'bg-red-50 text-red-700',
};

const isActive = (c: CampaignRow) => c.status === 'queued' || c.status === 'sending';

export default function HistoryView() {
  const { slug } = useParams<{ slug: string }>();
  const [rows, setRows] = useState<CampaignRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const rowsRef = useRef<CampaignRow[] | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/campaigns?branch=${slug}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setError(json.error || 'Could not load campaigns'); return; }
      setError(null);
      rowsRef.current = json.campaigns;
      setRows(json.campaigns);
    } catch {
      setError('Could not load campaigns');
    }
  }, [slug]);

  useEffect(() => {
    load();
    // Refresh while anything is still sending.
    const t = setInterval(() => {
      if (rowsRef.current?.some(isActive)) load();
    }, 5000);
    return () => clearInterval(t);
  }, [load]);

  const toggleDetails = async (id: string) => {
    if (openId === id) { setOpenId(null); return; }
    setOpenId(id);
    setProblems([]);
    try {
      const res = await fetch(`/api/admin/campaigns/${id}?branch=${slug}`);
      const json = await res.json().catch(() => ({}));
      if (res.ok) setProblems(json.problems || []);
    } catch { /* details are optional */ }
  };

  const act = async (id: string, action: 'pause' | 'resume' | 'cancel') => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/campaigns/${id}?branch=${slug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) toast.error(json.error || 'That did not work');
      await load();
    } catch {
      toast.error('That did not work');
    } finally {
      setBusyId(null);
      setConfirmCancel(null);
    }
  };

  if (error) {
    return <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-sm px-4 py-3">{error}</div>;
  }
  if (!rows) return <div className="text-sm text-slate-500">Loading…</div>;
  if (rows.length === 0) return <div className="text-sm text-slate-500">No campaigns yet — send a test or a campaign from the Send tab.</div>;

  return (
    <div className="space-y-3">
      {rows.map((c) => {
        const n = (k: string) => c.counts[k] || 0;
        const total = Object.values(c.counts).reduce((a, b) => a + b, 0);
        const waiting = n('queued') + n('sending');
        const done = total - waiting;
        const delivered = n('delivered') + n('read');
        const sentOrBetter = n('sent') + delivered;
        const pct = total ? Math.round((done / total) * 100) : 0;

        return (
          <div key={c._id} className="rounded-xl border bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 truncate">{c.name}</div>
                <div className="text-xs text-slate-500">
                  {c.templateName} · {new Date(c.createdAt).toLocaleString('en-ZA', { dateStyle: 'medium', timeStyle: 'short' })}
                  {c.isTest ? ' · Test' : ''}
                </div>
              </div>
              <span className={`text-xs px-2 py-0.5 rounded-full capitalize shrink-0 ${STATUS_STYLE[c.status]}`}>{c.status}</span>
            </div>

            <div className="h-1.5 rounded-full bg-slate-100 mt-3 overflow-hidden">
              <div className="h-full bg-orange-500" style={{ width: `${pct}%` }} />
            </div>
            <div className="text-xs text-slate-600 mt-2 leading-relaxed">
              {sentOrBetter} of {total} sent · {delivered} delivered · {n('read')} read
              {n('failed') > 0 && <span className="text-red-600"> · {n('failed')} failed</span>}
              {n('skipped') > 0 && <span> · {n('skipped')} skipped</span>}
            </div>

            {c.error && (c.status === 'paused' || c.status === 'failed') && (
              <div className="mt-2 text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2">{c.error}</div>
            )}

            <div className="flex flex-wrap gap-2 mt-3">
              {isActive(c) && (
                <button onClick={() => act(c._id, 'pause')} disabled={busyId === c._id} className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-40">
                  Pause
                </button>
              )}
              {c.status === 'paused' && (
                <button onClick={() => act(c._id, 'resume')} disabled={busyId === c._id} className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-sm disabled:opacity-40">
                  Resume
                </button>
              )}
              {(isActive(c) || c.status === 'paused') && (
                confirmCancel === c._id ? (
                  <button onClick={() => act(c._id, 'cancel')} disabled={busyId === c._id} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-sm disabled:opacity-40">
                    Tap again to cancel
                  </button>
                ) : (
                  <button onClick={() => setConfirmCancel(c._id)} className="px-3 py-1.5 rounded-lg border text-sm text-red-600">
                    Cancel
                  </button>
                )
              )}
              {(n('failed') > 0 || n('skipped') > 0) && (
                <button onClick={() => toggleDetails(c._id)} className="px-3 py-1.5 rounded-lg text-sm text-orange-600">
                  {openId === c._id ? 'Hide details' : 'Why?'}
                </button>
              )}
            </div>

            {openId === c._id && (
              <div className="mt-3 border-t pt-3 space-y-1.5">
                {problems.length === 0 ? (
                  <div className="text-xs text-slate-500">Loading…</div>
                ) : (
                  problems.map((p) => (
                    <div key={p._id} className="text-xs text-slate-600">
                      <span className="font-medium text-slate-800">{p.name || `+${p.waId}`}</span>{' '}
                      <span className="text-slate-400">+{p.waId}</span> — {p.status}: {p.errorMessage || 'no detail'}
                      {p.errorCode ? ` (code ${p.errorCode})` : ''}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
