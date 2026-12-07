// app/[slug]/admin/whatsapp/_send.tsx — Campaigns › Send (test send for now)
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { uploadToCloudinary } from '@/lib/cloudinary';

type HeaderFormat = 'NONE' | 'DOCUMENT' | 'IMAGE';

interface Template {
  name: string;
  language: string;
  category: string;
  headerFormat: HeaderFormat;
  bodyText: string;
  bodyVarCount: number;
  quickReplies: { index: number; text: string }[];
  stopButtonIndex: number | null;
  supported: boolean;
  reason: string;
}

interface Spec {
  templateName: string;
  language: string;
  headerFormat: HeaderFormat;
  bodyVarCount: number;
  stopButtonIndex: number | null;
}

interface Attachment { url: string; filename: string }

const tplKey = (t: Template) => `${t.name}|${t.language}`;

export default function SendView() {
  const { slug } = useParams<{ slug: string }>();
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState('');

  // Fallback if Meta's template list can't be fetched (e.g. token lacks permission).
  const [mName, setMName] = useState('');
  const [mLang, setMLang] = useState('en');
  const [mHeader, setMHeader] = useState<HeaderFormat>('NONE');
  const [mVar, setMVar] = useState(false);
  const [mStop, setMStop] = useState<number | null>(null);

  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [testNumber, setTestNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusLine, setStatusLine] = useState<{ tone: 'info' | 'ok' | 'bad'; text: string } | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/campaigns/templates?branch=${slug}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) setLoadError(json.error || 'Could not load templates');
        else {
          setTemplates(json.templates);
          const first = (json.templates as Template[]).find((t) => t.supported);
          if (first) setSelected(tplKey(first));
        }
      })
      .catch(() => { if (!cancelled) setLoadError('Could not load templates'); });
    return () => { cancelled = true; if (pollRef.current) clearTimeout(pollRef.current); };
  }, [slug]);

  const manualMode = loadError !== null;
  const template = templates?.find((t) => tplKey(t) === selected) || null;

  const spec: Spec | null = useMemo(() => {
    if (manualMode) {
      if (!/^[a-z0-9_]+$/.test(mName.trim())) return null;
      return {
        templateName: mName.trim(),
        language: mLang.trim() || 'en',
        headerFormat: mHeader,
        bodyVarCount: mVar ? 1 : 0,
        stopButtonIndex: mStop,
      };
    }
    if (!template || !template.supported) return null;
    return {
      templateName: template.name,
      language: template.language,
      headerFormat: template.headerFormat,
      bodyVarCount: template.bodyVarCount,
      stopButtonIndex: template.stopButtonIndex,
    };
  }, [manualMode, mName, mLang, mHeader, mVar, mStop, template]);

  // Changing template invalidates any attachment chosen for the previous one.
  useEffect(() => { setAttachment(null); }, [selected, mHeader]);

  const needsAttachment = !!spec && spec.headerFormat !== 'NONE';

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !spec) return;
    if (spec.headerFormat === 'DOCUMENT' && file.type !== 'application/pdf') {
      toast.error('Please choose a PDF');
      return;
    }
    if (spec.headerFormat === 'IMAGE' && !file.type.startsWith('image/')) {
      toast.error('Please choose an image');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadToCloudinary(file, file.type === 'application/pdf' ? 'raw' : 'image');
      setAttachment({ url, filename: file.name });
    } catch {
      toast.error('Upload failed — try again');
    } finally {
      setUploading(false);
    }
  };

  const poll = (campaignId: string, attempt = 0) => {
    pollRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/campaigns/${campaignId}?branch=${slug}`);
        const json = await res.json().catch(() => ({}));
        const c = json.campaign;
        const counts = c?.counts || {};
        const problem = json.problems?.[0];

        if (c?.status === 'failed' || c?.status === 'paused') {
          setStatusLine({ tone: 'bad', text: c.error || 'The test could not be sent.' });
          return;
        }
        if (problem) {
          setStatusLine({ tone: 'bad', text: `Not sent: ${problem.errorMessage || 'unknown error'}${problem.errorCode ? ` (code ${problem.errorCode})` : ''}` });
          return;
        }
        if (counts.read) return setStatusLine({ tone: 'ok', text: 'Delivered and read ✅' });
        if (counts.delivered) return setStatusLine({ tone: 'ok', text: 'Delivered to the phone ✅' });
        if (counts.sent && attempt >= 8) {
          return setStatusLine({ tone: 'info', text: 'Sent to WhatsApp. No delivery receipt yet — check the phone.' });
        }
        setStatusLine({ tone: 'info', text: counts.sent ? 'Sent — waiting for delivery…' : 'Queued — sending…' });
        if (attempt < 20) poll(campaignId, attempt + 1);
      } catch {
        if (attempt < 20) poll(campaignId, attempt + 1);
      }
    }, 3000);
  };

  const sendTest = async () => {
    if (!spec) return;
    if (pollRef.current) clearTimeout(pollRef.current);
    setBusy(true);
    setStatusLine(null);
    try {
      const res = await fetch(`/api/admin/campaigns?branch=${slug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'test',
          ...spec,
          documentUrl: attachment?.url,
          documentFilename: attachment?.filename,
          testNumber,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Could not queue the test');
        return;
      }
      setStatusLine({ tone: 'info', text: 'Queued — sending…' });
      poll(json.campaignId);
    } catch {
      toast.error('Could not queue the test');
    } finally {
      setBusy(false);
    }
  };

  const canSend = !!spec && (!needsAttachment || !!attachment) && testNumber.trim().length >= 9 && !busy && !uploading;

  if (!templates && !loadError) return <div className="text-sm text-slate-500">Loading templates…</div>;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-white p-4">
        <h3 className="font-medium text-slate-900 mb-1">Template</h3>

        {manualMode ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs px-3 py-2">
              {loadError}. You can still send by entering the approved template's details exactly as in WhatsApp Manager.
            </div>
            <input value={mName} onChange={(e) => setMName(e.target.value)} placeholder="Template name, e.g. stokvel_camp" className="w-full border rounded-lg px-3 py-2 text-sm" />
            <input value={mLang} onChange={(e) => setMLang(e.target.value)} placeholder="Language code, e.g. en" className="w-full border rounded-lg px-3 py-2 text-sm" />
            <select value={mHeader} onChange={(e) => setMHeader(e.target.value as HeaderFormat)} className="w-full border rounded-lg px-3 py-2 text-sm bg-white">
              <option value="NONE">No attachment</option>
              <option value="DOCUMENT">PDF document in the header</option>
              <option value="IMAGE">Image in the header</option>
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={mVar} onChange={(e) => setMVar(e.target.checked)} /> Body has a {'{{1}}'} variable (customer's first name)
            </label>
            <select value={mStop === null ? '' : String(mStop)} onChange={(e) => setMStop(e.target.value === '' ? null : Number(e.target.value))} className="w-full border rounded-lg px-3 py-2 text-sm bg-white">
              <option value="">No "Stop promotions" button</option>
              <option value="0">"Stop promotions" is button 1</option>
              <option value="1">"Stop promotions" is button 2</option>
              <option value="2">"Stop promotions" is button 3</option>
            </select>
          </div>
        ) : templates && templates.length === 0 ? (
          <p className="text-sm text-slate-500">No approved templates yet — create one in WhatsApp Manager and wait for approval.</p>
        ) : (
          <>
            <select value={selected} onChange={(e) => setSelected(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm bg-white">
              {templates?.map((t) => (
                <option key={tplKey(t)} value={tplKey(t)} disabled={!t.supported}>
                  {t.name} ({t.language}){t.supported ? '' : ` — ${t.reason}`}
                </option>
              ))}
            </select>

            {template && (
              <div className="mt-3 space-y-2">
                <div className="rounded-lg bg-slate-50 border text-sm text-slate-700 px-3 py-2 whitespace-pre-wrap">
                  {template.bodyText.replace('{{1}}', 'Sipho')}
                </div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{template.category}</span>
                  {template.headerFormat !== 'NONE' && <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{template.headerFormat === 'DOCUMENT' ? 'PDF attached' : 'Image attached'}</span>}
                  {template.bodyVarCount > 0 && <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Uses first name</span>}
                  {template.stopButtonIndex !== null
                    ? <span className="px-2 py-0.5 rounded-full bg-green-50 text-green-700">Has Stop button</span>
                    : <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">No Stop button</span>}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {needsAttachment && spec && (
        <div className="rounded-xl border bg-white p-4">
          <h3 className="font-medium text-slate-900 mb-1">{spec.headerFormat === 'DOCUMENT' ? 'PDF to attach' : 'Image to attach'}</h3>
          <p className="text-xs text-slate-500 mb-3">This file is sent with the message. Upload a different one for each campaign — the template stays the same.</p>
          <label className="inline-block px-4 py-2 rounded-lg border text-sm text-orange-600 cursor-pointer">
            {uploading ? 'Uploading…' : attachment ? 'Replace file' : 'Choose file'}
            <input type="file" accept={spec.headerFormat === 'DOCUMENT' ? 'application/pdf' : 'image/*'} onChange={onFile} className="hidden" disabled={uploading} />
          </label>
          {attachment && <span className="ml-3 text-sm text-slate-700">{attachment.filename}</span>}
        </div>
      )}

      <div className="rounded-xl border bg-white p-4">
        <h3 className="font-medium text-slate-900 mb-1">Send a test</h3>
        <p className="text-xs text-slate-500 mb-3">
          Goes only to the number below and ignores opt-in. Marketing templates are billed per delivered message, tests included.
        </p>
        <input
          value={testNumber}
          onChange={(e) => setTestNumber(e.target.value)}
          inputMode="tel"
          placeholder="Your WhatsApp number, e.g. 0735550001"
          className="w-full border rounded-lg px-3 py-2 text-sm mb-3"
        />
        <button onClick={sendTest} disabled={!canSend} className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-orange-600 text-white text-sm font-medium disabled:opacity-40">
          {busy ? 'Queueing…' : 'Send test'}
        </button>
        {statusLine && (
          <div className={`mt-3 rounded-lg border text-sm px-3 py-2 ${
            statusLine.tone === 'ok' ? 'border-green-200 bg-green-50 text-green-800'
            : statusLine.tone === 'bad' ? 'border-red-200 bg-red-50 text-red-800'
            : 'border-slate-200 bg-slate-50 text-slate-700'
          }`}>
            {statusLine.text}
          </div>
        )}
      </div>
    </div>
  );
}
