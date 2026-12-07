// app/[slug]/admin/whatsapp/_import.tsx — Campaigns › Import contacts
'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';

interface Entry { phone: string; name: string }

interface ImportResult {
  imported: number;
  skippedOptedOut: number;
  invalid: number;
  duplicates: number;
}

const MAX_IMPORT = 5000;

/**
 * Accepts one person per line, in any of: "0735550001", "0735550001, Sipho",
 * "Sipho, 0735550001", "073 555 0001 Sipho" (comma, semicolon or tab separated).
 * Lines with no phone-looking part (e.g. a header row) are ignored here;
 * numbers that look like phones but aren't valid are reported by the server.
 */
function parseEntries(raw: string): Entry[] {
  const out: Entry[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const text = line.trim();
    if (!text) continue;

    if (/[,;\t]/.test(text)) {
      const cells = text.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, '')).filter(Boolean);
      const phoneIdx = cells.findIndex((c) => (c.match(/\d/g) || []).length >= 9 && /^[\d\s+\-()]+$/.test(c));
      if (phoneIdx === -1) continue;
      out.push({ phone: cells[phoneIdx], name: cells.filter((_, i) => i !== phoneIdx).join(' ') });
    } else {
      const m = text.match(/^(\+?\d[\d\s\-()]{7,}\d)\s*(.*)$/);
      if (m) out.push({ phone: m[1], name: m[2] });
      else if (/^[\D]*$/.test(text)) continue; // no digits at all — header/blank-ish line
    }
  }
  return out;
}

export default function ImportView() {
  const { slug } = useParams<{ slug: string }>();
  const [raw, setRaw] = useState('');
  const [note, setNote] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  const entries = useMemo(() => parseEntries(raw), [raw]);
  const tooMany = entries.length > MAX_IMPORT;
  const canImport = entries.length > 0 && !tooMany && confirmed && note.trim().length > 0 && !busy;

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    setRaw((prev) => (prev.trim() ? `${prev.trim()}\n${text}` : text));
  };

  const runImport = async () => {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(`/api/admin/campaigns/contacts?branch=${slug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entries, consentConfirmed: confirmed, consentNote: note.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Import failed');
        return;
      }
      setResult(json);
      setRaw('');
      setConfirmed(false);
      toast.success(`${json.imported} contact${json.imported === 1 ? '' : 's'} imported`);
    } catch {
      toast.error('Import failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-white p-4">
        <h3 className="font-medium text-slate-900 mb-1">Numbers to import</h3>
        <p className="text-xs text-slate-500 mb-3">
          One person per line: a number, optionally with a name — e.g. <span className="font-mono">0735550001, Sipho</span>.
          Local numbers are treated as South African (+27). Paste them or upload a CSV/text file.
        </p>
        <textarea
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          rows={7}
          placeholder={'0735550001, Sipho\n0824440002, Thandi'}
          className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
        />
        <div className="flex items-center justify-between mt-2 gap-3">
          <label className="text-sm text-orange-600 cursor-pointer">
            Upload file
            <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={onFile} className="hidden" />
          </label>
          <span className={`text-xs ${tooMany ? 'text-red-600' : 'text-slate-500'}`}>
            {tooMany ? `Too many — import at most ${MAX_IMPORT} at a time` : `${entries.length} number${entries.length === 1 ? '' : 's'} found`}
          </span>
        </div>
      </div>

      <div className="rounded-xl border bg-white p-4">
        <h3 className="font-medium text-slate-900 mb-1">Consent</h3>
        <p className="text-xs text-slate-500 mb-3">
          Imported people are marked as opted in, so only import people who agreed to receive promo messages. Anyone who
          has already replied STOP is never re-added.
        </p>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={120}
          placeholder="Where did they agree? e.g. Stokvel sign-up sheet, Nov 2026"
          className="w-full border rounded-lg px-3 py-2 text-sm mb-3"
        />
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1" />
          <span>I confirm these people agreed to receive promotional WhatsApp messages from this store.</span>
        </label>
      </div>

      <button
        onClick={runImport}
        disabled={!canImport}
        className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-orange-600 text-white text-sm font-medium disabled:opacity-40"
      >
        {busy ? 'Importing…' : `Import ${entries.length || ''} contact${entries.length === 1 ? '' : 's'}`.replace('  ', ' ')}
      </button>

      {result && (
        <div className="rounded-lg border border-green-200 bg-green-50 text-green-800 text-sm px-4 py-3">
          Imported {result.imported}.
          {result.skippedOptedOut > 0 && ` ${result.skippedOptedOut} skipped — they opted out.`}
          {result.invalid > 0 && ` ${result.invalid} had an invalid number.`}
          {result.duplicates > 0 && ` ${result.duplicates} duplicate${result.duplicates === 1 ? '' : 's'} ignored.`}
        </div>
      )}
    </div>
  );
}
