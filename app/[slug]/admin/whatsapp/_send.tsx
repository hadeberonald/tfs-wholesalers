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

export default function SendView({ onSent }: { onSent?: () => void }) {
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

  // Audience send
  const [campaignName, setCampaignName] = useState('');
  const [eligible, setEligible] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [sendingAll, setSendingAll] = useState(false);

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

  const attachmentOk = !needsAttachment || !!attachment;
  const canSend = !!spec && attachmentOk && testNumber.trim().length >= 9 && !busy && !uploading;
  const testBlock = !spec
    ? 'Choose a template first'
    : uploading
    ? 'Uploading the file…'
    : !attachmentOk
    ? 'Attach the file first'
    : testNumber.trim().length < 9
    ? 'Enter your WhatsApp number'
    : null;

  // Refresh the audience size right before asking for confirmation, so the admin
  // confirms the real number — the server rejects the send if it changes after this.
  const reviewAudience = async () => {
    setSendingAll(true);
    try {
      const res = await fetch(`/api/admin/campaigns/contacts?branch=${slug}&filter=opted_in&page=1`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(json.error || 'Could not check the audience'); return; }
      setEligible(json.stats.eligible);
      setConfirming(true);
    } catch {
      toast.error('Could not check the audience');
    } finally {
      setSendingAll(false);
    }
  };

  const sendAudience = async () => {
    if (!spec || eligible === null) return;
    setSendingAll(true);
    try {
      const res = await fetch(`/api/admin/campaigns?branch=${slug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'audience',
          ...spec,
          name: campaignName.trim(),
          documentUrl: attachment?.url,
          documentFilename: attachment?.filename,
          expectedCount: eligible,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409 && typeof json.count === 'number') setEligible(json.count);
        toast.error(json.error || 'Could not start the campaign');
        return;
      }
      toast.success(`Campaign started for ${json.recipients} people`);
      setConfirming(false);
      setCampaignName('');
      onSent?.();
    } catch {
      toast.error('Could not start the campaign');
    } finally {
      setSendingAll(false);
    }
  };

  const audienceBlock = !spec ? 'Choose a template first' : !attachmentOk ? (uploading ? 'Uploading the file…' : 'Attach the file first') : null;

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
        {!canSend && testBlock && <p className="text-xs text-slate-500 mt-2">{testBlock}</p>}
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

      <div className="rounded-xl border bg-white p-4">
        <h3 className="font-medium text-slate-900 mb-1">Send to your subscribers</h3>
        <p className="text-xs text-slate-500 mb-3">
          Goes to everyone who is opted in and hasn't unsubscribed. People who reply STOP while it's sending are skipped.
          Marketing templates are billed per delivered message.
        </p>
        <input
          value={campaignName}
          onChange={(e) => setCampaignName(e.target.value)}
          maxLength={120}
          placeholder="Campaign name (optional), e.g. Stokvel season"
          className="w-full border rounded-lg px-3 py-2 text-sm mb-3"
        />

        {!confirming ? (
          <>
            <button
              onClick={reviewAudience}
              disabled={!!audienceBlock || sendingAll}
              className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium disabled:opacity-40"
            >
              {sendingAll ? 'Checking…' : 'Review & send'}
            </button>
            {audienceBlock && <p className="text-xs text-slate-500 mt-2">{audienceBlock}</p>}
          </>
        ) : eligible === 0 ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-sm px-3 py-2">
            Nobody is opted in yet, so there's no one to send to.
            <button onClick={() => setConfirming(false)} className="ml-2 underline">Back</button>
          </div>
        ) : (
          <div className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-3">
            <div className="text-sm text-slate-800">
              Send <span className="font-medium">{spec?.templateName}</span>
              {attachment ? <> with <span className="font-medium">{attachment.filename}</span></> : null} to{' '}
              <span className="font-semibold">{eligible} {eligible === 1 ? 'person' : 'people'}</span>? This can't be undone, but you can pause or cancel while it runs.
            </div>
            <div className="flex gap-2 mt-3">
              <button
                onClick={sendAudience}
                disabled={sendingAll}
                className="px-4 py-2 rounded-lg bg-orange-600 text-white text-sm font-medium disabled:opacity-40"
              >
                {sendingAll ? 'Starting…' : `Yes, send to ${eligible}`}
              </button>
              <button onClick={() => setConfirming(false)} disabled={sendingAll} className="px-4 py-2 rounded-lg border bg-white text-sm">
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
