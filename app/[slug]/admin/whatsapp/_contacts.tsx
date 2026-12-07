// app/[slug]/admin/whatsapp/_contacts.tsx — Campaigns › Contacts list
'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

type Filter = 'all' | 'opted_in' | 'opted_out' | 'not_opted_in';

interface ContactRow {
  _id: string;
  waId: string;
  name: string | null;
  source: 'bot' | 'import';
  optedIn: boolean;
  optedOut: boolean;
  optInSource: string | null;
  lastSeen: string;
}

interface ContactsResponse {
  stats: { total: number; eligible: number; optedOut: number; notOptedIn: number };
  contacts: ContactRow[];
  page: number;
  pages: number;
}

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'opted_in', label: 'Opted in' },
  { key: 'not_opted_in', label: 'Not opted in' },
  { key: 'opted_out', label: 'Opted out' },
];

function StatusChip({ c }: { c: ContactRow }) {
  if (c.optedOut) return <span className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-700">Opted out</span>;
  if (c.optedIn) return <span className="text-xs px-2 py-0.5 rounded-full bg-green-50 text-green-700">Opted in</span>;
  return <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Not opted in</span>;
}

function optInLabel(c: ContactRow): string {
  if (!c.optedIn || c.optedOut) return c.source === 'import' ? 'Imported' : 'Messaged the bot';
  if (c.optInSource === 'bot_menu') return 'Via bot menu';
  if (c.optInSource?.startsWith('import:')) return c.optInSource.replace('import:', 'Imported —').trim();
  return 'Opted in';
}

export default function ContactsView() {
  const { slug } = useParams<{ slug: string }>();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ContactsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Wait for the admin to stop typing before searching.
  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({ branch: slug, filter, page: String(page) });
    if (q) params.set('q', q);

    fetch(`/api/admin/campaigns/contacts?${params.toString()}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) { setError(json.error || 'Could not load contacts'); setData(null); }
        else { setError(null); setData(json); }
      })
      .catch(() => { if (!cancelled) setError('Could not load contacts'); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [slug, filter, q, page]);

  if (error) {
    return <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-sm px-4 py-3">{error}</div>;
  }

  const stats = data?.stats;

  return (
    <div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        {[
          { label: 'Saved numbers', value: stats?.total, hint: 'Everyone who messaged the bot or was imported' },
          { label: 'Can receive promos', value: stats?.eligible, hint: 'Opted in and not unsubscribed' },
          { label: 'Not opted in', value: stats?.notOptedIn, hint: 'Messaged the bot, no promo consent' },
          { label: 'Opted out', value: stats?.optedOut, hint: 'Replied STOP — never messaged' },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border bg-white p-4">
            <div className="text-xs text-slate-500">{s.label}</div>
            <div className="text-2xl font-semibold text-slate-900 mt-1">{s.value ?? '–'}</div>
            <div className="text-[11px] text-slate-400 mt-1 leading-snug">{s.hint}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mb-3">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => { setFilter(f.key); setPage(1); }}
            className={`px-3 py-1.5 rounded-full text-sm border ${
              filter === f.key ? 'bg-orange-600 text-white border-orange-600' : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by name or number"
        className="w-full border rounded-lg px-3 py-2 text-sm mb-3"
      />

      <div className="rounded-xl border bg-white divide-y">
        {loading && !data ? (
          <div className="p-4 text-sm text-slate-500">Loading…</div>
        ) : data && data.contacts.length === 0 ? (
          <div className="p-4 text-sm text-slate-500">
            {filter === 'all' && !q ? 'No contacts yet — numbers appear here when people message the bot.' : 'No contacts match.'}
          </div>
        ) : (
          data?.contacts.map((c) => (
            <div key={c._id} className="p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 truncate">{c.name || 'No name'}</div>
                <div className="text-xs text-slate-500">+{c.waId} · {optInLabel(c)}</div>
              </div>
              <div className="text-right shrink-0">
                <StatusChip c={c} />
                <div className="text-[11px] text-slate-400 mt-1">
                  Last seen {new Date(c.lastSeen).toLocaleDateString('en-ZA')}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {data && data.pages > 1 && (
        <div className="flex items-center justify-between mt-3 text-sm">
          <button
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => p - 1)}
            className="px-3 py-1.5 rounded-lg border bg-white disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-slate-500">Page {data.page} of {data.pages}</span>
          <button
            disabled={page >= data.pages || loading}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1.5 rounded-lg border bg-white disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
